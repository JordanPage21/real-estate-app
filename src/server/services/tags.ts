import { z } from "zod";
import { Prisma, type Tag } from "@prisma/client";
import { prisma } from "@/server/db";
import { withTenant } from "@/lib/acl";
import { logger } from "@/lib/logger";

// ---------- Input schemas ----------

export const tagCreateSchema = z.object({
  name: z.string().min(1).max(50),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a hex like #a1b2c3")
    .optional()
    .nullable(),
});

export const tagIdSchema = z.object({ id: z.string().cuid() });

// ---------- Types ----------

export type TagCreateInput = z.infer<typeof tagCreateSchema>;

// ---------- Service implementations ----------

/**
 * List all tags for the current tenant. Tag is in TENANT_MODELS so findMany
 * is auto-filtered by teamId.
 */
export async function listTags(): Promise<Tag[]> {
  return withTenant(async () => {
    return prisma.tag.findMany({ orderBy: { name: "asc" } });
  });
}

export async function createTag(input: TagCreateInput): Promise<Tag> {
  const data = tagCreateSchema.parse(input);
  return withTenant(async (user) => {
    try {
      const tag = await prisma.tag.create({
        data: {
          // teamId is redundant — extension overrides — but required by Prisma types.
          teamId: user.teamId,
          name: data.name.trim(),
          color: data.color ?? null,
        },
      });
      logger.info({ tagId: tag.id, teamId: user.teamId }, "tag created");
      return tag;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new Error("A tag with this name already exists.");
      }
      throw err;
    }
  });
}

export async function deleteTag(id: string): Promise<{ id: string }> {
  const { id: tagId } = tagIdSchema.parse({ id });
  return withTenant(async (user) => {
    // Tag is tenant-scoped — the extension auto-adds teamId to where on delete,
    // so a cross-tenant id will produce P2025 (record not found).
    try {
      await prisma.tag.delete({ where: { id: tagId } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
        throw new Error("Tag not found.");
      }
      throw err;
    }
    logger.info({ tagId, teamId: user.teamId }, "tag deleted");
    return { id: tagId };
  });
}
