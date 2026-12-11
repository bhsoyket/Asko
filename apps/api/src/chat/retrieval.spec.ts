import { expect, it } from 'vitest';
import { findCodes } from './retrieval.service.js';

it('findCodes finds product codes, but not words, prices or dates', () => {
  expect(findCodes('SB-068 আর a54 এর দাম কত? 8801234567')).toEqual([
    'SB-068',
    'a54',
    '8801234567',
  ]);
  expect(findCodes('Is the Panjabi 1450 or 1,600? By 12-12-2026?')).toEqual([]);
});
