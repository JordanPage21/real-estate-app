// POST /api/integrations/google/disconnect — tears down the caller team's
// Google integration. Delegates to `disconnectGoogleIntegration` which handles
// the best-effort token revocation + local delete + audit log within its own
// tenant scope.

import { requireSessionOrThrow } from "@/lib/acl";
import { logger } from "@/lib/logger";
import { disconnectGoogleIntegration } from "@/server/services/integrations";

export async function POST(_req: Request): Promise<Response> {
  try {
    await requireSessionOrThrow();

    const appUrl = process.env.APP_URL;
    if (!appUrl) {
      logger.warn({}, "google disconnect attempted without APP_URL configured");
      return Response.json({ error: "APP_URL is not configured." }, { status: 501 });
    }

    await disconnectGoogleIntegration();

    return Response.redirect(
      new URL("/settings/integrations?disconnected=google", appUrl).toString(),
      303,
    );
  } catch (err) {
    logger.error({ err: (err as Error).message }, "google disconnect failed");
    return Response.json({ error: "Google disconnect failed" }, { status: 500 });
  }
}
