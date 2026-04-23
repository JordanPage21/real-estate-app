import { z } from "zod";
import { Prisma, type Property, type LeadProperty, type PropertyStatus } from "@prisma/client";
import { prisma } from "@/server/db";
import { withTenant } from "@/lib/acl";
import { logger } from "@/lib/logger";
import { createActivity } from "@/server/services/activities";
import { getRealEstateProvider } from "@/server/providers/realEstate";
import type { ProviderListing } from "@/server/providers/realEstate/types";

// NOTE: this file is the Phase 2 skeleton/contract. The UI tracks (C, D) import
// the types and Zod schemas below; Track B replaces the stubbed functions with
// real implementations. Every stub is a real `async` function that throws —
// `declare function` would break the runtime module graph (see Phase 1 notes).

// ---------- Input schemas ----------

export const propertyIdSchema = z.object({ id: z.string().cuid() });

const statusEnum = z.enum(["ACTIVE", "PENDING", "SOLD", "OFF_MARKET"]);

export const propertyCreateSchema = z.object({
  address: z.string().min(1, "Address required").max(200),
  city: z.string().max(120).optional().nullable().or(z.literal("")),
  state: z.string().max(40).optional().nullable().or(z.literal("")),
  zip: z.string().max(16).optional().nullable().or(z.literal("")),
  price: z.coerce.number().int().nonnegative().optional().nullable(),
  beds: z.coerce.number().int().nonnegative().optional().nullable(),
  baths: z.coerce.number().nonnegative().optional().nullable(),
  sqft: z.coerce.number().int().nonnegative().optional().nullable(),
  lotSqft: z.coerce.number().int().nonnegative().optional().nullable(),
  status: statusEnum.optional(),
  description: z.string().max(10_000).optional().nullable(),
  photos: z.array(z.string().url()).optional(),
});

export const propertyUpdateSchema = propertyCreateSchema.partial().extend({
  id: z.string().cuid(),
});

export const propertyListFiltersSchema = z.object({
  q: z.string().optional(),
  status: statusEnum.optional(),
  city: z.string().optional(),
  priceMin: z.coerce.number().int().nonnegative().optional(),
  priceMax: z.coerce.number().int().nonnegative().optional(),
  bedsMin: z.coerce.number().int().nonnegative().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(200).default(50),
});

// Used by the external-search UI. Also used by the results page to read `q`
// from searchParams and display provider results before save.
export const providerSearchSchema = z.object({
  query: z.string().min(1, "Search query required").max(200),
});

// Save a provider result into the team library. The service re-fetches the
// listing via provider.getListing(externalId) for authoritative data.
export const providerSaveSchema = z.object({
  externalId: z.string().min(1),
  externalSource: z.string().min(1),
});

export const attachLeadSchema = z.object({
  propertyId: z.string().cuid(),
  leadId: z.string().cuid(),
});

export const detachLeadSchema = attachLeadSchema;

// ---------- Types ----------

export type PropertyCreateInput = z.infer<typeof propertyCreateSchema>;
export type PropertyUpdateInput = z.infer<typeof propertyUpdateSchema>;
export type PropertyListFilters = z.infer<typeof propertyListFiltersSchema>;
export type ProviderSearchInput = z.infer<typeof providerSearchSchema>;
export type ProviderSaveInput = z.infer<typeof providerSaveSchema>;
export type AttachLeadInput = z.infer<typeof attachLeadSchema>;
export type DetachLeadInput = z.infer<typeof detachLeadSchema>;

export type PropertyListItem = Property & {
  _count: { leads: number };
};

export type PropertyWithRelations = Property & {
  leads: (LeadProperty & {
    lead: {
      id: string;
      firstName: string;
      lastName: string | null;
      email: string | null;
      status: string;
    };
    savedBy: { id: string; name: string | null; email: string } | null;
  })[];
};

// For Track D (lead detail "Saved properties" section).
export type LeadPropertyWithProperty = LeadProperty & {
  property: Property;
  savedBy: { id: string; name: string | null; email: string } | null;
};

// Re-export so downstream tracks can use it without importing from the provider layer.
export type { ProviderListing };
export type { PropertyStatus };

// ---------- Helpers ----------

