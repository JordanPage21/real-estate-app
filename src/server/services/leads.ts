import { z } from "zod";
import { Prisma, type Lead, type LeadStatus, type Activity, type Task, type Tag } from "@prisma/client";
import { prisma, prismaUnscoped } from "@/server/db";
import { withTenant } from "@/lib/acl";
import { logger } from "@/lib/logger";

// ---------- Input schemas ----------

const phoneField = z
  .string()
  .nullable()
  .optional()
  .transform((val, ctx) => {
    if (val == null) return null;
    const trimmed = val.trim();
    if (trimmed === "") return null;
    const digits = trimmed.replace(/\D+/g, "");
    if (digits.length !== 10) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Phone must be 10 digits",
      });
      return z.NEVER;
    }
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  });

const emailField = z
  .string()
  .nullable()
  .optional()
  .transform((val, ctx) => {
    if (val == null) return null;
    const trimmed = val.trim();
    if (trimmed === "") return null;
    const parsed = z.string().email().safeParse(trimmed);
    if (!parsed.success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Enter a valid email address",
      });
      return z.NEVER;
    }
    return trimmed.toLowerCase();
  });

export const leadCreateSchema = z.object({
  firstName: z.string().min(1, "First name required").max(80),
  lastName: z.string().max(80).optional().nullable(),
  email: emailField,
  phone: phoneField,
  source: z.string().max(80).optional().nullable(),
  status: z
    .enum(["NEW", "CONTACTED", "QUALIFIED", "SHOWING", "OFFER", "CLOSED_WON", "CLOSED_LOST"])
    .optional(),
  budgetMin: z.coerce.number().int().nonnegative().optional().nullable(),
  budgetMax: z.coerce.number().int().nonnegative().optional().nullable(),
  notes: z.string().max(10_000).optional().nullable(),
  ownerId: z.string().cuid().optional().nullable(),
  tagIds: z.array(z.string().cuid()).optional(),
});

export const leadUpdateSchema = leadCreateSchema.partial().extend({
  id: z.string().cuid(),
});

export const leadStatusSchema = z.object({
  id: z.string().cuid(),
  status: z.enum([
    "NEW",
    "CONTACTED",
    "QUALIFIED",
    "SHOWING",
    "OFFER",
    "CLOSED_WON",
    "CLOSED_LOST",
  ]),
});

export const leadListFiltersSchema = z.object({
  q: z.string().optional(),
  status: z
    .enum(["NEW", "CONTACTED", "QUALIFIED", "SHOWING", "OFFER", "CLOSED_WON", "CLOSED_LOST"])
    .optional(),
  ownerId: z.string().cuid().optional(),
  tagId: z.string().cuid().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(200).default(50),
});

export const leadIdSchema = z.object({ id: z.string().cuid() });

// ---------- Types ----------

export type LeadCreateInput = z.infer<typeof leadCreateSchema>;
export type LeadUpdateInput = z.infer<typeof leadUpdateSchema>;
export type LeadStatusInput = z.infer<typeof leadStatusSchema>;
export type LeadListFilters = z.infer<typeof leadListFiltersSchema>;

export type LeadListItem = Lead & {
  owner: { id: string; name: string | null; email: string } | null;
  tags: { tag: Tag }[];
  _count: { activities: number; tasks: number };
};

export type LeadWithRelations = Lead & {
  owner: { id: string; name: string | null; email: string } | null;
  tags: { tag: Tag }[];
  activities: (Activity & { user: { id: string; name: string | null; email: string } | null })[];
  tasks: (Task & { user: { id: string; name: string | null; email: string } | null })[];
};

export type PipelineLead = Pick<
  Lead,
  | "id"
  | "firstName"
  | "lastName"
  | "email"
  | "phone"
  | "status"
  | "budgetMin"
  | "budgetMax"
  | "updatedAt"
> & {
  owner: { id: string; name: string | null; email: string } | null;
  tags: { tag: Pick<Tag, "id" | "name" | "color"> }[];
};

const ALL_LEAD_STATUSES: LeadStatus[] = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "SHOWING",
  "OFFER",
  "CLOSED_WON",
  "CLOSED_LOST",
];

