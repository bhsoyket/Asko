import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AttemptLimiter } from './attempt-limiter.js';
import { ipKey } from './ip-key.js';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('says how long to wait, and allows more after that', () => {
  const limiter = new AttemptLimiter(1, 60);
  limiter.check('a');
  vi.advanceTimersByTime(20 * 60_000);
  expect(() => limiter.check('a')).toThrow('Please wait 40 minutes');
  limiter.check('b');
  vi.advanceTimersByTime(40 * 60_000);
  limiter.check('a');
});

it('counts all addresses of one IPv6 connection as one', () => {
  expect(ipKey('2001:db8:1:2::1')).toBe(ipKey('2001:db8:1:2:ffff::9'));
  expect(ipKey('2001:db8:1:2::1')).not.toBe(ipKey('2001:db8:1:3::1'));
  expect(ipKey('::ffff:203.0.113.5')).toBe('203.0.113.5');
  expect(ipKey('203.0.113.5')).toBe('203.0.113.5');
});
