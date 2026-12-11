import type { SourceType } from '@asko/shared';
import { chunkText } from '../chunker.js';
import { IngestionError } from '../ingestion-error.js';
import { parseCsv } from './csv.js';
import { parseDocx } from './docx.js';
import { parseExcel } from './excel.js';
import { convertLegacyBanglaLines } from './legacy-bangla.js';
import { parsePdf, type TranscribePages } from './pdf.js';
import { type Chunk, tableToChunks } from './table.js';
import { decodeText } from './text.js';

export type { Chunk };

export async function parseToChunks(
  type: SourceType,
  data: Buffer,
  transcribePages: TranscribePages,
): Promise<Chunk[]> {
  const chunks = await parse(type, data, transcribePages);
  if (chunks.length === 0) {
    throw new IngestionError('No text was found in the file.');
  }
  return chunks;
}

async function parse(
  type: SourceType,
  data: Buffer,
  transcribePages: TranscribePages,
): Promise<Chunk[]> {
  switch (type) {
    case 'pdf':
      return fromText(await parsePdf(data, transcribePages));
    case 'docx':
      return fromText(await parseDocx(data));
    case 'text':
      return fromText(convertLegacyBanglaLines(decodeText(data)));
    case 'excel':
      return (await parseExcel(data)).flatMap(tableToChunks);
    case 'csv':
      return parseCsv(data).flatMap(tableToChunks);
    default:
      throw new IngestionError(`Files of type ${type} are not supported yet.`);
  }
}

function fromText(text: string): Chunk[] {
  return chunkText(text).map((content) => ({ content, images: [] }));
}
