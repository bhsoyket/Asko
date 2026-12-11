import { type CellObject, read, utils, type WorkSheet } from 'xlsx';
import { IngestionError } from '../ingestion-error.js';
import { convertCell, findLegacyCells } from './excel-legacy-fonts.js';
import { MAX_ROWS, tooManyRows } from './limits.js';
import type { Table } from './table.js';

const DEFAULT_SHEET_NAME = /^(sheet|শিট|শীট)\s*[\d০-৯]*$/iu;

/** Reads what a person sees in the file, so hidden sheets and columns are left out. */
export async function parseExcel(data: Buffer): Promise<Table[]> {
  try {
    return await readTables(data);
  } catch (cause) {
    if (cause instanceof IngestionError) throw cause;
    throw new IngestionError(
      'The Excel file is damaged and could not be read.',
      { cause },
    );
  }
}

async function readTables(data: Buffer): Promise<Table[]> {
  const book = read(data, {
    type: 'buffer',
    // Keeps rows as sparse arrays, so a sheet formatted down to row 1048576 is cheap.
    dense: true,
    cellStyles: true,
    cellNF: true,
    cellFormula: false,
    // The default is the American month/day/year.
    dateNF: 'yyyy-mm-dd',
    sheetRows: MAX_ROWS + 1,
  });
  const isLegacy = await findLegacyCells(data);

  const tables: Table[] = [];
  for (const [i, name] of book.SheetNames.entries()) {
    const info = book.Workbook?.Sheets?.[i];
    const sheet = book.Sheets[name];
    if (!sheet || info?.Hidden) continue;
    const rows = readRows(sheet, (address) => isLegacy(i, address));
    if (rows.some((row) => row.some(Boolean))) {
      tables.push({
        name: DEFAULT_SHEET_NAME.test(name.trim()) ? undefined : name.trim(),
        rows,
      });
    }
  }
  const total = tables.reduce((sum, { rows }) => sum + rows.length, 0);
  if (total > MAX_ROWS) throw tooManyRows();
  return tables;
}

function readRows(
  sheet: WorkSheet,
  isLegacy: (address: string) => boolean,
): string[][] {
  const cells = sheet['!data'] ?? [];
  const hidden = new Set(
    [...(sheet['!cols'] ?? []).entries()]
      .filter(([, column]) => column?.hidden)
      .map(([index]) => index),
  );
  const grid = Array.from(cells, (row, r) =>
    Array.from(row ?? [], (cell, c) =>
      !cell || hidden.has(c)
        ? ''
        : cellText(cell, isLegacy(utils.encode_cell({ r, c }))),
    ),
  );
  // A category merged over ten products is stored only in the first of those rows.
  for (const { s, e } of sheet['!merges'] ?? []) {
    const value = grid[s.r]?.[s.c];
    if (!value || hidden.has(s.c)) continue;
    for (let r = s.r + 1; r <= Math.min(e.r, grid.length - 1); r++) {
      const row = grid[r]!;
      if (!row.some(Boolean)) continue;
      while (row.length < s.c) row.push('');
      row[s.c] = value;
    }
  }
  return grid.filter((row) => row.some(Boolean));
}

/** The text as Excel shows it, such as "৳1,450" or "20%". */
function cellText(cell: CellObject, legacy: boolean): string {
  let text: string;
  if (cell.t === 'e' || cell.t === 'z') return '';
  if (cell.t === 's') text = convertCell(cell, legacy);
  else text = cell.w ?? String(cell.v ?? '');
  // Excel shortens a phone number or barcode to 8.80171E+12.
  if (typeof cell.v === 'number' && /\dE[+-]?\d/i.test(text)) {
    text = String(Number(cell.v.toPrecision(15)));
  }
  return text.replace(/\s+/g, ' ').trim();
}
