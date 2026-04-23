// SMS provider: Twilio implementation + Null fallback.
//
// Services/routes call `getSmsProvider().sendSms(...)` — they never import the
// Twilio class directly. When Twilio env vars are missing (local dev without
// credentials, CI) the factory returns a NullSmsProvider that just logs the
// intended message so flows don't break. Mirrors the pattern in
// `src/server/providers/realEstate/index.ts`.

import { Twilio } from "twilio";
import { logger } from "@/lib/logger";

export type SmsMessage = {
  to: string;
  body: string;
};

export interface SmsProvider {
  sendSms(msg: SmsMessage): Promise<{ id: string | null }>;
}

// Normalize to E.164. If the caller already provided a leading `+`, trust it.
// Otherwise strip non-digits and prepend `+1` (US default) — adequate for the
// single-country MVP; multi-country will need caller-supplied country codes.
function normalizeToE164(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("+")) return trimmed;
  const digits = trimmed.replace(/\D/g, "");
  return `+1${digits}`;
}

export class TwilioSmsProvider implements SmsProvider {
  private readonly client: Twilio;
  private readonly fromNumber: string;

  constructor(accountSid: string, authToken: string, fromNumber: string) {
    this.client = new Twilio(accountSid, authToken);
    this.fromNumber = fromNumber;
  }

  async sendSms({ to, body }: SmsMessage): Promise<{ id: string | null }> {
    const normalized = normalizeToE164(to);
    const message = await this.client.messages.create({
      to: normalized,
      from: this.fromNumber,
      body,
    });
    logger.info(
      { sid: message.sid, to: normalized, provider: "twilio" },
      "sms sent",
    );
    return { id: message.sid };
  }
}

export class NullSmsProvider implements SmsProvider {
  async sendSms({ to, body }: SmsMessage): Promise<{ id: string | null }> {
    const normalized = normalizeToE164(to);
    logger.info(
      { to: normalized, bodyPreview: body.slice(0, 120), provider: "null" },
      "sms not sent — NullSmsProvider active (Twilio env vars missing)",
    );
    return { id: null };
  }
}

let cached: SmsProvider | null = null;

export function getSmsProvider(): SmsProvider {
  if (cached) return cached;
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_FROM_NUMBER;
  if (accountSid && authToken && fromNumber) {
    cached = new TwilioSmsProvider(accountSid, authToken, fromNumber);
    return cached;
  }
  logger.warn(
    { provider: "twilio" },
    "TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN/TWILIO_FROM_NUMBER not set — using NullSmsProvider",
  );
  cached = new NullSmsProvider();
  return cached;
}

// Test hook — lets unit tests reset the cached singleton between cases.
export function _resetSmsProviderForTest(): void {
  cached = null;
}
