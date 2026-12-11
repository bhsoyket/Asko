import { parse } from 'csv-parse/sync';
import { IngestionError } from '../ingestion-error.js';
import { convertLegacyBanglaTable } from './legacy-bangla.js';
import { MAX_ROWS, tooManyRows } from './limits.js';
import type { Table } from './table.js';
import { decodeText } from './text.js';

export function parseCsv(data: Buffer): Table[] {
  const text = decodeText(data);
  let records: string[][];
  try {
    records = parse(text, {
      delimiter: findDelimiter(text),
      bom: true,
      relax_column_count: true,
      relax_quotes: true,
      skip_empty_lines: true,
      to: MAX_ROWS + 1,
    });
  } catch (cause) {
    throw new IngestionError(
      'The CSV file could not be read. Check it for a missing quote mark.',
      { cause },
    );
  }
  if (records.length > MAX_ROWS) throw tooManyRows();
  const rows = records.map((row) =>
    row.map((cell) => cell.replace(/\s+/g, ' ').trim()),
  );
  return [{ rows: convertLegacyBanglaTable(rows) }];
}

/** Excel writes semicolons in countries where the comma is a decimal sign. */
function findDelimiter(text: string): string {
  const sample = text
    .slice(0, 10_000)
    .replace(/"[^"]*"/g, '')
    .split('\n', 20)
    .join('\n');
  let best = ',';
  for (const candidate of [';', '\t', '|']) {
    if (count(sample, candidate) > count(sample, best)) best = candidate;
  }
  return best;
}

function count(text: string, part: string): number {
  return text.split(part).length - 1;
}
