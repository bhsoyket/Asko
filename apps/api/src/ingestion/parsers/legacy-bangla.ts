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

/** For text without font information. Works line by line and leaves English alone. */
export function convertLegacyBanglaLines(text: string): string {
  return text
    .split('\n')
    .map((line) =>
      detectEncoding(line).kind === 'bijoy'
        ? bijoyToUnicode(line, { keepEnglish: true })
        : line,
    )
    .join('\n');
}
