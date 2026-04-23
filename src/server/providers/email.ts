// Email provider: Resend implementation + Null fallback.
//
// Services/routes call `getEmailProvider().sendEmail(...)` — they never import
// the Resend class directly. When `RESEND_API_KEY` / `EMAIL_FROM` are missing
// the factory returns a NullEmailProvider that logs the intended message.
// Mirrors the pattern in `src/server/providers/realEstate/index.ts`.

import { Resend } from "resend";
import { logger } from "@/lib/logger";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export interface EmailProvider {
  sendEmail(msg: EmailMessage): Promise<{ id: string | null }>;
}

export class ResendEmailProvider implements EmailProvider {
  private readonly resend: Resend;
  private readonly from: string;

  constructor(apiKey: string, from: string) {
    this.resend = new Resend(apiKey);
    this.from = from;
  }

  async sendEmail({ to, subject, text, html }: EmailMessage): Promise<{ id: string | null }> {
    const response = await this.resend.emails.send({
      from: this.from,
      to,
      subject,
      text,
      // Resend types require html when present; only pass when caller provided one.
      ...(html ? { html } : {}),
    });

    if (response.error) {
      logger.warn(
        { to, subject, error: response.error, provider: "resend" },
        "resend returned error",
      );
      return { id: null };
    }

    const id = response.data?.id ?? null;
    logger.info({ id, to, subject, provider: "resend" }, "email sent");
    return { id };
  }
}

export class NullEmailProvider implements EmailProvider {
  async sendEmail({ to, subject, text }: EmailMessage): Promise<{ id: string | null }> {
    logger.info(
      { to, subject, textPreview: text.slice(0, 120), provider: "null" },
      "email not sent — NullEmailProvider active (Resend env vars missing)",
    );
    return { id: null };
  }
}

let cached: EmailProvider | null = null;

export function getEmailProvider(): EmailProvider {
  if (cached) return cached;
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (apiKey && from) {
    cached = new ResendEmailProvider(apiKey, from);
    return cached;
  }
  logger.warn(
    { provider: "resend" },
    "RESEND_API_KEY/EMAIL_FROM not set — using NullEmailProvider",
  );
  cached = new NullEmailProvider();
  return cached;
}

// Test hook — lets unit tests reset the cached singleton between cases.
export function _resetEmailProviderForTest(): void {
  cached = null;
}