// Normalize empty strings (from HTML forms) to null so we don't store "".
function normalizeOptionalString(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

// ---------- Service implementations ----------

export async function listLeads(
  filters: LeadListFilters,
): Promise<{ items: LeadListItem[]; total: number }> {
  const parsed = leadListFiltersSchema.parse(filters);
  return withTenant(async () => {
    const where: Prisma.LeadWhereInput = {};

    if (parsed.q && parsed.q.trim() !== "") {
      const q = parsed.q.trim();
      where.OR = [
        { firstName: { contains: q, mode: "insensitive" } },
        { lastName: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q, mode: "insensitive" } },
      ];
    }

    if (parsed.status) where.status = parsed.status;
    if (parsed.ownerId) where.ownerId = parsed.ownerId;
    if (parsed.tagId) where.tags = { some: { tagId: parsed.tagId } };

    const skip = (parsed.page - 1) * parsed.pageSize;

    const [items, total] = await Promise.all([
      prisma.lead.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        skip,
        take: parsed.pageSize,
        include: {
          owner: { select: { id: true, name: true, email: true } },
          tags: { include: { tag: true } },
          _count: { select: { activities: true, tasks: true } },
        },
      }),
      prisma.lead.count({ where }),
    ]);

    return { items: items as LeadListItem[], total };
  });
}

export async function getLead(id: string): Promise<LeadWithRelations> {
  const { id: leadId } = leadIdSchema.parse({ id });
  return withTenant(async (user) => {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        tags: { include: { tag: true } },
        activities: {
          include: { user: { select: { id: true, name: true, email: true } } },
          orderBy: { createdAt: "desc" },
          take: 100,
        },
        tasks: {
          include: { user: { select: { id: true, name: true, email: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!lead) {
      logger.warn({ leadId, teamId: user.teamId }, "lead not found");
      throw new Error("Lead not found.");
    }

    return lead as LeadWithRelations;
  });
}

export async function createLead(input: LeadCreateInput): Promise<Lead> {
  const data = leadCreateSchema.parse(input);
  return withTenant(async (user) => {
    const lead = await prisma.$transaction(async (tx) => {
      const created = await tx.lead.create({
        data: {
          // teamId is redundant — the tenant extension overrides it to user.teamId —
          // but Prisma's generated types require it since the extension is invisible
          // to TS. Keep it to satisfy the type; the value is authoritative regardless.
          teamId: user.teamId,
          firstName: data.firstName.trim(),
          lastName: normalizeOptionalString(data.lastName ?? undefined) ?? null,
          email: normalizeOptionalString(data.email ?? undefined) ?? null,
          phone: normalizeOptionalString(data.phone ?? undefined) ?? null,
          source: normalizeOptionalString(data.source ?? undefined) ?? null,
          status: data.status ?? "NEW",
          budgetMin: data.budgetMin ?? null,
          budgetMax: data.budgetMax ?? null,
          notes: data.notes ?? null,
          ownerId: data.ownerId ?? null,
        },
      });

      if (data.tagIds && data.tagIds.length > 0) {
        // LeadTag is parent-scoped — tenant auto-inject does not apply. The parent
        // lead we just created is already in this tenant, so tying tags to it is
        // safe. Tag IDs are tenant-scoped by the `Tag` model itself.
        await tx.leadTag.createMany({
          data: data.tagIds.map((tagId) => ({ leadId: created.id, tagId })),
        });
      }

      await tx.activity.create({
        data: {
          leadId: created.id,
          userId: user.id,
          type: "SYSTEM",
          body: "Lead created",
        },
      });

      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "lead.create",
          targetType: "Lead",
          targetId: created.id,
        },
      });

      return created;
    });

    logger.info({ leadId: lead.id, teamId: user.teamId }, "lead created");
    return lead;
  });
}

