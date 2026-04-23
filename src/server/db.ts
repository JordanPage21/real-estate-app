import { PrismaClient, Prisma } from "@prisma/client";
import { getTenant } from "./tenant-context";

// Models that MUST be tenant-scoped. Reads auto-filter; writes auto-inject teamId.
const TENANT_MODELS = new Set<string>([
  "Lead",
  "Tag",
  "Property",
  "Document",
  "AuditLog",
  "Integration",
  "Invite",
]);

// Models that are tenant-scoped *through a parent* (validated at the service layer
// via parent ownership). Not filtered here: Activity, Task, LeadProperty, Showing, LeadTag.

const READ_OPS = new Set([
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "findUnique",
  "findUniqueOrThrow",
  "count",
  "aggregate",
  "groupBy",
]);

const WHERE_OPS = new Set(["update", "updateMany", "delete", "deleteMany", "upsert"]);

function buildTenantExtension() {
  return Prisma.defineExtension({
    name: "tenant-isolation",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!TENANT_MODELS.has(model)) return query(args);

          const tenant = getTenant();
          if (!tenant) {
            throw new Error(
              `Refusing to run ${model}.${operation} without tenant context. ` +
                `Wrap the call in runWithTenant() or use an explicit system-scoped helper.`,
            );
          }

          const { teamId } = tenant;
          const nextArgs: Record<string, unknown> = { ...(args as object) };

          if (READ_OPS.has(operation)) {
            const where = (nextArgs.where as Record<string, unknown> | undefined) ?? {};
            nextArgs.where = { ...where, teamId };
          } else if (operation === "create") {
            nextArgs.data = { ...(nextArgs.data as object), teamId };
          } else if (operation === "createMany" || operation === "createManyAndReturn") {
            const data = (nextArgs.data as Array<Record<string, unknown>> | Record<string, unknown>) ?? [];
            nextArgs.data = Array.isArray(data)
              ? data.map((row) => ({ ...row, teamId }))
              : { ...data, teamId };
          } else if (WHERE_OPS.has(operation)) {
            const where = (nextArgs.where as Record<string, unknown> | undefined) ?? {};
            nextArgs.where = { ...where, teamId };
            if (operation === "upsert") {
              const create = (nextArgs.create as Record<string, unknown> | undefined) ?? {};
              nextArgs.create = { ...create, teamId };
            }
          }

          return query(nextArgs);
        },
      },
    },
  });
}

declare global {
  // eslint-disable-next-line no-var
  var __prisma: ReturnType<typeof buildClient> | undefined;
}

function buildClient() {
  const base = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
  return base.$extends(buildTenantExtension());
}

export const prisma = global.__prisma ?? buildClient();
if (process.env.NODE_ENV !== "production") global.__prisma = prisma;

/**
 * Escape hatch for code that legitimately needs to run without tenant scoping
 * (e.g., Auth.js adapter during sign-in, system-level lookups). Use sparingly.
 */
export const prismaUnscoped = new PrismaClient({
  log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
});

export { Prisma };
