import type { ChunkImage } from '@asko/shared';
import { chunkText, normalizeText } from '../chunker.js';

export interface Chunk {
  content: string;
  images: ChunkImage[];
}

export interface Table {
  /** Set only when the name says something, such as "Outside Dhaka". */
  name?: string | undefined;
  rows: string[][];
}

/** Rows looked at to find the header. Titles and notes can stand above it. */
const HEADER_SEARCH_ROWS = 20;
/** A row stays one chunk up to this length, far longer than a normal product. */
const MAX_ROW_LENGTH = 4000;
const MAX_PREFIX_LENGTH = 200;

/**
 * Turns every row into its own chunk, "Product: Cotton Panjabi | Price: 1450 BDT",
 * so the price of one product never ends up next to the name of another.
 */
export function tableToChunks({ name, rows }: Table): Chunk[] {
  const filled = rows.filter((row) => countFilled(row) > 0);
  const width = Math.max(0, ...filled.map(countFilled));
  const sheet = name ? [`Sheet: ${name}`] : [];

  // A single column is a text, not a table.
  if (width <= 1) return textChunks(sheet, filled);

  const headerIndex = findHeader(filled);
  const header = filled[headerIndex] ?? [];
  const notes = filled.slice(0, Math.max(0, headerIndex));
  return [
    ...textChunks(sheet, notes),
    ...filled
      .slice(headerIndex + 1)
      .flatMap((row) => rowToChunks(sheet, header, row)),
  ];
}

function textChunks(sheet: string[], rows: string[][]): Chunk[] {
  if (rows.length === 0) return [];
  const lines = rows.map((row) => row.filter(Boolean).join(' | '));
  return chunkText([...sheet, ...lines].join('\n')).map((content) => ({
    content,
    images: [],
  }));
}

/** The index of the header row, or -1 when the data starts right away. */
function findHeader(rows: string[][]): number {
  const top = rows.slice(0, HEADER_SEARCH_ROWS);
  const width = Math.max(...top.map(countFilled));
  const index = top.findIndex(
    (row) => countFilled(row) >= Math.max(2, width * 0.75),
  );
  // Using a product as the header would put its name on every other row.
  const isData = rows[index]?.some((cell) => isAmount(cell) || isUrl(cell));
  return isData || index === rows.length - 1 ? -1 : index;
}

function rowToChunks(
  sheet: string[],
  header: string[],
  row: string[],
): Chunk[] {
  const fields: string[] = [];
  const found: { url: string; label: string }[] = [];
  // A lone cell is a section title or a note, and the header does not describe it.
  const alone = countFilled(row) === 1;

  for (const [column, value] of row.entries()) {
    if (!value) continue;
    const label = header[column] ?? '';
    const urls = imageUrls(value, label);
    if (urls) found.push(...urls.map((url) => ({ url, label })));
    else fields.push(label && !alone ? `${label}: ${value}` : value);
  }
  if (fields.length === 0) return [];

  const product = rowName(header, row);
  const images = found.map(({ url, label }) => ({
    url,
    caption:
      found.length > 1 ? [product, label].filter(Boolean).join(', ') : product,
  }));
  return splitLongRow([...sheet, ...fields]).map((content) => ({
    content,
    images,
  }));
}

/** Each part of a long row starts with its first fields, so it says what it is about. */
function splitLongRow(fields: string[]): string[] {
  const content = normalizeText(fields.join(' | '));
  if (content.length <= MAX_ROW_LENGTH) return [content];

  let prefix = '';
  for (const field of fields) {
    const next = prefix ? `${prefix} | ${field}` : field;
    if (next.length > MAX_PREFIX_LENGTH) break;
    prefix = next;
  }
  prefix = normalizeText(prefix);
  const rest = content.slice(prefix.length).replace(/^ \| /, '');
  return chunkText(rest).map((part) => (prefix ? `${prefix} | ${part}` : part));
}

const NAME_HEADER = /name|product|item|title|নাম|পণ্য/iu;

function rowName(header: string[], row: string[]): string {
  const named = row.find(
    (value, i) => value && NAME_HEADER.test(header[i] ?? '') && !isUrl(value),
  );
  const name = named ?? row.find((v) => v && !isAmount(v) && !isUrl(v)) ?? '';
  return name.slice(0, 200);
}

const IMAGE_HEADER = /image|img|photo|picture|thumbnail|ছবি/iu;
const IMAGE_FILE = /\.(jpe?g|png|webp|gif|avif)$/i;

/** The images in a cell, or undefined when it holds something else. */
function imageUrls(value: string, label: string): string[] | undefined {
  // A comma can be part of a URL, so it separates only in front of the next one.
  const parts = value.split(/[\s,;|]+(?=https?:\/\/)/i);
  const urls: string[] = [];
  for (const part of parts) {
    const url = isUrl(part) ? URL.parse(part) : null;
    if (!url) return undefined;
    if (!IMAGE_HEADER.test(label) && !IMAGE_FILE.test(url.pathname)) {
      return undefined;
    }
    // Brackets would end a Markdown image too early.
    urls.push(url.href.replaceAll('(', '%28').replaceAll(')', '%29'));
  }
  return urls;
}

function isUrl(value: string): boolean {
  return /^https?:\/\/\S+$/i.test(value);
}

function isAmount(value: string): boolean {
  return /^[৳$€£₹]?\s*[\d০-৯][\d০-৯.,\s]*(%|\/-|tk\.?|taka|bdt|টাকা|৳)?$/iu.test(
    value,
  );
}

function countFilled(row: string[]): number {
  return row.filter(Boolean).length;
}
