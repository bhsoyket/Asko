import { Injectable } from '@nestjs/common';
import { AttemptLimiter } from './attempt-limiter.js';
import { ipKey } from './ip-key.js';

const WHAT = 'messages in a short time';

/**
 * Keeps one visitor, or a crowd of scripts, from using up what a shop pays for. Mobile
 * operators put many customers behind one address, so the limits leave room for that.
 */
@Injectable()
export class VisitorLimiter {
  private readonly visitors = [
    new AttemptLimiter(10, 1, WHAT),
    new AttemptLimiter(60, 60, WHAT),
    new AttemptLimiter(200, 24 * 60, WHAT),
  ];
  private readonly bots = new AttemptLimiter(60, 1, WHAT);

  /** Only for a bot that exists, or invented ids would push out the real ones. */
  check(ip: string, botId: string): void {
    for (const limiter of this.visitors) limiter.check(`${ipKey(ip)} ${botId}`);
    this.bots.check(botId);
  }
}
