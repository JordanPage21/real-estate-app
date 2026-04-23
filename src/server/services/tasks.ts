import { z } from "zod";
import type { Task, Prisma } from "@prisma/client";
import { prisma } from "@/server/db";
import { withTenant } from "@/lib/acl";
import { logger } from "@/lib/logger";

// ---------- Input schemas ----------

export const taskCreateSchema = z.object({
  leadId: z.string().cuid(),
  title: z.string().min(1).max(200),
  dueAt: z.coerce.date().optional().nullable(),
  userId: z.string().cuid().optional().nullable(),
});

export const taskUpdateSchema = z.object({
  id: z.string().cuid(),
  title: z.string().min(1).max(200).optional(),
  dueAt: z.coerce.date().optional().nullable(),
  done: z.boolean().optional(),
});

export const taskIdSchema = z.object({ id: z.string().cuid() });

// ---------- Types ----------

export type TaskCreateInput = z.infer<typeof taskCreateSchema>;
export type TaskUpdateInput = z.infer<typeof taskUpdateSchema>;

// ---------- Service implementations ----------

/**
 * Validate that a lead exists in the current tenant. Task is scoped through
 * Lead (not in TENANT_MODELS); loading via the scoped prisma.lead.findUnique
 * enforces tenant ownership — a null return means either missing or other-tenant.
 */
async function assertLeadInTenant(leadId: string): Promise<void> {
  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead) throw new Error("Lead not found.");
}

/**
 * Load a task plus its parent lead in the current tenant, throwing if the task
 * does not exist or its lead is not in this tenant.
 */
async function loadTaskInTenant(id: string): Promise<Task> {
  const task = await prisma.task.findUnique({ where: { id } });
  if (!task) throw new Error("Task not found.");
  // Confirm parent lead is in tenant. The scoped findUnique ensures tenant match.
  await assertLeadInTenant(task.leadId);
  return task;
}

export async function createTask(input: TaskCreateInput): Promise<Task> {
  const data = taskCreateSchema.parse(input);
  return withTenant(async (user) => {
    await assertLeadInTenant(data.leadId);

    const task = await prisma.task.create({
      data: {
        leadId: data.leadId,
        userId: data.userId ?? user.id,
        title: data.title.trim(),
        dueAt: data.dueAt ?? null,
      },
    });

    logger.info(
      { taskId: task.id, leadId: data.leadId, teamId: user.teamId },
      "task created",
    );
    return task;
  });
}

export async function updateTask(input: TaskUpdateInput): Promise<Task> {
  const data = taskUpdateSchema.parse(input);
  return withTenant(async (user) => {
    const existing = await loadTaskInTenant(data.id);

    const updateData: Prisma.TaskUpdateInput = {};
    if (data.title !== undefined) updateData.title = data.title.trim();
    if (data.dueAt !== undefined) updateData.dueAt = data.dueAt ?? null;
    if (data.done !== undefined) {
      updateData.doneAt = data.done ? (existing.doneAt ?? new Date()) : null;
    }

    const task = await prisma.task.update({
      where: { id: data.id },
      data: updateData,
    });

    logger.info({ taskId: task.id, teamId: user.teamId }, "task updated");
    return task;
  });
}

export async function toggleTask(id: string, done: boolean): Promise<Task> {
  const { id: taskId } = taskIdSchema.parse({ id });
  return withTenant(async (user) => {
    await loadTaskInTenant(taskId);

    const task = await prisma.task.update({
      where: { id: taskId },
      data: { doneAt: done ? new Date() : null },
    });

    logger.info({ taskId: task.id, done, teamId: user.teamId }, "task toggled");
    return task;
  });
}

export async function deleteTask(id: string): Promise<{ id: string }> {
  const { id: taskId } = taskIdSchema.parse({ id });
  return withTenant(async (user) => {
    await loadTaskInTenant(taskId);

    await prisma.task.delete({ where: { id: taskId } });

    logger.info({ taskId, teamId: user.teamId }, "task deleted");
    return { id: taskId };
  });
}
