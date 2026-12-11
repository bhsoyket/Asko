import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** The only place that sends email. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(@Inject(ENV) private readonly env: Env) {}

  async send(mail: Mail): Promise<void> {
    if (!this.env.RESEND_API_KEY) {
      this.logger.warn(
        `Not sent, because RESEND_API_KEY is empty:\n\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`,
      );
      return;
    }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        // Resend refuses requests without one.
        'User-Agent': 'api-server/1.0',
      },
      body: JSON.stringify({ from: this.env.MAIL_FROM, ...mail }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new Error(`Resend answered ${res.status}: ${await res.text()}`);
    }
  }
}
