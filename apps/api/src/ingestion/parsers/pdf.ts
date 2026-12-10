import { detectEncoding } from '@kovapdf/bijoy-unicode';
import { PasswordException, PDFParse } from 'pdf-parse';
import { IngestionError } from '../ingestion-error.js';

/** Reads the text in page images. Implemented by AiService. */
export type TranscribePages = (pages: Buffer[]) => Promise<string>;

// Small batches keep each answer well below the model's output limit.
const PAGES_PER_BATCH = 4;
const MAX_TRANSCRIBED_PAGES = 100;
const PAGE_WIDTH_PX = 1200;

/** Pages with a trustworthy text layer are read directly, the others from their image. */
export async function parsePdf(
  data: Buffer,
  transcribePages: TranscribePages,
): Promise<string> {
  // pdf.js takes over the memory it is given, so it gets its own copy.
  const parser = new PDFParse({ data: new Uint8Array(data) });
  try {
    const { pages } = await readable(parser.getText());
    const unreliable = pages.filter((page) => !isReliable(page.text));
    if (unreliable.length > MAX_TRANSCRIBED_PAGES) {
      throw new IngestionError(
        `A PDF can have up to ${MAX_TRANSCRIBED_PAGES} Bangla or scanned pages. Split the file and upload the parts.`,
      );
    }

    const textByPage = new Map(pages.map((page) => [page.num, page.text]));
    for (const numbers of batchNeighbours(unreliable.map((p) => p.num))) {
      const { pages: images } = await readable(
        parser.getScreenshot({
          partial: numbers,
          desiredWidth: PAGE_WIDTH_PX,
          imageBuffer: true,
          imageDataUrl: false,
        }),
      );
      const text = await transcribePages(
        images.map((i) => Buffer.from(i.data)),
      );
      // The batch comes back as one text, which takes the place of its first page.
      for (const number of numbers) textByPage.set(number, '');
      textByPage.set(numbers[0]!, text);
    }
    return [...textByPage.values()].filter(Boolean).join('\n\n');
  } finally {
    await parser.destroy();
  }
}

/** Only pages next to each other share a batch, so the reading order is kept. */
export function batchNeighbours(numbers: number[]): number[][] {
  const batches: number[][] = [];
  for (const number of numbers) {
    const batch = batches.at(-1);
    if (
      batch &&
      batch.length < PAGES_PER_BATCH &&
      batch.at(-1) === number - 1
    ) {
      batch.push(number);
    } else batches.push([number]);
  }
  return batches;
}

/**
 * PDFs store glyphs, not letters. Extracted Bangla comes out with vowel signs
 * misplaced and conjuncts missing, so it has to be read from the page instead.
 */
export function isReliable(text: string): boolean {
  if (!text.trim()) return false;
  if (/[ঀ-৿]/.test(text)) return false;
  if (detectEncoding(text).kind === 'bijoy') return false;
  // Other legacy Bangla fonts also hide behind accented letters and symbols.
  // A French page can end up here too, which only costs a transcription.
  const symbols = text.match(/[¡-ÿ†‡ˆ‰Š‹Œšœž˜ƒ]/g)?.length ?? 0;
  return symbols / text.length < 0.03;
}

async function readable<T>(reading: Promise<T>): Promise<T> {
  try {
    return await reading;
  } catch (cause) {
    throw new IngestionError(
      cause instanceof PasswordException
        ? 'The PDF is password protected.'
        : 'The PDF is damaged and could not be read.',
      { cause },
    );
  }
}
