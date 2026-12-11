import { productName } from '../../images/product-name.js';
import { chunkText, normalizeText } from '../chunker.js';
import { IngestionError } from '../ingestion-error.js';
import type { ParseInput, Vision } from './index.js';
import type { Chunk } from './table.js';

/** The description is what a search finds. The image itself comes along with it. */
export async function describeImage(
  { fileName, fileUrl }: ParseInput,
  data: Buffer,
  vision: Vision,
): Promise<Chunk[]> {
  const description = normalizeText(await vision.describeImage(data));
  if (!description || !fileUrl) {
    throw new IngestionError('The AI could not describe this image.');
  }
  const name = productName(fileName);
  const caption = name ?? description.split('\n')[0] ?? '';
  const images = [{ url: fileUrl, caption: caption.slice(0, 200) }];
  // Owners put the product's name, and sometimes its price, in the file name.
  const content = name ? `Name: ${name}\n${description}` : description;
  // Only a photo of a long text, such as a price list, fills more than one.
  return chunkText(content).map((part) => ({ content: part, images }));
}
