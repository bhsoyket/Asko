import { storageKey } from '../storage/keys.js';

/**
 * Our own images are saved as a path, so a new domain needs no change to the data.
 * Links from a spreadsheet are complete already.
 */
export function publicImageUrl(url: string, apiPublicUrl: string): string {
  return url.startsWith('/') ? new URL(url, apiPublicUrl).href : url;
}

export const imagePath = (botId: string, imageId: string) =>
  `/api/images/${botId}/${imageId}`;

/** Only a bot's images/ folder is public. Its documents are stored next to it. */
export const imageStorageKey = (botId: string, imageId: string) =>
  storageKey(botId, 'images', imageId);
