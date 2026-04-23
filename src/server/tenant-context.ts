import { AsyncLocalStorage } from "node:async_hooks";

export type TenantContext = {
  userId: string;
  teamId: string;
  role: "AGENT" | "ADMIN";
};

// Pin to globalThis so HMR reloads and module duplication across server-component
// vs server-action bundle graphs share the same AsyncLocalStorage instance.
// Without this, `getTenant()` in one module can see `undefined` while another module
// called `runWithTenant()` moments earlier — the symptom is "Refusing to run X
// without tenant context" errors from within withTenant() callbacks.

declare global {
  // eslint-disable-next-line no-var
  var __tenant_als: AsyncLocalStorage<TenantContext> | undefined;
}

const storage: AsyncLocalStorage<TenantContext> =
  globalThis.__tenant_als ?? new AsyncLocalStorage<TenantContext>();
globalThis.__tenant_als = storage;

export function runWithTenant<T>(ctx: TenantContext, fn: () => Promise<T> | T): Promise<T> | T {
  return storage.run(ctx, fn);
}

export function getTenant(): TenantContext | undefined {
  return storage.getStore();
}

export function requireTenant(): TenantContext {
  const ctx = storage.getStore();
  if (!ctx) throw new Error("Tenant context is not set. Wrap the call in runWithTenant().");
  return ctx;
}
