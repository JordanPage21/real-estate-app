// POST /api/integrations/google/connect — kicks off the Google OAuth consent
// flow. Generates a CSRF `state`, stashes it in an httpOnly cookie, and
// redirects the browser to Google. The callback route at
// `/api/integrations/google/callback` completes the exchange.

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { google } from "googleapis";
import { requireSessionOrThrow } from "@/lib/acl";
import { logger } from "@/lib/logger";

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/userinfo.email",
];

export async function POST(_req: Request): Promise<Response> {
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
        "google connect attempted without full configuration",
      );
      return Response.json({ error: "Google Calendar is not configured." }, { status: 501 });
    }

    const state = randomBytes(16).toString("hex");

    const jar = await cookies();
    jar.set("gcal_oauth_state", state, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 600,
      path: "/",
    });

    const redirectUri = `${appUrl}/api/integrations/google/callback`;
    const oauth2 = new google.auth.OAuth2({
      clientId,
      clientSecret,
      redirectUri,
    });

    const url = oauth2.generateAuthUrl({
      access_type: "offline",
      prompt: "consent",
      scope: GOOGLE_SCOPES,
      state,
      include_granted_scopes: true,
    });

    return Response.redirect(url, 303);
  } catch (err) {
    logger.error({ err: (err as Error).message }, "google connect failed");
    throw err;
  }
}
