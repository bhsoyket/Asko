import type { SourceType } from '@asko/shared';
import { chunkText } from '../chunker.js';
import { IngestionError } from '../ingestion-error.js';
import { parseCsv } from './csv.js';
import { parseDocx } from './docx.js';
import { parseExcel } from './excel.js';
import { describeImage } from './image.js';
import { convertLegacyBanglaLines } from './legacy-bangla.js';
import { parsePdf } from './pdf.js';
import { type Chunk, tableToChunks } from './table.js';
import { decodeText } from './text.js';

export type { Chunk };

/** The work that only Gemini can do. Implemented by AiService. */
export interface Vision {
  transcribePages(pages: Buffer[]): Promise<string>;
  describeImage(image: Buffer): Promise<string>;
}

export interface ParseInput {
  sourceType: SourceType;
  fileName: string;
  fileUrl: string | null;
}

export async function parseToChunks(
  input: ParseInput,
  data: Buffer,
  vision: Vision,
): Promise<Chunk[]> {
  const chunks = await parse(input, data, vision);
  if (chunks.length === 0) {
    throw new IngestionError('No text was found in the file.');
  }
  return chunks;
}

async function parse(
  input: ParseInput,
  data: Buffer,
  vision: Vision,
): Promise<Chunk[]> {
  switch (input.sourceType) {
    case 'pdf':
      return fromText(
        await parsePdf(data, (pages) => vision.transcribePages(pages)),
      );
    case 'docx':
      return fromText(await parseDocx(data));
    case 'text':
      return fromText(convertLegacyBanglaLines(decodeText(data)));
    case 'excel':
      return (await parseExcel(data)).flatMap(tableToChunks);
    case 'csv':
      return parseCsv(data).flatMap(tableToChunks);
    case 'image':
      return describeImage(input, data, vision);
    default:
      throw new IngestionError(
        `Files of type ${input.sourceType} are not supported yet.`,
      );
  }
}

function fromText(text: string): Chunk[] {
  return chunkText(text).map((content) => ({ content, images: [] }));
}
