// Tenant-scoped service for external Integration rows (AES-GCM encrypted token
// storage + non-secret metadata). Today only the GOOGLE calendar integration
// lives here; Twilio/Resend/RentCast/DocuSign will follow the same shape.
//
// Scope rules:
//   - `saveGoogleIntegration` and `disconnectGoogleIntegration` both run inside
//     `withTenant`. The Integration model IS in TENANT_MODELS so the tenant
//     extension auto-injects `teamId` on writes — but Prisma's generated types
//     still require `teamId` explicitly on create paths (same as Phase 1/2).
//   - `getGoogleIntegration(teamId)` takes teamId explicitly and uses
//     `prismaUnscoped` because the CalendarProvider is invoked from background
//     jobs (cron, webhooks) that aren't inside a web-request tenant scope.

import { z } from "zod";
import { prisma, prismaUnscoped } from "@/server/db";
import { withTenant } from "@/lib/acl";
import { logger } from "@/lib/logger";
import { decrypt, encrypt } from "@/lib/crypto";

// ---------- Types ----------

// Mirrors the googleapis `Credentials` shape. `refresh_token` is only returned
// on the first consent (access_type=offline, prompt=consent) so downstream
// persistence must preserve the stored refresh_token when Google omits it on
// refresh.
export type GoogleTokenBlob = {
  access_token: string;
  refresh_token?: string;
  expiry_date?: number;
  scope?: string;
  token_type?: string;
};

export type GoogleIntegrationMeta = {
  calendarId: string;
  email: string;
  connectedAt: string;
};

// ---------- Schemas ----------

const saveInputSchema = z.object({
  tokens: z.object({
    access_token: z.string().min(1),
    refresh_token: z.string().optional(),
    expiry_date: z.number().optional(),
    scope: z.string().optional(),
    token_type: z.string().optional(),
  }),
  calendarId: z.string().min(1),
  email: z.string().email(),
});

// ---------- Service ----------

/**
 * Encrypt + upsert the Google integration for the caller's team. Called from
 * the OAuth callback handler and from the CalendarProvider when it refreshes
 * tokens in-flight.
 */
export async function saveGoogleIntegration(input: {
  tokens: GoogleTokenBlob;
  calendarId: string;
  email: string;
}): Promise<void> {
  const data = saveInputSchema.parse(input);
  await withTenant(async (user) => {
    const ciphertext = encrypt(JSON.stringify(data.tokens));
    const meta: GoogleIntegrationMeta = {
      calendarId: data.calendarId,
      email: data.email,
      connectedAt: new Date().toISOString(),
    };

    await prisma.$transaction(async (tx) => {
      await tx.integration.upsert({
        where: {
          teamId_kind: { teamId: user.teamId, kind: "GOOGLE" },
        },
        create: {
          // teamId is redundant (tenant extension auto-injects) but Prisma's
          // generated types require it. See Phase 1 developer notes.
          teamId: user.teamId,
          kind: "GOOGLE",
          ciphertext,
          meta,
        },
        update: {
          ciphertext,
          meta,
        },
      });

      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "integration.connect",
          targetType: "Integration",
          targetId: `${user.teamId}:GOOGLE`,
          meta: { kind: "GOOGLE", email: data.email, calendarId: data.calendarId },
        },
      });
    });

    logger.info(
      { teamId: user.teamId, kind: "GOOGLE", email: data.email },
      "google integration saved",
    );
  });
}

/**
 * Load + decrypt the Google integration for an explicit teamId. Uses
 * `prismaUnscoped` because callers (CalendarProvider, cron) may run outside a
 * web-request tenant scope. The caller must already know which team they
 * belong to — we do not validate the teamId here.
 */
export async function getGoogleIntegration(
  teamId: string,
): Promise<{ tokens: GoogleTokenBlob; meta: GoogleIntegrationMeta } | null> {
  const row = await prismaUnscoped.integration.findUnique({
    where: { teamId_kind: { teamId, kind: "GOOGLE" } },
  });
  if (!row) return null;

  let tokens: GoogleTokenBlob;
  try {
    tokens = JSON.parse(decrypt(row.ciphertext)) as GoogleTokenBlob;
  } catch (err) {
    logger.error(
      { teamId, kind: "GOOGLE", err: (err as Error).message },
      "failed to decrypt google integration ciphertext",
    );
    return null;
  }

  const meta = (row.meta ?? {}) as Partial<GoogleIntegrationMeta>;
  return {
    tokens,
    meta: {
      calendarId: meta.calendarId ?? "primary",
      email: meta.email ?? "",
      connectedAt: meta.connectedAt ?? row.createdAt.toISOString(),
    },
  };
}

/**
 * Delete the caller team's Google integration and attempt a best-effort token
 * revocation at Google. Failures during revocation are swallowed — local
 * cleanup always succeeds.
 */
export async function disconnectGoogleIntegration(): Promise<void> {
  await withTenant(async (user) => {
    const existing = await prisma.integration.findUnique({
      where: { teamId_kind: { teamId: user.teamId, kind: "GOOGLE" } },
    });
    if (!existing) {
      logger.info({ teamId: user.teamId }, "google integration already disconnected");
      return;
    }

    // Best-effort revoke. If Google rejects (already revoked, network error),
    // continue with local deletion regardless.
    let tokens: GoogleTokenBlob | null = null;
    try {
      tokens = JSON.parse(decrypt(existing.ciphertext)) as GoogleTokenBlob;
    } catch (err) {
      logger.warn(
        { teamId: user.teamId, err: (err as Error).message },
        "could not decrypt token blob for revocation; proceeding with delete",
      );
    }

    if (tokens?.refresh_token || tokens?.access_token) {
      const tokenToRevoke = tokens.refresh_token ?? tokens.access_token;
      try {
        await fetch(
          `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke!)}`,
          { method: "POST" },
        );
      } catch (err) {
        logger.warn(
          { teamId: user.teamId, err: (err as Error).message },
          "google token revoke failed (continuing with local delete)",
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.integration.delete({
        where: { teamId_kind: { teamId: user.teamId, kind: "GOOGLE" } },
      });

      await tx.auditLog.create({
        data: {
          teamId: user.teamId,
          userId: user.id,
          action: "integration.disconnect",
          targetType: "Integration",
          targetId: `${user.teamId}:GOOGLE`,
          meta: { kind: "GOOGLE" },
        },
      });
    });

    logger.info({ teamId: user.teamId, kind: "GOOGLE" }, "google integration disconnected");
  });
}
