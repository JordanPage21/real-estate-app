// GET /api/integrations/google/callback — completes the Google OAuth dance.
// Validates the CSRF `state` cookie set by `/connect`, exchanges the auth code
// for tokens, fetches the Google account email via userinfo, and persists both
// via `saveGoogleIntegration` (tenant-scoped to the caller's team).

import { cookies } from "next/headers";
import { google } from "googleapis";
import { requireSessionOrThrow } from "@/lib/acl";
import { logger } from "@/lib/logger";
import { saveGoogleIntegration } from "@/server/services/integrations";

export async function GET(req: Request): Promise<Response> {
  try {
    await requireSessionOrThrow();

    const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
    const appUrl = process.env.APP_URL;

    if (!clientId || !clientSecret || !appUrl) {
      logger.warn(
        {
          hasClientId: !!clientId,
          hasClientSecret: !!clientSecret,
          hasAppUrl: !!appUrl,
        },
        "google callback attempted without full configuration",
      );
      return Response.json({ error: "Google Calendar is not configured." }, { status: 501 });
    }

    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");

    const jar = await cookies();
    const expectedState = jar.get("gcal_oauth_state")?.value;

    if (!code || !state || !expectedState || state !== expectedState) {
      logger.warn(
        { hasCode: !!code, hasState: !!state, hasExpectedState: !!expectedState, match: state === expectedState },
        "google callback rejected: invalid OAuth state",
      );
      return Response.json({ error: "Invalid OAuth state" }, { status: 400 });
    }

    jar.delete("gcal_oauth_state");

    const redirectUri = `${appUrl}/api/integrations/google/callback`;
    const oauth2 = new google.auth.OAuth2({
      clientId,
      clientSecret,
      redirectUri,
    });

    const { tokens } = await oauth2.getToken(code);
    oauth2.setCredentials(tokens);

    if (!tokens.access_token) {
      logger.error({}, "google callback: no access_token returned from token exchange");
      return Response.json({ error: "No access token returned" }, { status: 400 });
    }

    const userinfo = await google.oauth2({ version: "v2", auth: oauth2 }).userinfo.get();
    const email = userinfo.data.email;
    if (!email) {
      logger.error({}, "google callback: userinfo returned no email");
      return Response.json({ error: "Could not resolve Google account email" }, { status: 400 });
    }

    await saveGoogleIntegration({
      tokens: {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token ?? undefined,
        expiry_date: tokens.expiry_date ?? undefined,
        scope: tokens.scope ?? undefined,
        token_type: tokens.token_type ?? undefined,
      },
      calendarId: "primary",
      email,
    });

    return Response.redirect(
      new URL("/settings/integrations?connected=google", appUrl).toString(),
      303,
    );
  } catch (err) {
    logger.error({ err: (err as Error).message }, "google callback failed");
    return Response.json({ error: "Google OAuth callback failed" }, { status: 500 });
  }
}
