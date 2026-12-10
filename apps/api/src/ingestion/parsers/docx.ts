import mammoth from 'mammoth';
import { IngestionError } from '../ingestion-error.js';

export async function parseDocx(data: Buffer): Promise<string> {
  try {
    return (await mammoth.extractRawText({ buffer: data })).value;
  } catch (cause) {
    throw new IngestionError(
      'The Word file is damaged and could not be read.',
      {
        cause,
      },
    );
  }
}
