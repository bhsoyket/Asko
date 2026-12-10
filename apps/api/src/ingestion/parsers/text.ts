import { IngestionError } from '../ingestion-error.js';

/** UTF-8, or UTF-16 with a byte order mark as Windows Notepad can save it. */
export function decodeText(data: Buffer): string {
  const encoding =
    data[0] === 0xff && data[1] === 0xfe
      ? 'utf-16le'
      : data[0] === 0xfe && data[1] === 0xff
        ? 'utf-16be'
        : 'utf-8';
  try {
    const text = new TextDecoder(encoding, { fatal: true }).decode(data);
    if (!text.includes('\0')) return text;
  } catch {
    // Reported below, together with binary files that happen to decode.
  }
  throw new IngestionError(
    'The text could not be read. Save the file as UTF-8 and try again.',
  );
}
