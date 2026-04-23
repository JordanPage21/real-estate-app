import { z } from "zod";
import { Prisma, type Lead, type Property, type Showing, type ShowingStatus, type User } from "@prisma/client";
import { prisma, prismaUnscoped } from "@/server/db";
import { withTenant } from "@/lib/acl";
import { logger } from "@/lib/logger";
import { createActivity } from "@/server/services/activities";
import { getCalendarProvider } from "@/server/providers/calendar";
import type { CalendarEventInput } from "@/server/providers/calendar/types";

// NOTE: this file is the Phase 3 skeleton/contract. The UI track (C) and the
// reminders track (D) import the types and Zod schemas below; Track A replaces
// the stubbed functions with real implementations. Every stub is a real `async`
// function that throws — `declare function` would break the runtime module
// graph (see Phase 1/2 notes in CLAUDE.md).

// ---------- Input schemas ----------

export const showingIdSchema = z.object({ id: z.string().cuid() });

const statusEnum = z.enum(["SCHEDULED", "CONFIRMED", "COMPLETED", "CANCELED"]);

// ISO strings from HTML inputs are coerced to Date.
const dateField = z.coerce.date();

export const showingCreateSchema = z
  .object({
    leadId: z.string().cuid(),
    propertyId: z.string().cuid(),
    agentId: z.string().cuid(),
    startAt: dateField,
    endAt: dateField,
    notes: z.string().max(10_000).optional().nullable(),
    status: statusEnum.optional(),
    // When true, skip conflict detection (admin override for the agent).
    force: z.boolean().optional(),
  })
  .refine((v) => v.endAt.getTime() > v.startAt.getTime(), {
    message: "End time must be after start time.",
    path: ["endAt"],
  });

export const showingUpdateSchema = z
  .object({
    id: z.string().cuid(),
    leadId: z.string().cuid().optional(),
    propertyId: z.string().cuid().optional(),
    agentId: z.string().cuid().optional(),
    startAt: dateField.optional(),
    endAt: dateField.optional(),
    notes: z.string().max(10_000).optional().nullable(),
    status: statusEnum.optional(),
    force: z.boolean().optional(),
  })
  .refine(
    (v) =>
      v.startAt === undefined ||
      v.endAt === undefined ||
      v.endAt.getTime() > v.startAt.getTime(),
    { message: "End time must be after start time.", path: ["endAt"] },
  );

export const showingListFiltersSchema = z.object({
  agentId: z.string().cuid().optional(),
  leadId: z.string().cuid().optional(),
  propertyId: z.string().cuid().optional(),
  status: statusEnum.optional(),
  from: dateField.optional(),
  to: dateField.optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(200).default(50),
});

export const showingRangeSchema = z.object({
  agentId: z.string().cuid().optional(),
  start: dateField,
  end: dateField,
});

export const conflictCheckSchema = z.object({
  agentId: z.string().cuid(),
  startAt: dateField,
  endAt: dateField,
  excludeId: z.string().cuid().optional(),
});

// Reminder offsets are string keys stored in Showing.reminders (e.g. "1h", "24h").
// Keeping the key a free-form short string lets us add "15m" or "3d" later
// without a schema migration.
export const reminderKeySchema = z
  .string()
  .regex(/^\d+[mhd]$/, "Reminder key must look like '15m', '1h', or '24h'.");

export const reminderMarkSchema = z.object({
  showingId: z.string().cuid(),
  reminderKey: reminderKeySchema,
});

export const reminderDueSchema = z.object({
  reminderKey: reminderKeySchema,
  // Window the cron runs on. Cron fires hourly by default → windowMinutes=60.
  windowMinutes: z.coerce.number().int().positive().max(24 * 60).default(60),
});

// ---------- Types ----------

export type ShowingCreateInput = z.infer<typeof showingCreateSchema>;
export type ShowingUpdateInput = z.infer<typeof showingUpdateSchema>;
export type ShowingListFilters = z.infer<typeof showingListFiltersSchema>;
export type ShowingRangeInput = z.infer<typeof showingRangeSchema>;
export type ConflictCheckInput = z.infer<typeof conflictCheckSchema>;
export type ReminderMarkInput = z.infer<typeof reminderMarkSchema>;
export type ReminderDueInput = z.infer<typeof reminderDueSchema>;

// Reminders JSON shape. Keys are reminder offsets; value is ISO timestamp of
// when that reminder was sent. Missing key → not sent.
export type ShowingReminders = Record<string, string>;

