import { setTimeout as sleep } from 'node:timers/promises';
import { ApiError } from '@google/genai';

export interface RetryPolicy {
  attempts: number;
  /** When Google asks for a longer wait than this, the call fails instead. */
  maxDelayMs: number;
}

/** Nobody is waiting, so it can sit out a per-minute limit. */
export const BACKGROUND: RetryPolicy = { attempts: 6, maxDelayMs: 70_000 };
/** A visitor is looking at the chat window. */
export const INTERACTIVE: RetryPolicy = { attempts: 3, maxDelayMs: 3_000 };

/** Google refused because of a quota, and waiting was not an option. */
export class RateLimitError extends Error {}
/** The daily quota is used up, so a retry in a few minutes will not help. */
export class QuotaExhaustedError extends RateLimitError {}

/** Retries rate limits and server errors, waiting as long as Google asks. */
export async function withRetry<T>(
  call: () => Promise<T>,
  policy: RetryPolicy,
  wait: (ms: number) => Promise<unknown> = sleep,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const limited = error.status === 429;
      if (limited && /"quotaId":\s*"[^"]*PerDay/.test(error.message)) {
        throw new QuotaExhaustedError('Gemini daily quota is used up', {
          cause: error,
        });
      }
      if (!limited && error.status < 500) throw error;
      const delay = delayFor(error, attempt);
      if (attempt === policy.attempts || delay > policy.maxDelayMs) {
        if (!limited) throw error;
        throw new RateLimitError('Gemini rate limit reached', { cause: error });
      }
      await wait(delay);
    }
  }
}

function delayFor(error: ApiError, attempt: number): number {
  const asked = /"retryDelay":\s*"([\d.]+)s"/.exec(error.message)?.[1];
  return asked ? Number(asked) * 1000 + 1000 : 500 * 2 ** attempt;
}
