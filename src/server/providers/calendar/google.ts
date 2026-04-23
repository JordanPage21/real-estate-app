// Google Calendar implementation of the `CalendarProvider` interface. Called
// from the showings service via the factory in `./index.ts` — never imported
// directly. Per-team OAuth tokens come from the Integration table (via
// `getGoogleIntegration`), so this class is a pure adapter: it doesn't know
// how tokens were persisted, it just loads + uses them.

import { google } from "googleapis";
import { logger } from "@/lib/logger";
import { getGoogleIntegration } from "@/server/services/integrations";
import type { CalendarEventInput, CalendarProvider, SyncResult } from "./types";

export type GoogleCalendarProviderConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export class GoogleCalendarProvider implements CalendarProvider {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly redirectUri: string;

  constructor(config: GoogleCalendarProviderConfig) {
    this.clientId = config.clientId;
    this.clientSecret = config.clientSecret;
    this.redirectUri = config.redirectUri;
  }

  async syncEvent(
    teamId: string,
    input: CalendarEventInput,
    providerEventId: string | null,
  ): Promise<SyncResult> {
    const integration = await getGoogleIntegration(teamId);
    if (!integration) {
      logger.warn(
        { provider: "calendar:google", teamId, showingId: input.showingId, providerEventId },
        "GoogleCalendarProvider.syncEvent — no integration for team; falling back to synthetic id",
      );
      return { eventId: providerEventId ?? `null-${input.showingId}` };
    }

    const { tokens, meta } = integration;
    const oauth2 = new google.auth.OAuth2({
      clientId: this.clientId,
      clientSecret: this.clientSecret,
      redirectUri: this.redirectUri,
    });
    oauth2.setCredentials(tokens);

    const calendar = google.calendar({ version: "v3", auth: oauth2 });
    const calendarId = meta.calendarId ?? "primary";

    const body = {
      summary: input.summary,
      description: input.description ?? undefined,
      location: input.location ?? undefined,
      start: {
        dateTime: input.startAt.toISOString(),
        timeZone: input.timeZone ?? "UTC",
      },
      end: {
        dateTime: input.endAt.toISOString(),
        timeZone: input.timeZone ?? "UTC",
      },
      attendees: input.attendees.map((a) => ({
        email: a.email,
        displayName: a.displayName ?? undefined,
      })),
    };

    try {
      const response = providerEventId
        ? await calendar.events.patch({
            calendarId,
            eventId: providerEventId,
            requestBody: body,
            sendUpdates: "all",
          })
        : await calendar.events.insert({
            calendarId,
            requestBody: body,
            sendUpdates: "all",
          });

      // TODO: persist refreshed tokens. `oauth2.credentials.access_token` may
      // differ from the stored `tokens.access_token` after googleapis
      // transparently refreshes, but `saveGoogleIntegration` requires a
      // `withTenant` scope (i.e. an authenticated web request) that this
      // provider — called from background jobs too — can't guarantee. Revisit
      // when we add a scope-free persistence path for provider-initiated refresh.
      if (oauth2.credentials.access_token !== tokens.access_token) {
        logger.debug(
          { provider: "calendar:google", teamId, showingId: input.showingId },
          "google access_token refreshed in-flight; persistence deferred (see TODO)",
        );
      }

      const eventId = response.data.id;
      if (!eventId) {
        throw new Error("google calendar returned no event id");
      }
      return { eventId };
    } catch (err) {
      logger.error(
        {
          provider: "calendar:google",
          teamId,
          showingId: input.showingId,
          providerEventId,
          err: (err as Error).message,
        },
        "GoogleCalendarProvider.syncEvent failed",
      );
      throw err;
    }
  }

  async revokeEvent(teamId: string, providerEventId: string): Promise<void> {
    const integration = await getGoogleIntegration(teamId);
    if (!integration) {
      logger.warn(
        { provider: "calendar:google", teamId, providerEventId },
        "GoogleCalendarProvider.revokeEvent — no integration for team; skipping",
      );
      return;
    }

    const { tokens, meta } = integration;
    const oauth2 = new google.auth.OAuth2({
      clientId: this.clientId,
      clientSecret: this.clientSecret,
      redirectUri: this.redirectUri,
    });
    oauth2.setCredentials(tokens);

    const calendar = google.calendar({ version: "v3", auth: oauth2 });
    const calendarId = meta.calendarId ?? "primary";

    try {
      await calendar.events.delete({
        calendarId,
        eventId: providerEventId,
        sendUpdates: "all",
      });
    } catch (err) {
      const e = err as { code?: number | string; status?: number | string; message?: string };
      const code = typeof e.code === "string" ? Number(e.code) : e.code;
      const status = typeof e.status === "string" ? Number(e.status) : e.status;
      if (code === 404 || code === 410 || status === 404 || status === 410) {
        logger.info(
          { provider: "calendar:google", teamId, providerEventId, code: e.code ?? e.status },
          "GoogleCalendarProvider.revokeEvent — event already gone; treating as no-op",
        );
        return;
      }
      logger.error(
        {
          provider: "calendar:google",
          teamId,
          providerEventId,
          err: e.message,
        },
        "GoogleCalendarProvider.revokeEvent failed",
      );
      throw err;
    }
  }
}