// Lightweight lead/property/agent summaries for list + calendar views.
export type ShowingLeadSummary = Pick<Lead, "id" | "firstName" | "lastName" | "email" | "phone">;
export type ShowingPropertySummary = Pick<
  Property,
  "id" | "address" | "city" | "state" | "zip"
>;
export type ShowingAgentSummary = Pick<User, "id" | "name" | "email">;

export type ShowingListItem = Showing & {
  lead: ShowingLeadSummary;
  property: ShowingPropertySummary;
  agent: ShowingAgentSummary;
};

export type ShowingWithRelations = ShowingListItem;

// FullCalendar-compatible event shape. Track C maps this directly into
// FullCalendar's `events` prop.
export type ShowingCalendarEvent = {
  id: string;
  title: string;
  start: string; // ISO
  end: string; // ISO
  status: ShowingStatus;
  agentId: string;
  leadId: string;
  propertyId: string;
  url?: string;
};

// Thrown by createShowing/updateShowing when force=false and an overlap exists.
export class ShowingConflictError extends Error {
  readonly conflict: ShowingListItem;
  constructor(conflict: ShowingListItem) {
    super(`Conflict with existing showing ${conflict.id} (${conflict.startAt.toISOString()}).`);
    this.name = "ShowingConflictError";
    this.conflict = conflict;
  }
}

export type { ShowingStatus };

// ---------- Helpers ----------

// Standard include shape used wherever we return a ShowingListItem / ShowingWithRelations.
const showingRelationInclude = {
  lead: {
    select: { id: true, firstName: true, lastName: true, email: true, phone: true },
  },
  property: {
    select: { id: true, address: true, city: true, state: true, zip: true },
  },
  agent: {
    select: { id: true, name: true, email: true },
  },
} as const satisfies Prisma.ShowingInclude;

function parseReminderKey(key: string): number {
  const match = /^(\d+)([mhd])$/.exec(key);
  if (!match) {
    throw new Error(`Invalid reminder key: ${key}`);
  }
  const qty = Number(match[1]);
  const unit = match[2];
  if (unit === "m") return qty * 60_000;
  if (unit === "h") return qty * 60 * 60_000;
  // "d"
  return qty * 24 * 60 * 60_000;
}

function toCalendarEventInput(
  showing: ShowingListItem,
  overrides?: Partial<CalendarEventInput>,
): CalendarEventInput {
  const leadName = [showing.lead.firstName, showing.lead.lastName].filter(Boolean).join(" ").trim();
  const summary =
    overrides?.summary ??
    `Showing: ${leadName || "Lead"} — ${showing.property.address}`;
  const locationParts = [
    showing.property.address,
    showing.property.city,
    showing.property.state,
    showing.property.zip,
  ].filter((p): p is string => typeof p === "string" && p.trim() !== "");
  const attendees: CalendarEventInput["attendees"] = [];
  if (showing.agent.email) {
    attendees.push({ email: showing.agent.email, displayName: showing.agent.name ?? undefined });
  }
  if (showing.lead.email) {
    attendees.push({
      email: showing.lead.email,
      displayName: leadName || undefined,
    });
  }
  return {
    showingId: showing.id,
    summary,
    description: showing.notes ?? null,
    location: locationParts.length > 0 ? locationParts.join(", ") : null,
    startAt: showing.startAt,
    endAt: showing.endAt,
    attendees,
    ...overrides,
  };
}

// ---------- Service implementations ----------

export async function listShowings(
  filters: ShowingListFilters,
): Promise<{ items: ShowingListItem[]; total: number }> {
  const parsed = showingListFiltersSchema.parse(filters);
  return withTenant(async (user) => {
    // Showing is parent-scoped; enforce tenant via lead.teamId.
    const where: Prisma.ShowingWhereInput = {
      lead: { teamId: user.teamId },
    };

    if (parsed.agentId) where.agentId = parsed.agentId;
    if (parsed.leadId) where.leadId = parsed.leadId;
    if (parsed.propertyId) where.propertyId = parsed.propertyId;
    if (parsed.status) where.status = parsed.status;

    if (parsed.from || parsed.to) {
      where.startAt = {};
      if (parsed.from) where.startAt.gte = parsed.from;
      if (parsed.to) where.startAt.lt = parsed.to;
    }

    const skip = (parsed.page - 1) * parsed.pageSize;

    const [items, total] = await Promise.all([
      prisma.showing.findMany({
        where,
        orderBy: { startAt: "asc" },
        skip,
        take: parsed.pageSize,
        include: showingRelationInclude,
      }),
      prisma.showing.count({ where }),
    ]);

    return { items: items as ShowingListItem[], total };
  });
}

