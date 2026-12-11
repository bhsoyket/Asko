import { expect, it } from 'vitest';
import { currentMonth, dayAndMonth, firstDayAfter } from './month.js';

it('starts a month at midnight in Dhaka', () => {
  expect(currentMonth(new Date('2026-12-31T17:59:59Z'))).toBe('2026-12');
  expect(currentMonth(new Date('2026-12-31T18:00:00Z'))).toBe('2027-01');
});

it('knows the next month, also after December', () => {
  expect(firstDayAfter('2026-12')).toBe('2027-01-01');
  expect(firstDayAfter('2026-01')).toBe('2026-02-01');
  expect(dayAndMonth('2027-01-01')).toBe('1 January');
});
