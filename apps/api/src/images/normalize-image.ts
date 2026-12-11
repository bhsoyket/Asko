import sharp from 'sharp';
import { IngestionError } from '../ingestion/ingestion-error.js';

/** Every stored image has this type, so it can be served without looking inside. */
export const IMAGE_MIME_TYPE = 'image/webp';

/** A 100 megapixel phone photo fits. A small file that unpacks to more does not. */
const MAX_PIXELS = 110_000_000;

/**
 * Draws the image again at a sensible size. That also drops everything around the
 * picture, such as the place where a phone photo was taken.
 */
export async function normalizeImage(
  data: Buffer,
  maxSize: number,
): Promise<Buffer> {
  try {
    return await sharp(data, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
      // Phones store the photo lying down and note how to turn it.
      .autoOrient()
      .resize({
        width: maxSize,
        height: maxSize,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
  } catch (cause) {
    throw new IngestionError('The image is damaged or too large.', { cause });
  }
}