export async function getShowing(id: string): Promise<ShowingWithRelations> {
  const { id: showingId } = showingIdSchema.parse({ id });
  return withTenant(async (user) => {
    const showing = await prisma.showing.findFirst({
      where: { id: showingId, lead: { teamId: user.teamId } },
      include: showingRelationInclude,
    });

    if (!showing) {
      logger.warn({ showingId, teamId: user.teamId }, "showing not found");
      throw new Error("Showing not found.");
    }

    return showing as ShowingWithRelations;
  });
}

export async function createShowing(input: ShowingCreateInput): Promise<Showing> {
  const data = showingCreateSchema.parse(input);
  return withTenant(async (user) => {
    // Validate parents — lead + property via the scoped client, agent via unscoped
    // with explicit teamId check (User is not in TENANT_MODELS).
    const lead = await prisma.lead.findUnique({ where: { id: data.leadId } });
    if (!lead) throw new Error("Lead not found.");

    const property = await prisma.property.findUnique({ where: { id: data.propertyId } });
    if (!property) throw new Error("Property not found.");

    const agent = await prismaUnscoped.user.findFirst({
      where: { id: data.agentId, teamId: user.teamId },
    });
    if (!agent) throw new Error("Agent not found.");

    if (!data.force) {
      const conflict = await checkShowingConflict({
        agentId: data.agentId,
        startAt: data.startAt,
        endAt: data.endAt,
      });
      if (conflict) {
        throw new ShowingConflictError(conflict);
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const showing = await tx.showing.create({
        data: {
          leadId: data.leadId,
          propertyId: data.propertyId,
          agentId: data.agentId,
          startAt: data.startAt,
          endAt: data.endAt,
          status: data.status ?? "SCHEDULED",
          notes: data.notes ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "showing.create",
          targetType: "Showing",
          targetId: showing.id,
        },
      });

      return showing;
    });

    logger.info(
      {
        showingId: created.id,
        teamId: user.teamId,
        leadId: created.leadId,
        propertyId: created.propertyId,
        agentId: created.agentId,
      },
      "showing created",
    );

    // Activity log — outside the transaction because createActivity opens its
    // own withTenant scope (Phase 2 pattern).
    try {
      await createActivity({
        leadId: created.leadId,
        type: "SHOWING",
        body: `Scheduled showing at ${property.address} for ${created.startAt.toISOString()}`,
      });
    } catch (err) {
      logger.warn(
        { err, showingId: created.id, teamId: user.teamId },
        "failed to log showing activity — continuing",
      );
    }

    // Calendar sync — best effort. If it fails, the showing still exists.
    let finalShowing: Showing = created;
    try {
      const eventInput = toCalendarEventInput({
        ...created,
        lead: {
          id: lead.id,
          firstName: lead.firstName,
          lastName: lead.lastName,
          email: lead.email,
          phone: lead.phone,
        },
        property: {
          id: property.id,
          address: property.address,
          city: property.city,
          state: property.state,
          zip: property.zip,
        },
        agent: {
          id: agent.id,
          name: agent.name,
          email: agent.email,
        },
      });
      const syncResult = await getCalendarProvider().syncEvent(user.teamId, eventInput, null);
      if (syncResult?.eventId) {
        finalShowing = await prisma.showing.update({
          where: { id: created.id },
          data: { gcalEventId: syncResult.eventId },
        });
      }
    } catch (err) {
      logger.warn(
        { err, showingId: created.id, teamId: user.teamId },
        "calendar sync failed on create — showing kept",
      );
    }

    return finalShowing;
  });
}