// Normalize empty strings (from HTML forms) to null so we don't store "".
function normalizeOptionalString(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

// ---------- Service implementations ----------

export async function listProperties(
  filters: PropertyListFilters,
): Promise<{ items: PropertyListItem[]; total: number }> {
  const parsed = propertyListFiltersSchema.parse(filters);
  return withTenant(async () => {
    const where: Prisma.PropertyWhereInput = {};

    if (parsed.q && parsed.q.trim() !== "") {
      const q = parsed.q.trim();
      where.OR = [
        { address: { contains: q, mode: "insensitive" } },
        { city: { contains: q, mode: "insensitive" } },
        { zip: { contains: q, mode: "insensitive" } },
      ];
    }

    if (parsed.status) where.status = parsed.status;
    if (parsed.city) where.city = parsed.city;

    if (parsed.priceMin !== undefined || parsed.priceMax !== undefined) {
      where.price = {};
      if (parsed.priceMin !== undefined) where.price.gte = parsed.priceMin;
      if (parsed.priceMax !== undefined) where.price.lte = parsed.priceMax;
    }

    if (parsed.bedsMin !== undefined) {
      where.beds = { gte: parsed.bedsMin };
    }

    const skip = (parsed.page - 1) * parsed.pageSize;

    const [items, total] = await Promise.all([
      prisma.property.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        skip,
        take: parsed.pageSize,
        include: {
          _count: { select: { leads: true } },
        },
      }),
      prisma.property.count({ where }),
    ]);

    return { items: items as PropertyListItem[], total };
  });
}

export async function getProperty(id: string): Promise<PropertyWithRelations> {
  const { id: propertyId } = propertyIdSchema.parse({ id });
  return withTenant(async (user) => {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
      include: {
        leads: {
          include: {
            lead: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                status: true,
              },
            },
            savedBy: { select: { id: true, name: true, email: true } },
          },
          orderBy: { savedAt: "desc" },
        },
      },
    });

    if (!property) {
      logger.warn({ propertyId, teamId: user.teamId }, "property not found");
      throw new Error("Property not found.");
    }

    return property as PropertyWithRelations;
  });
}

export async function createPropertyManual(input: PropertyCreateInput): Promise<Property> {
  const data = propertyCreateSchema.parse(input);
  return withTenant(async (user) => {
    const property = await prisma.$transaction(async (tx) => {
      const created = await tx.property.create({
        data: {
          // teamId is redundant (the tenant extension overrides it) but required
          // by Prisma's generated types. Keep it for TS satisfaction.
          teamId: user.teamId,
          address: data.address.trim(),
          city: normalizeOptionalString(data.city ?? undefined) ?? null,
          state: normalizeOptionalString(data.state ?? undefined) ?? null,
          zip: normalizeOptionalString(data.zip ?? undefined) ?? null,
          price: data.price ?? null,
          beds: data.beds ?? null,
          baths: data.baths ?? null,
          sqft: data.sqft ?? null,
          lotSqft: data.lotSqft ?? null,
          status: data.status ?? "ACTIVE",
          description: data.description ?? null,
          photos: data.photos ?? undefined,
        },
      });

      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "property.create",
          targetType: "Property",
          targetId: created.id,
        },
      });

      return created;
    });

    logger.info({ propertyId: property.id, teamId: user.teamId }, "property created");
    return property;
  });
}

export async function updateProperty(input: PropertyUpdateInput): Promise<Property> {
  const data = propertyUpdateSchema.parse(input);
  return withTenant(async (user) => {
    const existing = await prisma.property.findUnique({ where: { id: data.id } });
    if (!existing) throw new Error("Property not found.");

    const updateData: Prisma.PropertyUpdateInput = {};
    if (data.address !== undefined) updateData.address = data.address.trim();
    if (data.city !== undefined)
      updateData.city = normalizeOptionalString(data.city ?? undefined) ?? null;
    if (data.state !== undefined)
      updateData.state = normalizeOptionalString(data.state ?? undefined) ?? null;
    if (data.zip !== undefined)
      updateData.zip = normalizeOptionalString(data.zip ?? undefined) ?? null;
    if (data.price !== undefined) updateData.price = data.price ?? null;
    if (data.beds !== undefined) updateData.beds = data.beds ?? null;
    if (data.baths !== undefined) updateData.baths = data.baths ?? null;
    if (data.sqft !== undefined) updateData.sqft = data.sqft ?? null;
    if (data.lotSqft !== undefined) updateData.lotSqft = data.lotSqft ?? null;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.description !== undefined) updateData.description = data.description ?? null;
    if (data.photos !== undefined) updateData.photos = data.photos;

    const property = await prisma.$transaction(async (tx) => {
      const updated = await tx.property.update({
        where: { id: data.id },
        data: updateData,
      });

      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "property.update",
          targetType: "Property",
          targetId: data.id,
        },
      });

      return updated;
    });

    logger.info({ propertyId: property.id, teamId: user.teamId }, "property updated");
    return property;
  });
}

