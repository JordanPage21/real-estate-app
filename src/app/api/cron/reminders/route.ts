// Vercel Cron target — fires hourly (see vercel.json) and dispatches SMS/email
// reminders for upcoming showings. The scheduled HTTP GET carries
// `Authorization: Bearer <CRON_SECRET>` which we verify before doing any work.
//
// NOTE for the director: `src/proxy.ts` does NOT currently exempt `/api/cron`.
// In production the proxy would redirect unauth'd requests to `/login` (302),
// which Vercel Cron would treat as success without ever hitting this handler.
// Either add `/api/cron` to the public list in proxy.ts OR let the proxy
// matcher skip this path. This route additionally returns 401 on missing auth
// so that once the proxy is fixed we still fail closed.

import { listShowingsDueForReminder, markReminderSent } from "@/server/services/showings";
import { getSmsProvider } from "@/server/providers/sms";
import { getEmailProvider } from "@/server/providers/email";
import { logger } from "@/lib/logger";

type ReminderKey = "24h" | "1h";
const DEFAULT_REMINDER_KEYS: ReminderKey[] = ["24h", "1h"];
const DEFAULT_WINDOW_MINUTES = 60;

function authorize(req: Request): { ok: true } | { ok: false; reason: string } {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get("authorization");

  if (!secret) {
    // No secret configured. Allow in dev to keep local testing simple, but
    // refuse in production — running without a secret in prod is a footgun.
    if (process.env.NODE_ENV !== "production") {
      logger.warn(
        {},
        "CRON_SECRET not set — allowing /api/cron/reminders in non-production",
      );
      return { ok: true };
    }
    return { ok: false, reason: "CRON_SECRET not configured" };
  }

  if (header !== `Bearer ${secret}`) {
    return { ok: false, reason: "bearer mismatch" };
  }
  return { ok: true };
}

function formatStartAt(date: Date): string {
  return date.toLocaleString("en-US", { dateStyle: "full", timeStyle: "short" });
}

async function processReminderKey(
  reminderKey: ReminderKey,
  windowMinutes: number,
): Promise<number> {
  const due = await listShowingsDueForReminder({ reminderKey, windowMinutes });
  const sms = getSmsProvider();
  const email = getEmailProvider();

  for (const showing of due) {
    const leadName = [showing.lead.firstName, showing.lead.lastName]
      .filter(Boolean)
      .join(" ")
      .trim();
    const formattedStart = formatStartAt(showing.startAt);
    const body = `Reminder: showing for ${leadName || "your lead"} at ${showing.property.address} on ${formattedStart}.`;
    const subject = `Showing reminder — ${formattedStart}`;

    // SMS to the lead (if we have a phone). Log + continue on failure so a
    // single bad number can't break the whole batch.
    if (showing.lead.phone) {
      try {
        await sms.sendSms({ to: showing.lead.phone, body });
      } catch (err) {
        logger.warn(
          { err, showingId: showing.id, reminderKey },
          "reminder SMS failed — continuing",
        );
      }
    }

    // One email per showing. Prefer the lead, fall back to the agent — sending
    // to both risks spam during tests.
    const emailTo = showing.lead.email ?? showing.agent.email ?? null;
    if (emailTo) {
      try {
        await email.sendEmail({ to: emailTo, subject, text: body });
      } catch (err) {
        logger.warn(
          { err, showingId: showing.id, reminderKey },
          "reminder email failed — continuing",
        );
      }
    }

    // Mark-on-attempt: record the reminder as sent even when providers failed.
    // Prevents infinite retries on permanently broken contact info — the
    // operator can clear the `reminders` JSON manually to force a resend.
    try {
      await markReminderSent({ showingId: showing.id, reminderKey });
    } catch (err) {
      logger.warn(
        { err, showingId: showing.id, reminderKey },
        "markReminderSent failed — will retry next run",
      );
    }
  }

  return due.length;
}

const ALLOWED_KEYS: ReadonlySet<ReminderKey> = new Set(["24h", "1h"]);

function isReminderKey(value: string): value is ReminderKey {
  return ALLOWED_KEYS.has(value as ReminderKey);
}

export async function GET(req: Request): Promise<Response> {
  try {
    const authResult = authorize(req);
    if (!authResult.ok) {
      logger.warn({ reason: authResult.reason }, "cron reminders unauthorized");
      return new Response("Unauthorized", { status: 401 });
    }

    const url = new URL(req.url);
    const reminderKeyParam = url.searchParams.get("reminderKey");
    const windowMinutesParam = url.searchParams.get("windowMinutes");

    let reminderKeys: ReminderKey[] = DEFAULT_REMINDER_KEYS;
    if (reminderKeyParam) {
      if (!isReminderKey(reminderKeyParam)) {
        return Response.json(
          { ok: false, error: "Invalid reminderKey — must be '24h' or '1h'." },
          { status: 400 },
        );
      }
      reminderKeys = [reminderKeyParam];
    }

    let windowMinutes = DEFAULT_WINDOW_MINUTES;
    if (windowMinutesParam) {
      const parsed = Number(windowMinutesParam);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 24 * 60) {
        return Response.json(
          { ok: false, error: "Invalid windowMinutes — must be a positive integer ≤ 1440." },
          { status: 400 },
        );
      }
      windowMinutes = Math.floor(parsed);
    }

    const processed: Partial<Record<ReminderKey, number>> = {};
    for (const key of reminderKeys) {
      processed[key] = await processReminderKey(key, windowMinutes);
    }

    logger.info({ processed, windowMinutes }, "cron reminders run complete");
    return Response.json({ ok: true, processed });
  } catch (err) {
    logger.error(
      { err: err instanceof Error ? { message: err.message, stack: err.stack } : err },
      "cron reminders unexpected error",
    );
    return Response.json({ ok: false, error: "Internal error" }, { status: 500 });
  }
}
