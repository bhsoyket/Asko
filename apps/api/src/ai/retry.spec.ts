import { ApiError } from '@google/genai';
import { describe, expect, it, vi } from 'vitest';
import {
  BACKGROUND,
  INTERACTIVE,
  QuotaExhaustedError,
  RateLimitError,
  withRetry,
} from './retry.js';

const rateLimit = (quotaId: string) =>
  new ApiError({
    status: 429,
    message: JSON.stringify({ quotaId, retryDelay: '36s' }),
  });

describe('withRetry', () => {
  it('waits as long as Google asks, then succeeds', async () => {
    const wait = vi.fn(async () => {});
    const call = vi
      .fn()
      .mockRejectedValueOnce(rateLimit('EmbedContentRequestsPerMinute'))
      .mockResolvedValue('ok');
    await expect(withRetry(call, BACKGROUND, wait)).resolves.toBe('ok');
    expect(wait).toHaveBeenCalledExactlyOnceWith(37_000);
  });

  it('gives up at once when the daily quota is gone', async () => {
    const call = vi.fn().mockRejectedValue(rateLimit('EmbedRequestsPerDay'));
    await expect(withRetry(call, BACKGROUND, async () => {})).rejects.toThrow(
      QuotaExhaustedError,
    );
    expect(call).toHaveBeenCalledOnce();
  });

  it('does not retry a bad request', async () => {
    const call = vi
      .fn()
      .mockRejectedValue(new ApiError({ status: 400, message: 'bad' }));
    await expect(withRetry(call, BACKGROUND, async () => {})).rejects.toThrow(
      'bad',
    );
    expect(call).toHaveBeenCalledOnce();
  });

  it('does not keep a visitor waiting for a long delay', async () => {
    const wait = vi.fn(async () => {});
    const call = vi.fn().mockRejectedValue(rateLimit('RequestsPerMinute'));
    await expect(withRetry(call, INTERACTIVE, wait)).rejects.toThrow(
      RateLimitError,
    );
    expect(wait).not.toHaveBeenCalled();
  });
});
