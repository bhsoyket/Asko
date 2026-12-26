import { describe, expect, it } from 'vitest';
import { leadCode, parseLeadCode } from './inbox.js';

describe('lead codes', () => {
  it('tells the kind by its prefix', () => {
    expect(leadCode('order', 1001)).toBe('OR-1001');
    expect(leadCode('booking', 1001)).toBe('BK-1001');
    expect(leadCode('contact', 1002)).toBe('CB-1002');
  });

  it('reads codes the way customers write them', () => {
    expect(parseLeadCode('BK-1001')).toEqual({ kind: 'booking', number: 1001 });
    expect(parseLeadCode(' or 1002 ')).toEqual({ kind: 'order', number: 1002 });
    expect(parseLeadCode('cb1003')).toEqual({ kind: 'contact', number: 1003 });
  });

  it('leaves other numbers to the owner system', () => {
    expect(parseLeadCode('R-24103')).toBeUndefined();
    expect(parseLeadCode('XX-1001')).toBeUndefined();
    expect(parseLeadCode('1001')).toBeUndefined();
    expect(parseLeadCode('A-1001')).toBeUndefined();
  });
});
