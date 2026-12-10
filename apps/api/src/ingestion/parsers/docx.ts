import mammoth from 'mammoth';
import { IngestionError } from '../ingestion-error.js';
import { convertLegacyFonts } from './docx-legacy-fonts.js';

export async function parseDocx(data: Buffer): Promise<string> {
  try {
    const buffer = await convertLegacyFonts(data);
    return (await mammoth.extractRawText({ buffer })).value;
  } catch (cause) {
    throw new IngestionError(
      'The Word file is damaged and could not be read.',
      {
        cause,
      },
    );
  }
}
