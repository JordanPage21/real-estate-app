// Contract for external calendar providers (Google Calendar today; room for
// Outlook/Apple later). Services call this interface via the factory in
// `./index.ts` — they never import a concrete provider directly.

export type CalendarEventInput = {
  // Stable app-side id (Showing.id). Providers may use it as the event iCalUID or
  // correlate via metadata. Not guaranteed to equal the provider event id.
  showingId: string;
  summary: string;
  description: string | null;
  location: string | null;
  startAt: Date;
  endAt: Date;
  attendees: { email: string; displayName?: string | null }[];
  timeZone?: string;
};

export type SyncResult = {
  // Provider's own event id. Stored on Showing.gcalEventId so we can update/delete later.
  eventId: string;
};

export interface CalendarProvider {
  // Create or update the event in the provider. If `providerEventId` is given,
  // the provider should patch the existing event; otherwise create a new one.
  syncEvent(
    teamId: string,
    input: CalendarEventInput,
    providerEventId: string | null,
  ): Promise<SyncResult>;

  // Delete the event. Provider implementations should treat "already deleted"
  // as a no-op rather than throwing.
  revokeEvent(teamId: string, providerEventId: string): Promise<void>;
}

// Source identifier — written to Integration.kind and used in logs.
export const CALENDAR_PROVIDER_GOOGLE = "GOOGLE" as const;
