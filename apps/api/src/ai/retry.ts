import { setTimeout as sleep } from 'node:timers/promises';
import { ApiError } from '@google/genai';

const MAX_ATTEMPTS = 6;
const MAX_DELAY_MS = 70_000;

/** Thrown when waiting will not help, for example when the daily quota is used up. */
export class QuotaExhaustedError extends Error {}

/** Retries rate limits and server errors, waiting as long as Google asks. */
export async function withRetry<T>(
  call: () => Promise<T>,
  wait: (ms: number) => Promise<unknown> = sleep,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (
        error.status === 429 &&
        /"quotaId":\s*"[^"]*PerDay/.test(error.message)
      ) {
        throw new QuotaExhaustedError('Gemini daily quota is used up', {
          cause: error,
        });
      }
      const retryable = error.status === 429 || error.status >= 500;
      if (!retryable || attempt === MAX_ATTEMPTS) throw error;
      await wait(delayFor(error, attempt));
    }
  }
}

function delayFor(error: ApiError, attempt: number): number {
  const asked = /"retryDelay":\s*"([\d.]+)s"/.exec(error.message)?.[1];
  const ms = asked ? Number(asked) * 1000 + 1000 : 1000 * 2 ** (attempt - 1);
  return Math.min(ms, MAX_DELAY_MS);
}
