import type { User } from '@asko/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { resetMail, verifyMail } from '../mail/account-mails.js';
import { MailService } from '../mail/mail.service.js';
import { AuthService } from './auth.service.js';

@Injectable()
export class AccountEmails {
  private readonly logger = new Logger(AccountEmails.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly auth: AuthService,
    private readonly mail: MailService,
  ) {}

  async sendVerification(user: User): Promise<void> {
    const token = await this.auth.createEmailToken(user.id, 'verify');
    const link = this.link('/verify-email', token);
    await this.mail.send({ to: user.email, ...verifyMail(link) });
  }

  /** Does nothing when there is no such account. */
  async sendReset(email: string): Promise<void> {
    const user = await this.auth.findByEmail(email);
    if (!user) return;
    const token = await this.auth.createEmailToken(user.id, 'reset');
    const link = this.link('/reset-password', token);
    await this.mail.send({ to: user.email, ...resetMail(link) });
  }

  /** For when the answer must not wait for the email, or tell how it went. */
  inBackground(work: Promise<void>): void {
    work.catch((error: unknown) =>
      this.logger.error('An email could not be sent', error),
    );
  }

  /** Behind the #, a token does not reach server logs or other websites. */
  private link(path: string, token: string): string {
    return new URL(`${path}#${token}`, this.env.WEB_ORIGIN).href;
  }
}
