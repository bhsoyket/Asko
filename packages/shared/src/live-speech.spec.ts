import { expect, it } from 'vitest';
import { spokenText } from './live-speech.js';

// What the two recognisers of Chrome really wrote for one recorded sentence.
it.each([
  ['লাল শাড়িটা দাম কত', 0.82, 'Lal Sarita Dam Koto', 0.89, 'bn'],
  ['এটা কি স্টকে আছে', 0.81, 'it is talkies', 0.74, 'bn'],
  [
    'আচ্ছা আপনাদের শোরুম কোথায়',
    0.83,
    'Achcha Apna Desh showroom Kothi',
    0.77,
    'bn',
  ],
  [
    'স্মার্ট ওয়াচ এর ওয়ারেন্টি কত দিনের',
    0.77,
    'smart watches warranty',
    0.89,
    'bn',
  ],
  ['হ্যালো', 0.83, 'hello', 0.89, 'bn'],
  ['ধন্যবাদ ভাই', 0.8, 'donon', 0, 'bn'],
  ['how much is the rate sorry', 0.81, 'how much is the red saree', 0.89, 'en'],
  ['শোরুম', 0.61, 'where is your showroom', 0.88, 'en'],
  ['ইজ ইট ইনস্টল', 0.69, 'is it in stock', 0.89, 'en'],
  ['থ্যাঙ্ক ইউ', 0.78, 'thank you', 0.89, 'en'],
  ['উলু শার্ট প্রাইস', 0.73, 'Polo shirt price', 0.89, 'en'],
  ['', 0, 'okay', 0.8, 'en'],
  ['দাম কত', 0.8, '', 0, 'bn'],
])('%s (%d) or %s (%d) → %s', (bangla, b, english, e, language) => {
  expect(
    spokenText(
      { text: bangla, confidence: b },
      { text: english, confidence: e },
      'bn-BD',
    ),
  ).toBe(language === 'bn' ? bangla : english);
});
