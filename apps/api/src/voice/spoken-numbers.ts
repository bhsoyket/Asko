/**
 * Prices written out in Bangla words, next to the digits. On calls the model read
 * "2750" as "সাতাশ হাজার পঞ্চাশ"; with the words in front of it, it reads them.
 */

const BELOW_100 = [
  'শূন্য',
  'এক',
  'দুই',
  'তিন',
  'চার',
  'পাঁচ',
  'ছয়',
  'সাত',
  'আট',
  'নয়',
  'দশ',
  'এগারো',
  'বারো',
  'তেরো',
  'চৌদ্দ',
  'পনেরো',
  'ষোলো',
  'সতেরো',
  'আঠারো',
  'উনিশ',
  'বিশ',
  'একুশ',
  'বাইশ',
  'তেইশ',
  'চব্বিশ',
  'পঁচিশ',
  'ছাব্বিশ',
  'সাতাশ',
  'আটাশ',
  'উনত্রিশ',
  'ত্রিশ',
  'একত্রিশ',
  'বত্রিশ',
  'তেত্রিশ',
  'চৌত্রিশ',
  'পঁয়ত্রিশ',
  'ছত্রিশ',
  'সাঁইত্রিশ',
  'আটত্রিশ',
  'উনচল্লিশ',
  'চল্লিশ',
  'একচল্লিশ',
  'বিয়াল্লিশ',
  'তেতাল্লিশ',
  'চুয়াল্লিশ',
  'পঁয়তাল্লিশ',
  'ছেচল্লিশ',
  'সাতচল্লিশ',
  'আটচল্লিশ',
  'উনপঞ্চাশ',
  'পঞ্চাশ',
  'একান্ন',
  'বাহান্ন',
  'তিপ্পান্ন',
  'চুয়ান্ন',
  'পঞ্চান্ন',
  'ছাপ্পান্ন',
  'সাতান্ন',
  'আটান্ন',
  'উনষাট',
  'ষাট',
  'একষট্টি',
  'বাষট্টি',
  'তেষট্টি',
  'চৌষট্টি',
  'পঁয়ষট্টি',
  'ছেষট্টি',
  'সাতষট্টি',
  'আটষট্টি',
  'উনসত্তর',
  'সত্তর',
  'একাত্তর',
  'বাহাত্তর',
  'তিয়াত্তর',
  'চুয়াত্তর',
  'পঁচাত্তর',
  'ছিয়াত্তর',
  'সাতাত্তর',
  'আটাত্তর',
  'উনআশি',
  'আশি',
  'একাশি',
  'বিরাশি',
  'তিরাশি',
  'চুরাশি',
  'পঁচাশি',
  'ছিয়াশি',
  'সাতাশি',
  'আটাশি',
  'উননব্বই',
  'নব্বই',
  'একানব্বই',
  'বিরানব্বই',
  'তিরানব্বই',
  'চুরানব্বই',
  'পঁচানব্বই',
  'ছিয়ানব্বই',
  'সাতানব্বই',
  'আটানব্বই',
  'নিরানব্বই',
];

const UNITS: [number, string][] = [
  [10_000_000, 'কোটি'],
  [100_000, 'লাখ'],
  [1_000, 'হাজার'],
];

/** 2750 → "দুই হাজার সাতশো পঞ্চাশ". Whole numbers below a hundred crore. */
export function banglaWords(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value >= 1_000_000_000) {
    return String(value);
  }
  if (value === 0) return BELOW_100[0]!;
  const words: string[] = [];
  let rest = value;
  for (const [size, name] of UNITS) {
    const count = Math.floor(rest / size);
    if (count > 0) words.push(`${banglaWords(count)} ${name}`);
    rest %= size;
  }
  const hundreds = Math.floor(rest / 100);
  if (hundreds > 0) words.push(`${BELOW_100[hundreds]}শো`);
  rest %= 100;
  if (rest > 0) words.push(BELOW_100[rest]!);
  return words.join(' ');
}

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';
const toLatin = (text: string) =>
  text.replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)));

// A number of 3 or more digits, with commas allowed, after ৳/Tk/BDT or before টাকা/Tk/BDT.
const PRICE =
  /(?:(৳|Tk\.?|BDT)\s*)?(\d[\d,]{2,}|[০-৯][০-৯,]{2,})(\s*(?:টাকা|tk\b|taka\b|BDT\b|\/-))?/giu;

/** Adds the words after every price in the text, so it is said correctly. */
export function withSpokenPrices(text: string): string {
  return text.replace(
    PRICE,
    (all: string, before?: string, digits = '', after?: string) => {
      if (!before && !after) return all;
      const value = Number(toLatin(digits).replaceAll(',', ''));
      if (!Number.isFinite(value)) return all;
      return `${all} (${banglaWords(value)})`;
    },
  );
}
