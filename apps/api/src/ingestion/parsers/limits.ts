import { IngestionError } from '../ingestion-error.js';

/** Every row is embedded on its own, which takes 10 minutes for 1000 on the free tier. */
export const MAX_ROWS = 5000;

export function tooManyRows(): IngestionError {
  return new IngestionError(
    `The file has more than ${MAX_ROWS} rows. Split it into smaller files.`,
  );
}
