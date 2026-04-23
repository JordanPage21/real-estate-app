import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import type { Role } from "@prisma/client";
import { runWithTenant, type TenantContext } from "@/server/tenant-context";

export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
  teamId: string;
  role: Role;
};

export class UnauthorizedError extends Error {
  constructor(message = "Unauthorized") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/**
 * Returns the current session user or redirects to /login.
 * Use in server components and server actions that require auth.
 */
export async function requireSession(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user?.id || !session.user.teamId) {
    redirect("/login");
  }
  return {
    id: session.user.id,
    email: session.user.email!,
    name: session.user.name ?? null,
    teamId: session.user.teamId,
    role: session.user.role,
  };
}

/**
 * Variant that throws instead of redirecting — use in API routes and RPC handlers
 * where a redirect would be inappropriate.
 */
export async function requireSessionOrThrow(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user?.id || !session.user.teamId) {
    throw new UnauthorizedError();
  }
  return {
    id: session.user.id,
    email: session.user.email!,
    name: session.user.name ?? null,
    teamId: session.user.teamId,
    role: session.user.role,
  };
}

export async function requireRole(role: Role): Promise<SessionUser> {
  const user = await requireSession();
  if (user.role !== role && !(role === "AGENT" && user.role === "ADMIN")) {
    throw new ForbiddenError(`Requires role ${role}.`);
  }
  return user;
}

export function tenantFromSession(user: SessionUser): TenantContext {
  return { userId: user.id, teamId: user.teamId, role: user.role };
}

/**
 * Execute `fn` with tenant context derived from the current session.
 * All tenant-scoped Prisma calls made inside `fn` will auto-filter by teamId.
 */
export async function withTenant<T>(fn: (user: SessionUser) => Promise<T>): Promise<T> {
  const user = await requireSession();
  return runWithTenant(tenantFromSession(user), () => fn(user)) as Promise<T>;
}
