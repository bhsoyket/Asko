import { PasswordException, PDFParse } from 'pdf-parse';
import { IngestionError } from '../ingestion-error.js';

/** Reads the text in page images. Implemented by AiService. */
export type TranscribePages = (pages: Buffer[]) => Promise<string>;

// Small batches keep each answer well below the model's output limit.
const PAGES_PER_BATCH = 4;
const MAX_TRANSCRIBED_PAGES = 100;
const PAGE_WIDTH_PX = 1200;

export async function parsePdf(
  data: Buffer,
  transcribePages: TranscribePages,
): Promise<string> {
  // pdf.js takes over the memory it is given, so it gets its own copy.
  const parser = new PDFParse({ data: new Uint8Array(data) });
  try {
    const { pages } = await readable(parser.getText());
    const text = pages.map((page) => page.text).join('\n\n');
    if (isReliable(text)) return text;

    if (pages.length > MAX_TRANSCRIBED_PAGES) {
      throw new IngestionError(
        `Bangla and scanned PDFs can have up to ${MAX_TRANSCRIBED_PAGES} pages. Split the file and upload the parts.`,
      );
    }
    const parts: string[] = [];
    for (let first = 1; first <= pages.length; first += PAGES_PER_BATCH) {
      const numbers = pages
        .slice(first - 1, first - 1 + PAGES_PER_BATCH)
        .map((page) => page.num);
      const { pages: images } = await readable(
        parser.getScreenshot({
          partial: numbers,
          desiredWidth: PAGE_WIDTH_PX,
          imageBuffer: true,
          imageDataUrl: false,
        }),
      );
      parts.push(await transcribePages(images.map((i) => Buffer.from(i.data))));
    }
    return parts.join('\n\n');
  } finally {
    await parser.destroy();
  }
}

/**
 * PDFs store glyphs, not letters. Extracted Bangla comes out with vowel signs
 * misplaced and conjuncts missing, so it has to be read from the page instead.
 */
export function isReliable(text: string): boolean {
  if (!text.trim()) return false;
  if (/[ঀ-৿]/.test(text)) return false;
  // Fonts such as SutonnyMJ (Bijoy) hide Bangla behind these Latin symbols.
  const bijoySymbols = text.match(/[†‡¨]/g)?.length ?? 0;
  return bijoySymbols / text.length < 0.01;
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
