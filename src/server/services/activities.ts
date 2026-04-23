import { z } from "zod";
import type { Activity } from "@prisma/client";
import { prisma } from "@/server/db";
import { withTenant } from "@/lib/acl";
import { logger } from "@/lib/logger";

// ---------- Input schemas ----------

export const activityCreateSchema = z.object({
  leadId: z.string().cuid(),
  type: z.enum(["NOTE", "EMAIL", "SMS", "CALL", "SHOWING", "SYSTEM"]),
  body: z.string().max(10_000).optional(),
  meta: z.record(z.string(), z.any()).optional(),
});

export const activityListSchema = z.object({
  leadId: z.string().cuid(),
});

// ---------- Types ----------

export type ActivityCreateInput = z.infer<typeof activityCreateSchema>;

export type ActivityWithUser = Activity & {
  user: { id: string; name: string | null; email: string } | null;
};

// ---------- Service implementations ----------

/**
 * Create an activity on a lead. Validates parent ownership before writing —
 * Activity is scoped through Lead (not in TENANT_MODELS) so the extension does
 * not auto-filter it. Loading the lead first via the scoped client enforces
 * that the caller's tenant owns it; if not, findUnique returns null.
 */
export async function createActivity(input: ActivityCreateInput): Promise<Activity> {
  const data = activityCreateSchema.parse(input);
  return withTenant(async (user) => {
    const lead = await prisma.lead.findUnique({ where: { id: data.leadId } });
    if (!lead) throw new Error("Lead not found.");

    const activity = await prisma.activity.create({
      data: {
        leadId: data.leadId,
        userId: user.id,
        type: data.type,
        body: data.body ?? null,
        meta: data.meta ?? undefined,
      },
    });

    logger.info(
      { activityId: activity.id, leadId: data.leadId, type: data.type, teamId: user.teamId },
      "activity created",
    );
    return activity;
  });
}

/**
 * List activities for a lead (newest first). Validates parent ownership first.
 */
export async function listLeadActivities(leadId: string): Promise<ActivityWithUser[]> {
  const { leadId: id } = activityListSchema.parse({ leadId });
  return withTenant(async () => {
    const lead = await prisma.lead.findUnique({ where: { id } });
    if (!lead) throw new Error("Lead not found.");

    const activities = await prisma.activity.findMany({
      where: { leadId: id },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 500,
    });

    return activities as ActivityWithUser[];
  });
}