export async function deleteProperty(id: string): Promise<{ id: string }> {
  const { id: propertyId } = propertyIdSchema.parse({ id });
  return withTenant(async (user) => {
    const existing = await prisma.property.findUnique({ where: { id: propertyId } });
    if (!existing) throw new Error("Property not found.");

    await prisma.$transaction(async (tx) => {
      await tx.property.delete({ where: { id: propertyId } });
      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "property.delete",
          targetType: "Property",
          targetId: propertyId,
        },
      });
    });

    logger.info({ propertyId, teamId: user.teamId }, "property deleted");
    return { id: propertyId };
  });
}

/**
 * Call the configured real-estate provider to search by address. Pure
 * passthrough — does not persist. Use saveProviderListing() to persist.
 *
 * Still wrapped in withTenant() so search requires an authed session (even
 * though no DB access occurs here).
 */
export async function searchExternalListings(
  input: ProviderSearchInput,
): Promise<ProviderListing[]> {
  const { query } = providerSearchSchema.parse(input);
  return withTenant(async (user) => {
    logger.info({ teamId: user.teamId, query }, "provider search");
    return getRealEstateProvider().searchByAddress(query);
  });
}

/**
 * Upsert a Property from a provider listing. Re-fetches via getListing for
 * authoritative data, writes into the team library, and caches the raw
 * provider response in `Property.raw`.
 */
export async function saveProviderListing(input: ProviderSaveInput): Promise<Property> {
  const data = providerSaveSchema.parse(input);
  return withTenant(async (user) => {
    const listing = await getRealEstateProvider().getListing(data.externalId);
    if (!listing) {
      throw new Error("Listing not found.");
    }

    const property = await prisma.$transaction(async (tx) => {
      // Use composite unique key (teamId, externalSource, externalId). teamId is
      // injected on both `where` and `create` paths by the tenant extension but
      // the generated types still require it explicitly.
      const upserted = await tx.property.upsert({
        where: {
          teamId_externalSource_externalId: {
            teamId: user.teamId,
            externalSource: listing.externalSource,
            externalId: listing.externalId,
          },
        },
        create: {
          teamId: user.teamId,
          externalId: listing.externalId,
          externalSource: listing.externalSource,
          address: listing.address,
          city: listing.city,
          state: listing.state,
          zip: listing.zip,
          price: listing.price,
          beds: listing.beds,
          baths: listing.baths,
          sqft: listing.sqft,
          lotSqft: listing.lotSqft,
          status: listing.status,
          description: listing.description,
          photos: listing.photos as Prisma.InputJsonValue,
          raw: (listing.raw ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        },
        update: {
          address: listing.address,
          city: listing.city,
          state: listing.state,
          zip: listing.zip,
          price: listing.price,
          beds: listing.beds,
          baths: listing.baths,
          sqft: listing.sqft,
          lotSqft: listing.lotSqft,
          status: listing.status,
          description: listing.description,
          photos: listing.photos as Prisma.InputJsonValue,
          raw: (listing.raw ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        },
      });

      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "property.save_from_provider",
          targetType: "Property",
          targetId: upserted.id,
          meta: {
            externalId: listing.externalId,
            externalSource: listing.externalSource,
          },
        },
      });

      return upserted;
    });

    logger.info(
      {
        propertyId: property.id,
        teamId: user.teamId,
        externalSource: listing.externalSource,
        externalId: listing.externalId,
      },
      "property saved from provider",
    );
    return property;
  });
}

/**
 * Associate a property with a lead (LeadProperty pivot). Also logs a SYSTEM
 * activity on the lead ("Saved property <address>"). Idempotent — attaching
 * an already-attached property returns the existing row without a new activity.
 */