export async function updateShowing(input: ShowingUpdateInput): Promise<Showing> {
  const data = showingUpdateSchema.parse(input);
  return withTenant(async (user) => {
    // Load existing with relations for ownership + later sync payload.
    const existing = await prisma.showing.findFirst({
      where: { id: data.id, lead: { teamId: user.teamId } },
      include: showingRelationInclude,
    });
    if (!existing) throw new Error("Showing not found.");

    // Validate any changed parents.
    if (data.leadId && data.leadId !== existing.leadId) {
      const lead = await prisma.lead.findUnique({ where: { id: data.leadId } });
      if (!lead) throw new Error("Lead not found.");
    }
    if (data.propertyId && data.propertyId !== existing.propertyId) {
      const property = await prisma.property.findUnique({ where: { id: data.propertyId } });
      if (!property) throw new Error("Property not found.");
    }
    if (data.agentId && data.agentId !== existing.agentId) {
      const agent = await prismaUnscoped.user.findFirst({
        where: { id: data.agentId, teamId: user.teamId },
      });
      if (!agent) throw new Error("Agent not found.");
    }

    const nextStart = data.startAt ?? existing.startAt;
    const nextEnd = data.endAt ?? existing.endAt;
    const nextAgentId = data.agentId ?? existing.agentId;

    const timeOrAgentChanged =
      (data.startAt !== undefined && data.startAt.getTime() !== existing.startAt.getTime()) ||
      (data.endAt !== undefined && data.endAt.getTime() !== existing.endAt.getTime()) ||
      (data.agentId !== undefined && data.agentId !== existing.agentId);

    if (timeOrAgentChanged && !data.force) {
      if (nextEnd.getTime() <= nextStart.getTime()) {
        throw new Error("End time must be after start time.");
      }
      const conflict = await checkShowingConflict({
        agentId: nextAgentId,
        startAt: nextStart,
        endAt: nextEnd,
        excludeId: existing.id,
      });
      if (conflict) {
        throw new ShowingConflictError(conflict);
      }
    }

    const updateData: Prisma.ShowingUpdateInput = {};
    if (data.leadId !== undefined) updateData.lead = { connect: { id: data.leadId } };
    if (data.propertyId !== undefined)
      updateData.property = { connect: { id: data.propertyId } };
    if (data.agentId !== undefined) updateData.agent = { connect: { id: data.agentId } };
    if (data.startAt !== undefined) updateData.startAt = data.startAt;
    if (data.endAt !== undefined) updateData.endAt = data.endAt;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.notes !== undefined) updateData.notes = data.notes ?? null;

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.showing.update({
        where: { id: existing.id },
        data: updateData,
      });

      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "showing.update",
          targetType: "Showing",
          targetId: row.id,
        },
      });

      return row;
    });

    logger.info(
      { showingId: updated.id, teamId: user.teamId },
      "showing updated",
    );

    // Best-effort calendar patch if time/agent changed and we already have a gcal id.
    if (timeOrAgentChanged && existing.gcalEventId) {
      try {
        // Re-fetch relations for the synced payload (lead/property/agent may have changed).
        const fresh = (await prisma.showing.findFirst({
          where: { id: updated.id, lead: { teamId: user.teamId } },
          include: showingRelationInclude,
        })) as ShowingListItem | null;
        if (fresh) {
          await getCalendarProvider().syncEvent(
            user.teamId,
            toCalendarEventInput(fresh),
            existing.gcalEventId,
          );
        }
      } catch (err) {
        logger.warn(
          { err, showingId: updated.id, teamId: user.teamId },
          "calendar sync failed on update — row kept",
        );
      }
    }

    return updated;
  });
}

export async function deleteShowing(id: string): Promise<{ id: string }> {
  const { id: showingId } = showingIdSchema.parse({ id });
  return withTenant(async (user) => {
    const existing = await prisma.showing.findFirst({
      where: { id: showingId, lead: { teamId: user.teamId } },
    });
    if (!existing) throw new Error("Showing not found.");

    await prisma.$transaction(async (tx) => {
      await tx.showing.delete({ where: { id: showingId } });
      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "showing.delete",
          targetType: "Showing",
          targetId: showingId,
        },
      });
    });

    logger.info({ showingId, teamId: user.teamId }, "showing deleted");

    if (existing.gcalEventId) {
      try {
        await getCalendarProvider().revokeEvent(user.teamId, existing.gcalEventId);
      } catch (err) {
        logger.warn(
          { err, showingId, teamId: user.teamId, gcalEventId: existing.gcalEventId },
          "calendar revoke failed on delete — row already removed",
        );
      }
    }

    return { id: showingId };
  });
}

// Returns the first overlapping showing for (agentId, [startAt, endAt)) within
// the caller's tenant, or null if no conflict. `excludeId` lets updateShowing
// skip the row being edited. Overlap predicate: existing.startAt < endAt AND
// existing.endAt > startAt.
export async function checkShowingConflict(
  input: ConflictCheckInput,
): Promise<ShowingListItem | null> {
  const data = conflictCheckSchema.parse(input);
  return withTenant(async (user) => {
    const where: Prisma.ShowingWhereInput = {
      // Tenant scope via lead parent.
      lead: { teamId: user.teamId },
      agentId: data.agentId,
      status: { not: "CANCELED" },
      startAt: { lt: data.endAt },
      endAt: { gt: data.startAt },
    };
    if (data.excludeId) {
      where.id = { not: data.excludeId };
    }

    const conflict = await prisma.showing.findFirst({
      where,
      orderBy: { startAt: "asc" },
      include: showingRelationInclude,
    });

    return (conflict as ShowingListItem | null) ?? null;
  });
}

