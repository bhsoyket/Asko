import type { Mail, MailService } from '../src/mail/mail.service.js';

/** Keeps emails instead of sending them. */
export class FakeMail implements Pick<MailService, 'send'> {
  sent: Mail[] = [];
  failure: Error | undefined;

  async send(mail: Mail): Promise<void> {
    if (this.failure) throw this.failure;
    this.sent.push(mail);
  }
}
