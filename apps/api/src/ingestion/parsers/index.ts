import type { SourceType } from '@asko/shared';
import { chunkText } from '../chunker.js';
import { IngestionError } from '../ingestion-error.js';
import { parseDocx } from './docx.js';
import { convertLegacyBanglaLines } from './legacy-bangla.js';
import { parsePdf, type TranscribePages } from './pdf.js';
import { decodeText } from './text.js';

export async function parseToChunks(
  type: SourceType,
  data: Buffer,
  transcribePages: TranscribePages,
): Promise<string[]> {
  const chunks = chunkText(await extractText(type, data, transcribePages));
  if (chunks.length === 0) {
    throw new IngestionError('No text was found in the file.');
  }
  return chunks;
}

async function extractText(
  type: SourceType,
  data: Buffer,
  transcribePages: TranscribePages,
): Promise<string> {
  switch (type) {
    case 'pdf':
      return parsePdf(data, transcribePages);
    case 'docx':
      return parseDocx(data);
    case 'text':
      return convertLegacyBanglaLines(decodeText(data));
    default:
      throw new IngestionError(`Files of type ${type} are not supported yet.`);
  }
}
