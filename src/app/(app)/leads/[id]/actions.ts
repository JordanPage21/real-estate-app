"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  updateLead,
  changeLeadStatus,
  deleteLead,
  leadUpdateSchema,
  leadStatusSchema,
} from "@/server/services/leads";
import { createActivity, activityCreateSchema } from "@/server/services/activities";
import {
  createTask,
  toggleTask,
  deleteTask,
  taskCreateSchema,
} from "@/server/services/tasks";
// NOTE: updateTask / taskUpdateSchema are exported by the service but not used by
// the detail-page actions today — they exist for future inline task editing.

function nonEmpty(value: FormDataEntryValue | null): string | null {
  if (value === null) return null;
  const str = String(value).trim();
  return str.length > 0 ? str : null;
}

function maybe(value: FormDataEntryValue | null): string | undefined {
  if (value === null) return undefined;
  const str = String(value);
  return str.length > 0 ? str : undefined;
}

export async function updateLeadAction(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Missing lead id.");

  const parsed = leadUpdateSchema.parse({
    id,
    firstName: nonEmpty(formData.get("firstName")) ?? undefined,
    lastName: formData.has("lastName") ? nonEmpty(formData.get("lastName")) : undefined,
    email: formData.has("email") ? nonEmpty(formData.get("email")) : undefined,
    phone: formData.has("phone") ? nonEmpty(formData.get("phone")) : undefined,
    source: formData.has("source") ? nonEmpty(formData.get("source")) : undefined,
    ownerId: formData.has("ownerId") ? nonEmpty(formData.get("ownerId")) : undefined,
    budgetMin: maybe(formData.get("budgetMin")),
    budgetMax: maybe(formData.get("budgetMax")),
    notes: formData.has("notes") ? nonEmpty(formData.get("notes")) : undefined,
  });

  await updateLead(parsed);
  revalidatePath(`/leads/${id}`);
}

export async function changeLeadStatusAction(formData: FormData): Promise<void> {
  const parsed = leadStatusSchema.parse({
    id: String(formData.get("id") ?? ""),
    status: String(formData.get("status") ?? ""),
  });
  await changeLeadStatus(parsed);
  revalidatePath(`/leads/${parsed.id}`);
}

export async function deleteLeadAction(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Missing lead id.");
  await deleteLead(id);
  revalidatePath("/leads");
  redirect("/leads");
}

export async function addNoteAction(formData: FormData): Promise<void> {
  const leadId = String(formData.get("leadId") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (!leadId) throw new Error("Missing lead id.");
  if (!body) throw new Error("Note body is required.");

  const parsed = activityCreateSchema.parse({
    leadId,
    type: "NOTE",
    body,
  });
  await createActivity(parsed);
  revalidatePath(`/leads/${leadId}`);
}

export async function createTaskAction(formData: FormData): Promise<void> {
  const leadId = String(formData.get("leadId") ?? "");
  if (!leadId) throw new Error("Missing lead id.");

  const title = String(formData.get("title") ?? "").trim();
  const dueAtRaw = nonEmpty(formData.get("dueAt"));
  const userId = nonEmpty(formData.get("userId"));

  const parsed = taskCreateSchema.parse({
    leadId,
    title,
    dueAt: dueAtRaw ?? undefined,
    userId: userId ?? undefined,
  });

  await createTask(parsed);
  revalidatePath(`/leads/${leadId}`);
}

export async function toggleTaskAction(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const leadId = String(formData.get("leadId") ?? "");
  const done = String(formData.get("done") ?? "false") === "true";
  if (!id) throw new Error("Missing task id.");

  await toggleTask(id, done);
  if (leadId) revalidatePath(`/leads/${leadId}`);
}

export async function deleteTaskAction(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const leadId = String(formData.get("leadId") ?? "");
  if (!id) throw new Error("Missing task id.");

  await deleteTask(id);
  if (leadId) revalidatePath(`/leads/${leadId}`);
}
