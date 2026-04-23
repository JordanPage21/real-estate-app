// Factory for the active CalendarProvider. The service layer calls
// `getCalendarProvider()` — never a concrete class — so implementations can be
// swapped (or skipped entirely in dev/test) without touching callers.
//
// Track B (Phase 3) replaces the NullCalendarProvider branch with a real
// GoogleCalendarProvider backed by `googleapis` + per-team OAuth tokens from
// the Integration table. Until then, the null provider logs a warning and
// returns a synthetic eventId so the service layer can still persist/track.

import { logger } from "@/lib/logger";
import { GoogleCalendarProvider } from "./google";
import type { CalendarEventInput, CalendarProvider, SyncResult } from "./types";

let cached: CalendarProvider | null = null;

export function getCalendarProvider(): CalendarProvider {
  if (cached) return cached;

  const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
  const appUrl = process.env.APP_URL;

  if (clientId && clientSecret && appUrl) {
    cached = new GoogleCalendarProvider({
      clientId,
      clientSecret,
      redirectUri: `${appUrl}/api/integrations/google/callback`,
    });
    return cached;
  }

  logger.warn(
    {
      provider: "calendar:null",
      hasClientId: !!clientId,
      hasClientSecret: !!clientSecret,
      hasAppUrl: !!appUrl,
    },
    "GOOGLE_CALENDAR_* / APP_URL not all set — falling back to NullCalendarProvider",
  );
  cached = new NullCalendarProvider();
  return cached;
}

// Test hook — lets unit tests reset the cached singleton between cases.
export function _resetCalendarProviderForTest(): void {
  cached = null;
}

// No-op provider that records the intent but doesn't actually talk to Google.
// Used before Track B lands and in tests where real calendar side effects are
// undesirable. Emits a synthetic `eventId` so Showing.gcalEventId can still be
// populated and downstream code paths are exercised.
export class NullCalendarProvider implements CalendarProvider {
  async syncEvent(
    teamId: string,
    input: CalendarEventInput,
    providerEventId: string | null,
  ): Promise<SyncResult> {
    logger.warn(
      {
        provider: "calendar:null",
        teamId,
        showingId: input.showingId,
        providerEventId,
      },
      "NullCalendarProvider.syncEvent — no calendar integration configured",
    );
    return { eventId: providerEventId ?? `null-${input.showingId}` };
  }

  async revokeEvent(teamId: string, providerEventId: string): Promise<void> {
    logger.warn(
      { provider: "calendar:null", teamId, providerEventId },
      "NullCalendarProvider.revokeEvent — no calendar integration configured",
    );
  }
}
