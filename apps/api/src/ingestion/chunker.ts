const MAX_LENGTH = 1000;
const MIN_LENGTH = 800;
const OVERLAP = 100;

const graphemes = new Intl.Segmenter('bn', { granularity: 'grapheme' });

export function normalizeText(text: string): string {
  return (
    text
      // The same Bangla letter can be stored in more than one way.
      .normalize('NFC')
      // Postgres cannot store NUL in a text column.
      .replaceAll('\0', '')
      .replace(/\r\n?/g, '\n')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

/**
 * Splits text into chunks of 800 to 1000 characters that overlap by up to 100.
 * Cuts at a paragraph, then a sentence, then a word, whichever comes first.
 */
export function chunkText(input: string): string[] {
  const text = normalizeText(input);
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = findEnd(text, start);
    chunks.push(text.slice(start, end).trim());
    if (end === text.length) break;
    start = findNextStart(text, end);
  }
  return chunks.filter(Boolean);
}

function findEnd(text: string, start: number): number {
  const limit = start + MAX_LENGTH;
  if (limit >= text.length) return text.length;

  const from = start + MIN_LENGTH;
  const window = text.slice(from, limit);
  for (const boundary of [/\n\n/g, /[।.!?](?=\s)|\n/g, /\s/g]) {
    const last = [...window.matchAll(boundary)].at(-1);
    if (last) return from + last.index + last[0].length;
  }
  return graphemeStart(text, limit);
}

/** Steps back for the overlap, then forward to the start of a word. */
function findNextStart(text: string, end: number): number {
  const from = end - OVERLAP;
  const space = text.slice(from, end).search(/\s/);
  if (space !== -1) {
    const word = from + space + 1;
    if (word < end) return word;
  }
  return space === -1 ? graphemeStart(text, from) : end;
}

/** Moves back so that a letter is not separated from its vowel sign or joiner. */
function graphemeStart(text: string, index: number): number {
  const before = text.slice(index - 50, index + 50);
  let boundary = 0;
  for (const { index: i } of graphemes.segment(before)) {
    if (i <= 50) boundary = i;
  }
  return index - 50 + boundary;
}
