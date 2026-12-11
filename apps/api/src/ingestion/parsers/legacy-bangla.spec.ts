import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { parseDocx } from './docx.js';
import {
  convertLegacyBangla,
  convertLegacyBanglaLines,
  isLegacyBanglaFont,
} from './legacy-bangla.js';

const nfc = (text: string) => text.normalize('NFC');

// Bijoy spellings as typed with the Bijoy keyboard, not produced by the library.
const pairs: [string, string][] = [
  ['Avgvi †mvbvi evsjv', 'আমার সোনার বাংলা'],
  ['Kg©KZ©v', 'কর্মকর্তা'],
  ['cÖwZ', 'প্রতি'],
  ['evsjv‡`k', 'বাংলাদেশ'],
  ['wek¦we`¨vjq', 'বিশ্ববিদ্যালয়'],
  ['MYcÖRvZš¿x', 'গণপ্রজাতন্ত্রী'],
  ['¯^vaxbZv', 'স্বাধীনতা'],
  ['wkÿv', 'শিক্ষা'],
  ['wk¶v', 'শিক্ষা'],
  ['m¤ú~Y©', 'সম্পূর্ণ'],
  ['g~j¨ 1450 UvKv', 'মূল্য ১৪৫০ টাকা'],
  ['cÖkœ', 'প্রশ্ন'],
  ['Drme', 'উৎসব'],
  ['Puv`', 'চাঁদ'],
  ['¶wZMÖ¯Í', 'ক্ষতিগ্রস্ত'],
  ['cY¨ †diZ †`Iqv hvq', 'পণ্য ফেরত দেওয়া যায়'],
];

it.each(pairs)('converts %s', (bijoy, unicode) => {
  expect(nfc(convertLegacyBangla(bijoy))).toBe(nfc(unicode));
});

it('tells Bijoy fonts from Unicode and Latin ones', () => {
  expect(
    ['SutonnyMJ', 'Sutonny MJ', 'SutonnyMJ-Bold'].every(isLegacyBanglaFont),
  ).toBe(true);
  expect(
    [
      'SutonnyOMJ',
      'Nikosh',
      'Kalpurush',
      'SolaimanLipi',
      'Vrinda',
      'Calibri',
      undefined,
    ].some(isLegacyBanglaFont),
  ).toBe(false);
});

describe('convertLegacyBanglaLines', () => {
  it('converts Bijoy lines between English ones', () => {
    const text =
      'Return policy\nµq Kivi mvZ w`‡bi g‡a¨ cY¨ †diZ †`Iqv hvq|\nDelivery costs 60 BDT.';
    expect(nfc(convertLegacyBanglaLines(text))).toBe(
      nfc(
        'Return policy\nক্রয় করার সাত দিনের মধ্যে পণ্য ফেরত দেওয়া যায়।\nDelivery costs 60 BDT.',
      ),
    );
  });

  it.each([
    'Café – it’s open “every day” • © 2026 Asko™',
    'Product: Cotton Panjabi | Price: 1450 BDT | Stock: Available',
    'SKU: KZ-48XL | iPhone 15 Pro Max | 256GB | WiFi HDMI USB',
    'Crème brûlée, jalapeño, naïve, Zürich, Öl, £20, 5°C ± 2',
    'pcs qty xl xxl kg ml cv vat bkash nagad',
    'Apnar order ti confirm kora hoyeche, dhonnobad.',
    'https://asko.example/shop?id=12&ref=fb',
    'আমাদের দোকান Dhaka শহরে',
    'Nike Air',
    '',
  ])('leaves "%s" alone', (line) => {
    expect(convertLegacyBanglaLines(line)).toBe(line);
  });
});

describe('Word files with Bijoy fonts', () => {
  const run = (text: string, font?: string) =>
    `<w:r>${font ? `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/></w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`;
  const paragraph = (runs: string, style?: string) =>
    `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${runs}</w:p>`;

  /** A real Word file with its body, and optionally its styles, swapped. */
  async function docx(body: string, styles?: string): Promise<Buffer> {
    const ns =
      'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const zip = await JSZip.loadAsync(
      readFileSync(
        resolve(import.meta.dirname, '../../../test/fixtures/policy.docx'),
      ),
    );
    zip.file(
      'word/document.xml',
      `<w:document ${ns}><w:body>${body}</w:body></w:document>`,
    );
    if (styles)
      zip.file('word/styles.xml', `<w:styles ${ns}>${styles}</w:styles>`);
    return zip.generateAsync({ type: 'nodebuffer' });
  }
  const read = async (file: Promise<Buffer>) =>
    nfc((await parseDocx(await file)).trim());

  it('converts only the runs in a Bijoy font', async () => {
    const file = docx(
      paragraph(
        run('Café – it’s open: ', 'Calibri') +
          run('mKvj `kUv', 'SutonnyMJ') +
          run(' (10 AM)', 'Calibri'),
      ),
    );
    expect(await read(file)).toBe(nfc('Café – it’s open: সকাল দশটা (10 AM)'));
  });

  it('joins a word that Word split over several runs', async () => {
    const file = docx(
      paragraph(
        run('Kg', 'SutonnyMJ') +
          run('©KZ©v w', 'SutonnyMJ') +
          run('`b', 'SutonnyMJ'),
      ),
    );
    expect(await read(file)).toBe(nfc('কর্মকর্তা দিন'));
  });

  it('finds the font through styles, as most real files set it', async () => {
    const styles =
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:rPr><w:rFonts w:ascii="SutonnyMJ"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Title"><w:basedOn w:val="Normal"/></w:style>';
    const file = docx(
      paragraph(run('Avgvi')) +
        paragraph(run('evsjv'), 'Title') +
        paragraph(run('Available', 'Arial')),
      styles,
    );
    expect(await read(file)).toBe(nfc('আমার\n\nবাংলা\n\nAvailable'));
  });

  it('keeps Unicode Bangla as it is, whatever the font says', async () => {
    expect(await read(docx(paragraph(run('আমার বাংলা', 'SutonnyMJ'))))).toBe(
      'আমার বাংলা',
    );
  });
});
