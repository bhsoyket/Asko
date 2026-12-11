import { parse } from 'node:path';

const CAMERA_WORDS =
  /img|dsc[fn]?|image|photo|picture|screenshot|whatsapp|received|download|untitled|copy|final|pxl|fb/gi;

/** The name an owner gave to a product photo, or nothing for "IMG_2031.jpg". */
export function productName(fileName: string): string | undefined {
  const name = parse(fileName)
    .name.replace(/[_\s]+/g, ' ')
    .trim();
  // Hexadecimal names, as phones and apps make them, are not words either.
  const words = name
    .replace(CAMERA_WORDS, ' ')
    .split(/[^\p{L}\p{M}\d]+/u)
    .filter((word) => /^[\p{L}\p{M}]{3,}$/u.test(word));
  return words.length > 0 ? name : undefined;
}
