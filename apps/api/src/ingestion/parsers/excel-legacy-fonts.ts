import type { Element } from '@xmldom/xmldom';
import JSZip from 'jszip';
import type { CellObject } from 'xlsx';
import { convertLegacyBangla, isLegacyBanglaFont } from './legacy-bangla.js';
import { attribute, child, descendants, parseXml } from './xml.js';

type IsLegacyCell = (sheetIndex: number, address: string) => boolean;

/**
 * Finds the cells set in a Bijoy font, which SheetJS does not tell. Guessing from
 * the text is not possible in a short cell: "Nike" could be Bijoy as well.
 */
export async function findLegacyCells(data: Buffer): Promise<IsLegacyCell> {
  const zip = await JSZip.loadAsync(data);
  const readXml = async (path: string) => {
    const xml = await zip.file(path)?.async('string');
    return xml ? parseXml(xml) : undefined;
  };

  const legacyStyles = findLegacyStyles(await readXml('xl/styles.xml'));
  if (legacyStyles.size === 0) return () => false;

  const links = await readXml('xl/_rels/workbook.xml.rels');
  const paths = new Map(
    links &&
      descendants(links, 'Relationship').map((link) => [
        attribute(link, 'Id'),
        sheetPath(attribute(link, 'Target') ?? ''),
      ]),
  );
  const book = await readXml('xl/workbook.xml');
  const cells: Set<string>[] = [];
  for (const sheet of book ? descendants(book, 'sheet') : []) {
    const path = paths.get(attribute(sheet, 'r:id'));
    const xml = path && (await zip.file(path)?.async('string'));
    cells.push(cellsWithStyle(xml || '', legacyStyles));
  }
  return (sheetIndex, address) => cells[sheetIndex]?.has(address) ?? false;
}

/** A cell can mix fonts, and then each part of its text names its own. */
export function convertCell(cell: CellObject, legacy: boolean): string {
  const text = String(cell.v ?? '');
  const parts = cell.r?.includes('<rFont')
    ? descendants(parseXml(`<si>${cell.r}</si>`), 'r')
    : [];
  if (parts.length === 0) return legacy ? convertLegacyBangla(text) : text;

  // A vowel sign can stand in the part before its consonant, so neighbouring
  // parts in a Bijoy font are converted as one text.
  const groups: { text: string; legacy: boolean }[] = [];
  for (const part of parts) {
    const font = attribute(child(child(part, 'rPr'), 'rFont'), 'val');
    const partLegacy = font ? isLegacyBanglaFont(font) : legacy;
    const partText = child(part, 't')?.textContent ?? '';
    const last = groups.at(-1);
    if (last?.legacy === partLegacy) last.text += partText;
    else groups.push({ text: partText, legacy: partLegacy });
  }
  return groups
    .map((g) => (g.legacy ? convertLegacyBangla(g.text) : g.text))
    .join('');
}

/** The style numbers that cells use to point to a Bijoy font. */
function findLegacyStyles(styles: Element | undefined): Set<string> {
  const legacy = new Set<string>();
  if (!styles) return legacy;
  const fonts = descendants(child(styles, 'fonts'), 'font').map((font) =>
    isLegacyBanglaFont(attribute(child(font, 'name'), 'val')),
  );
  const formats = descendants(child(styles, 'cellXfs'), 'xf');
  for (const [index, format] of formats.entries()) {
    if (fonts[Number(attribute(format, 'fontId') ?? 0)]) {
      legacy.add(String(index));
    }
  }
  return legacy;
}

/** Scans the text instead of building a tree, because a sheet can be very large. */
function cellsWithStyle(xml: string, styles: Set<string>): Set<string> {
  const found = new Set<string>();
  for (const [, attributes = ''] of xml.matchAll(/<c\s([^>]*)>/g)) {
    const address = /(?:^|\s)r="([^"]+)"/.exec(attributes)?.[1];
    const style = /(?:^|\s)s="(\d+)"/.exec(attributes)?.[1] ?? '0';
    if (address && styles.has(style)) found.add(address);
  }
  return found;
}

function sheetPath(target: string): string {
  return target.startsWith('/') ? target.slice(1) : `xl/${target}`;
}