export async function attachPropertyToLead(input: AttachLeadInput): Promise<LeadProperty> {
  const data = attachLeadSchema.parse(input);
  return withTenant(async (user) => {
    // Verify both parents are in this tenant by loading via the scoped client.
    const lead = await prisma.lead.findUnique({ where: { id: data.leadId } });
    if (!lead) throw new Error("Lead not found.");

    const property = await prisma.property.findUnique({ where: { id: data.propertyId } });
    if (!property) throw new Error("Property not found.");

    // Idempotent — if already attached, return existing row without audit/activity noise.
    const existing = await prisma.leadProperty.findUnique({
      where: {
        leadId_propertyId: { leadId: data.leadId, propertyId: data.propertyId },
      },
    });
    if (existing) {
      return existing;
    }

    const leadProperty = await prisma.leadProperty.create({
      data: {
        leadId: data.leadId,
        propertyId: data.propertyId,
        savedById: user.id,
      },
    });

    // Log activity via service (enforces parent ownership again, which is fine).
    await createActivity({
      leadId: data.leadId,
      type: "SYSTEM",
      body: `Saved property: ${property.address}`,
    });

    await prisma.auditLog.create({
      data: {
        teamId: user.teamId,
        userId: user.id,
        action: "property.attach_lead",
        targetType: "Property",
        targetId: data.propertyId,
        meta: { leadId: data.leadId },
      },
    });

    logger.info(
      { propertyId: data.propertyId, leadId: data.leadId, teamId: user.teamId },
      "property attached to lead",
    );
    return leadProperty;
  });
}

export async function detachPropertyFromLead(
  input: DetachLeadInput,
): Promise<{ propertyId: string; leadId: string }> {
  const data = detachLeadSchema.parse(input);
  return withTenant(async (user) => {
    // Verify both parents are in this tenant.
    const lead = await prisma.lead.findUnique({ where: { id: data.leadId } });
    if (!lead) throw new Error("Lead not found.");

    const property = await prisma.property.findUnique({ where: { id: data.propertyId } });
    if (!property) throw new Error("Property not found.");

    // No-op if not attached (idempotent).
    const existing = await prisma.leadProperty.findUnique({
      where: {
        leadId_propertyId: { leadId: data.leadId, propertyId: data.propertyId },
      },
    });
    if (!existing) {
      return { propertyId: data.propertyId, leadId: data.leadId };
    }

    await prisma.$transaction(async (tx) => {
      await tx.leadProperty.delete({
        where: {
          leadId_propertyId: { leadId: data.leadId, propertyId: data.propertyId },
        },
      });

      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "property.detach_lead",
          targetType: "Property",
          targetId: data.propertyId,
          meta: { leadId: data.leadId },
        },
      });
    });

    logger.info(
      { propertyId: data.propertyId, leadId: data.leadId, teamId: user.teamId },
      "property detached from lead",
    );
    return { propertyId: data.propertyId, leadId: data.leadId };
  });
}

/**
 * List properties saved to a lead (for lead-detail "Saved properties" section).
 * Validates parent ownership first.
 */
export async function listLeadProperties(leadId: string): Promise<LeadPropertyWithProperty[]> {
  const { id } = z.object({ id: z.string().cuid() }).parse({ id: leadId });
  return withTenant(async () => {
    const lead = await prisma.lead.findUnique({ where: { id } });
    if (!lead) throw new Error("Lead not found.");

    const rows = await prisma.leadProperty.findMany({
      where: { leadId: id },
      include: {
        property: true,
        savedBy: { select: { id: true, name: true, email: true } },
      },
      orderBy: { savedAt: "desc" },
    });

    return rows as LeadPropertyWithProperty[];
  });
}

/**
 * List leads that have saved a property (for property-detail "Saved to leads" section).
 */
export async function listPropertyLeads(
  propertyId: string,
): Promise<PropertyWithRelations["leads"]> {
  const { id } = propertyIdSchema.parse({ id: propertyId });
  return withTenant(async () => {
    const property = await prisma.property.findUnique({ where: { id } });
    if (!property) throw new Error("Property not found.");

    const rows = await prisma.leadProperty.findMany({
      where: { propertyId: id },
      include: {
        lead: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            status: true,
          },
        },
        savedBy: { select: { id: true, name: true, email: true } },
      },
      orderBy: { savedAt: "desc" },
    });

    return rows as PropertyWithRelations["leads"];
  });
}
