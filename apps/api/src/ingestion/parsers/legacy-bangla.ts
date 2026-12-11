import {
  bijoyToUnicode,
  detectEncoding,
  isBijoyFont,
} from '@kovapdf/bijoy-unicode';

/**
 * Bijoy fonts such as SutonnyMJ draw Bangla over Latin codes: the file says
 * "Avgvi" and the font shows "আমার". Without the font only the Latin is left.
 */
export function isLegacyBanglaFont(font: string | undefined): boolean {
  // The "OMJ" fonts look the same but are Unicode.
  return font !== undefined && !/omj$/i.test(font) && isBijoyFont(font);
}

/** For text that is known to be Bijoy, because of its font. */
export function convertLegacyBangla(text: string): string {
  return /[ঀ-৿]/.test(text) ? text : bijoyToUnicode(text);
}

/** Signs that Bijoy text is full of and that English never has next to a letter. */
const BIJOY_SIGNS = /[a-z][¨ª«¯†‡ˆ‰›‹~]|[†‡ˆ‰`~][a-z]/i;

/**
 * For text without font information. Works line by line and leaves English alone.
 * A short line proves nothing ("Nike Air" looks like Bijoy), so first the text as a
 * whole has to show signs of it.
 */
export function convertLegacyBanglaLines(text: string): string {
  if (!BIJOY_SIGNS.test(text)) return text;
  return text
    .split('\n')
    .map((line) => (isLegacyBangla(line) ? convertMixed(line) : line))
    .join('\n');
}

/** The same for a table, where each column is either Bijoy or it is not. */
export function convertLegacyBanglaTable(rows: string[][]): string[][] {
  if (!rows.some((row) => row.some((cell) => BIJOY_SIGNS.test(cell)))) {
    return rows;
  }
  const [header = [], ...body] = rows;
  const width = Math.max(...rows.map((row) => row.length));
  const legacy = Array.from({ length: width }, (_, column) => {
    const text = body.map((row) => row[column] ?? '').join('\n');
    return BIJOY_SIGNS.test(text) && isLegacyBangla(text);
  });
  return [
    isLegacyBangla(header.join(' ')) ? header.map(convertMixed) : header,
    ...body.map((row) =>
      row.map((cell, column) => (legacy[column] ? convertMixed(cell) : cell)),
    ),
  ];
}

function isLegacyBangla(text: string): boolean {
  return detectEncoding(text).kind === 'bijoy';
}

function convertMixed(text: string): string {
  return detectEncoding(text).kind === 'english'
    ? text
    : bijoyToUnicode(text, { keepEnglish: true });
}
