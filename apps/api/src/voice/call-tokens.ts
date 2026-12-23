import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';

/**
 * Lets the browser search a bot's documents while a call lasts, and no longer.
 * The key is new on each start: a call that outlives a restart has to start again.
 */
@Injectable()
export class CallTokens {
  private readonly key = randomBytes(32);

  issue(botId: string, endsAt: Date): string {
    const body = `${botId}.${endsAt.getTime()}`;
    return `${body}.${this.sign(body)}`;
  }

  /** Returns the bot of the call, or throws when the token is false or over. */
  botOf(token: string, now = Date.now()): string {
    const [botId, endsAt, signature, ...rest] = token.split('.');
    if (!botId || !endsAt || !signature || rest.length > 0) throw refused();
    const expected = Buffer.from(this.sign(`${botId}.${endsAt}`));
    const given = Buffer.from(signature);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      throw refused();
    }
    if (now >= Number(endsAt)) throw refused();
    return botId;
  }

  private sign(body: string): string {
    return createHmac('sha256', this.key).update(body).digest('base64url');
  }
}

function refused(): UnauthorizedException {
  return new UnauthorizedException('This call has ended.');
}
