import { describe, expect, it } from 'vitest';
import { banglaWords, withSpokenPrices } from './spoken-numbers.js';

describe('spoken prices', () => {
  it('writes numbers the way Bangladesh says them', () => {
    expect(banglaWords(2750)).toBe('দুই হাজার সাতশো পঞ্চাশ');
    expect(banglaWords(27050)).toBe('সাতাশ হাজার পঞ্চাশ');
    expect(banglaWords(1500)).toBe('এক হাজার পাঁচশো');
    expect(banglaWords(100)).toBe('একশো');
    expect(banglaWords(18000)).toBe('আঠারো হাজার');
    expect(banglaWords(250000)).toBe('দুই লাখ পঞ্চাশ হাজার');
    expect(banglaWords(12500000)).toBe('এক কোটি পঁচিশ লাখ');
  });

  it('adds the words after prices only', () => {
    expect(withSpokenPrices('দাম ২৭৫০ টাকা, সাইজ ৩৯-৪৪')).toBe(
      'দাম ২৭৫০ টাকা (দুই হাজার সাতশো পঞ্চাশ), সাইজ ৩৯-৪৪',
    );
    expect(withSpokenPrices('Price: 1,200 Tk. Room 201. ৳5500')).toBe(
      'Price: 1,200 Tk (এক হাজার দুইশো). Room 201. ৳5500 (পাঁচ হাজার পাঁচশো)',
    );
  });
});