// FullCalendar fetches events by visible window. Defaults: include all agents
// on the team; filter in-window via (startAt < end AND endAt > start).
export async function listCalendarRange(
  input: ShowingRangeInput,
): Promise<ShowingCalendarEvent[]> {
  const data = showingRangeSchema.parse(input);
  return withTenant(async (user) => {
    const where: Prisma.ShowingWhereInput = {
      lead: { teamId: user.teamId },
      status: { not: "CANCELED" },
      startAt: { lt: data.end },
      endAt: { gt: data.start },
    };
    if (data.agentId) where.agentId = data.agentId;

    const rows = await prisma.showing.findMany({
      where,
      orderBy: { startAt: "asc" },
      include: showingRelationInclude,
    });

    return (rows as ShowingListItem[]).map((row) => {
      const leadName = [row.lead.firstName, row.lead.lastName]
        .filter(Boolean)
        .join(" ")
        .trim();
      const title = `${leadName || "Lead"} — ${row.property.address}`;
      return {
        id: row.id,
        title,
        start: row.startAt.toISOString(),
        end: row.endAt.toISOString(),
        status: row.status,
        agentId: row.agentId,
        leadId: row.leadId,
        propertyId: row.propertyId,
        url: `/showings/${row.id}`,
      };
    });
  });
}

// Reminders cron entry. Returns showings that start within the next
// [reminderKey, reminderKey + windowMinutes) window and haven't had `reminderKey`
// marked in Showing.reminders yet.
//
// IMPORTANT: called from cron, NOT within withTenant — it reads across all
// tenants. The cron HTTP endpoint (Vercel Cron + secret header) is the trust
// boundary; this function intentionally uses `prismaUnscoped`.
export async function listShowingsDueForReminder(
  input: ReminderDueInput,
): Promise<ShowingWithRelations[]> {
  const data = reminderDueSchema.parse(input);

  const now = new Date();
  const windowStart = new Date(now.getTime() + parseReminderKey(data.reminderKey));
  const windowEnd = new Date(windowStart.getTime() + data.windowMinutes * 60_000);

  const rows = await prismaUnscoped.showing.findMany({
    where: {
      status: { in: ["SCHEDULED", "CONFIRMED"] },
      startAt: { gte: windowStart, lte: windowEnd },
    },
    orderBy: { startAt: "asc" },
    include: showingRelationInclude,
  });

  // Prisma JSON filtering is awkward; do the "already-sent" check in JS.
  const due = (rows as unknown as ShowingListItem[]).filter((row) => {
    const reminders = (row.reminders ?? null) as ShowingReminders | null;
    if (!reminders || typeof reminders !== "object") return true;
    return !(data.reminderKey in reminders);
  });

  logger.info(
    {
      reminderKey: data.reminderKey,
      windowMinutes: data.windowMinutes,
      windowStart: windowStart.toISOString(),
      windowEnd: windowEnd.toISOString(),
      candidateCount: rows.length,
      dueCount: due.length,
    },
    "listShowingsDueForReminder",
  );

  return due;
}

// Atomically record that `reminderKey` was sent for `showingId`. Idempotent:
// a subsequent call with the same key is a no-op.
//
// IMPORTANT: called from cron, NOT within withTenant. Uses `prismaUnscoped`.
export async function markReminderSent(input: ReminderMarkInput): Promise<void> {
  const data = reminderMarkSchema.parse(input);

  const existing = await prismaUnscoped.showing.findUnique({
    where: { id: data.showingId },
    select: { id: true, reminders: true },
  });
  if (!existing) {
    logger.warn({ showingId: data.showingId }, "markReminderSent — showing not found");
    return;
  }

  const current = (existing.reminders ?? {}) as ShowingReminders;
  if (current && typeof current === "object" && data.reminderKey in current) {
    // Idempotent no-op.
    return;
  }

  const next: ShowingReminders = {
    ...(current && typeof current === "object" ? current : {}),
    [data.reminderKey]: new Date().toISOString(),
  };

  await prismaUnscoped.showing.update({
    where: { id: data.showingId },
    data: { reminders: next as unknown as Prisma.InputJsonValue },
  });

  logger.info(
    { showingId: data.showingId, reminderKey: data.reminderKey },
    "reminder marked sent",
  );
}
