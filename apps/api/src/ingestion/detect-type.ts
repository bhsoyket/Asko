import { extname } from 'node:path';
import type { SourceType } from '@asko/shared';
import { fileTypeFromBuffer } from 'file-type';
import { decodeText } from './parsers/text.js';
import { IngestionError } from './ingestion-error.js';

const SUPPORTED: Record<string, SourceType> = {
  '.pdf': 'pdf',
  '.docx': 'docx',
  '.txt': 'text',
};

/** The extension says what the user meant. The content has to agree with it. */
export async function detectSourceType(
  fileName: string,
  data: Buffer,
): Promise<SourceType> {
  const extension = extname(fileName).toLowerCase();
  const type = SUPPORTED[extension];
  if (!type) {
    throw new IngestionError(
      `This file type is not supported. Use ${Object.keys(SUPPORTED).join(', ')}.`,
    );
  }
  if (data.length === 0) throw new IngestionError('The file is empty.');

  if (type === 'text') decodeText(data);
  else if ((await fileTypeFromBuffer(data))?.ext !== type) {
    throw new IngestionError(`The content is not a valid ${extension} file.`);
  }
  return type;
}
