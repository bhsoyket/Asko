import { extname } from 'node:path';
import { type SourceType, UPLOAD_TYPES } from '@asko/shared';
import { fileTypeFromBuffer } from 'file-type';
import { decodeText } from './parsers/text.js';
import { IngestionError } from './ingestion-error.js';

/** The extension says what the user meant. The content has to agree with it. */
export async function detectSourceType(
  fileName: string,
  data: Buffer,
): Promise<SourceType> {
  const extension = extname(fileName).toLowerCase();
  const type = UPLOAD_TYPES[extension];
  if (!type) {
    throw new IngestionError(
      `This file type is not supported. Use ${Object.keys(UPLOAD_TYPES).join(', ')}.`,
    );
  }
  if (data.length === 0) throw new IngestionError('The file is empty.');

  if (type === 'text' || type === 'csv') decodeText(data);
  else if (!hasType((await fileTypeFromBuffer(data))?.ext, extension)) {
    throw new IngestionError(`The content is not a valid ${extension} file.`);
  }
  return type;
}

const IMAGES = ['jpg', 'png', 'webp'];

/** Images are redrawn anyway, so a PNG that is named .jpg is fine. */
function hasType(actual: string | undefined, extension: string): boolean {
  if (UPLOAD_TYPES[extension] === 'image') {
    return actual !== undefined && IMAGES.includes(actual);
  }
  return actual === extension.slice(1);
}