export async function updateLead(input: LeadUpdateInput): Promise<Lead> {
  const data = leadUpdateSchema.parse(input);
  return withTenant(async (user) => {
    // Verify lead exists in this tenant before mutating.
    const existing = await prisma.lead.findUnique({ where: { id: data.id } });
    if (!existing) throw new Error("Lead not found.");

    const updateData: Prisma.LeadUpdateInput = {};
    if (data.firstName !== undefined) updateData.firstName = data.firstName.trim();
    if (data.lastName !== undefined)
      updateData.lastName = normalizeOptionalString(data.lastName ?? undefined) ?? null;
    if (data.email !== undefined)
      updateData.email = normalizeOptionalString(data.email ?? undefined) ?? null;
    if (data.phone !== undefined)
      updateData.phone = normalizeOptionalString(data.phone ?? undefined) ?? null;
    if (data.source !== undefined)
      updateData.source = normalizeOptionalString(data.source ?? undefined) ?? null;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.budgetMin !== undefined) updateData.budgetMin = data.budgetMin ?? null;
    if (data.budgetMax !== undefined) updateData.budgetMax = data.budgetMax ?? null;
    if (data.notes !== undefined) updateData.notes = data.notes ?? null;
    if (data.ownerId !== undefined) {
      updateData.owner = data.ownerId
        ? { connect: { id: data.ownerId } }
        : { disconnect: true };
    }

    const lead = await prisma.$transaction(async (tx) => {
      const updated = await tx.lead.update({
        where: { id: data.id },
        data: updateData,
      });

      if (data.tagIds !== undefined) {
        // Replace tag pivots atomically.
        await tx.leadTag.deleteMany({ where: { leadId: data.id } });
        if (data.tagIds.length > 0) {
          await tx.leadTag.createMany({
            data: data.tagIds.map((tagId) => ({ leadId: data.id, tagId })),
          });
        }
      }

      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "lead.update",
          targetType: "Lead",
          targetId: data.id,
        },
      });

      return updated;
    });

    logger.info({ leadId: lead.id, teamId: user.teamId }, "lead updated");
    return lead;
  });
}

export async function deleteLead(id: string): Promise<{ id: string }> {
  const { id: leadId } = leadIdSchema.parse({ id });
  return withTenant(async (user) => {
    const existing = await prisma.lead.findUnique({ where: { id: leadId } });
    if (!existing) throw new Error("Lead not found.");

    await prisma.$transaction(async (tx) => {
      await tx.lead.delete({ where: { id: leadId } });
      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "lead.delete",
          targetType: "Lead",
          targetId: leadId,
        },
      });
    });

    logger.info({ leadId, teamId: user.teamId }, "lead deleted");
    return { id: leadId };
  });
}

export async function changeLeadStatus(input: LeadStatusInput): Promise<Lead> {
  const data = leadStatusSchema.parse(input);
  return withTenant(async (user) => {
    const existing = await prisma.lead.findUnique({ where: { id: data.id } });
    if (!existing) throw new Error("Lead not found.");

    if (existing.status === data.status) {
      // No-op — status unchanged. Return the current lead without audit noise.
      return existing;
    }

    const oldStatus = existing.status;

    const lead = await prisma.$transaction(async (tx) => {
      const updated = await tx.lead.update({
        where: { id: data.id },
        data: { status: data.status },
      });

      await tx.activity.create({
        data: {
          leadId: data.id,
          userId: user.id,
          type: "SYSTEM",
          body: `Status: ${oldStatus} → ${data.status}`,
        },
      });

      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "lead.status_change",
          targetType: "Lead",
          targetId: data.id,
          meta: { from: oldStatus, to: data.status },
        },
      });

      return updated;
    });

    logger.info(
      { leadId: lead.id, teamId: user.teamId, from: oldStatus, to: data.status },
      "lead status changed",
    );
    return lead;
  });
}

export async function listPipeline(): Promise<Record<LeadStatus, PipelineLead[]>> {
  return withTenant(async () => {
    const leads = await prisma.lead.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        status: true,
        budgetMin: true,
        budgetMax: true,
        updatedAt: true,
        owner: { select: { id: true, name: true, email: true } },
        tags: {
          select: {
            tag: { select: { id: true, name: true, color: true } },
          },
        },
      },
    });

    // Initialize every status bucket so the UI doesn't have to null-check columns.
    const grouped = ALL_LEAD_STATUSES.reduce(
      (acc, status) => {
        acc[status] = [];
        return acc;
      },
      {} as Record<LeadStatus, PipelineLead[]>,
    );

    for (const lead of leads) {
      grouped[lead.status].push(lead as PipelineLead);
    }

    return grouped;
  });
}

export async function listTeamMembers(): Promise<
  { id: string; name: string | null; email: string }[]
> {
  // User is not in TENANT_MODELS (see src/server/db.ts) because it has an optional
  // teamId and is managed by the Auth.js adapter. Use prismaUnscoped with an
  // explicit teamId filter to get the current team's members.
  return withTenant(async (user) => {
    return prismaUnscoped.user.findMany({
      where: { teamId: user.teamId },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    });
  });
}
