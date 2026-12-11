import { expect, it } from 'vitest';
import { answerLanguage } from './answer-language.js';

it.each([
  ['Classic White Sneaker এর দাম কত?', 'Bangla'],
  ['polo shirt er dam koto?', 'Bangla'],
  ['Smart watch er warranty koto diner?', 'Bangla'],
  ['2 ta polo shirt ar dhakar vitore delivery mile koto?', 'Bangla'],
  ['blue tar ki m size ace?', 'Bangla'],
  ['Can I return a shirt after washing it?', 'English'],
  ['Which bags do you have under 2500 taka?', 'English'],
  ['delivery charge?', undefined],
  ['hello', undefined],
  ['', undefined],
])('%s → %s', (message, language) => {
  expect(answerLanguage(message)).toBe(language);
});
