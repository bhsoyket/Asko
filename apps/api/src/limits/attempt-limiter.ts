import { HttpException, HttpStatus } from '@nestjs/common';

const MAX_KEYS = 10_000;

/**
 * Counts attempts in memory, which is enough for one API server. With more than one
 * it has to move to a shared place, like the ingestion queue.
 */
export class AttemptLimiter {
  private readonly attempts = new Map<
    string,
    { count: number; ends: number }
  >();

  constructor(
    private readonly max: number,
    private readonly minutes: number,
    private readonly what = 'attempts',
  ) {}

  /** Counts this attempt, and refuses it when there were too many. */
  check(key: string): void {
    const now = Date.now();
    let entry = this.attempts.get(key);
    if (!entry || entry.ends <= now) {
      this.makeRoom(now);
      entry = { count: 0, ends: now + this.minutes * 60_000 };
      this.attempts.set(key, entry);
    }
    entry.count++;
    if (entry.count > this.max) {
      const left = Math.ceil((entry.ends - now) / 60_000);
      throw new HttpException(
        `Too many ${this.what}. Please wait ${left === 1 ? 'a minute' : `${left} minutes`} and try again.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  clear(key: string): void {
    this.attempts.delete(key);
  }

  private makeRoom(now: number): void {
    if (this.attempts.size < MAX_KEYS) return;
    for (const [key, { ends }] of this.attempts) {
      if (ends <= now) this.attempts.delete(key);
    }
    // Still full: drop the oldest, which is the first one in a Map.
    for (const key of this.attempts.keys()) {
      if (this.attempts.size < MAX_KEYS) return;
      this.attempts.delete(key);
    }
  }
}
