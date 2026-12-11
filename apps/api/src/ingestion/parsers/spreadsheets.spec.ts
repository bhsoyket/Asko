import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { utils, type WorkSheet, write } from 'xlsx';
import { IngestionError } from '../ingestion-error.js';
import { parseCsv } from './csv.js';
import { parseExcel } from './excel.js';
import { MAX_ROWS } from './limits.js';

const nfc = (rows: string[][] | undefined) =>
  rows?.map((row) => row.map((cell) => cell.normalize('NFC')));

function xlsx(sheets: Record<string, WorkSheet>, hidden: string[] = []) {
  const book = utils.book_new();
  for (const [name, sheet] of Object.entries(sheets)) {
    utils.book_append_sheet(book, sheet, name);
  }
  book.Workbook = {
    Sheets: book.SheetNames.map((name) => ({
      Hidden: hidden.includes(name) ? 1 : 0,
    })),
  };
  const data: Buffer = write(book, { type: 'buffer', bookType: 'xlsx' });
  return data;
}

describe('parseExcel', () => {
  it('reads values as Excel shows them', async () => {
    const sheet = utils.aoa_to_sheet([
      ['Phone', 'Date', 'Price', 'Off', 'Sum'],
    ]);
    utils.sheet_add_aoa(
      sheet,
      [
        [
          { t: 'n', v: 8801712345678 },
          { t: 'n', v: 46000, z: 'm/d/yy' },
          { t: 'n', v: 1450, z: '[$৳-845]#,##0' },
          { t: 'n', v: 0.2, z: '0%' },
          { t: 'n', v: 0.1 + 0.2 },
        ],
        [
          { t: 's', v: ' a\nb ' },
          { t: 'e', v: 42 },
        ],
      ],
      { origin: 'A2' },
    );
    expect(await parseExcel(xlsx({ Sheet1: sheet }))).toEqual([
      {
        name: undefined,
        rows: [
          ['Phone', 'Date', 'Price', 'Off', 'Sum'],
          ['8801712345678', '2025-12-09', '৳1,450', '20%', '0.3'],
          ['a b', ''],
        ],
      },
    ]);
  });

  it('reads every sheet, but nothing that is hidden', async () => {
    const prices = utils.aoa_to_sheet([
      ['Product', 'Cost price', 'Price'],
      ['Saree', 900, 2200],
    ]);
    prices['!cols'] = [{}, { hidden: true }, {}];
    const tables = await parseExcel(
      xlsx(
        {
          Sarees: prices,
          ডেলিভারি: utils.aoa_to_sheet([['Dhaka', 70]]),
          Suppliers: utils.aoa_to_sheet([['secret', 1]]),
        },
        ['Suppliers'],
      ),
    );
    expect(tables).toEqual([
      {
        name: 'Sarees',
        rows: [
          ['Product', '', 'Price'],
          ['Saree', '', '2200'],
        ],
      },
      { name: 'ডেলিভারি', rows: [['Dhaka', '70']] },
    ]);
  });

  it('repeats a merged category on each of its rows', async () => {
    const sheet = utils.aoa_to_sheet([
      ['Category', 'Product'],
      ['Saree', 'Jamdani'],
      [null, 'Tangail'],
      ['Panjabi', 'Cotton'],
    ]);
    sheet['!merges'] = [utils.decode_range('A2:A3')];
    const [table] = await parseExcel(xlsx({ Sheet1: sheet }));
    expect(table!.rows).toEqual([
      ['Category', 'Product'],
      ['Saree', 'Jamdani'],
      ['Saree', 'Tangail'],
      ['Panjabi', 'Cotton'],
    ]);
  });

  it('converts only the text in a Bijoy font', async () => {
    const sheet = utils.aoa_to_sheet([
      ['bvg', 'Brand', 'Note'],
      ['mywZ cvÄvwe', 'Nike Air', 'MIXED'],
    ]);
    const zip = await JSZip.loadAsync(xlsx({ Sheet1: sheet }));
    const edit = async (path: string, change: (xml: string) => string) =>
      zip.file(path, change(await zip.file(path)!.async('string')));
    await edit('xl/styles.xml', (xml) =>
      xml
        .replace(
          /<fonts[\s\S]*<\/fonts>/,
          '<fonts count="2"><font><name val="Calibri"/></font><font><name val="SutonnyMJ"/></font></fonts>',
        )
        .replace(
          /<cellXfs[\s\S]*<\/cellXfs>/,
          '<cellXfs count="2"><xf numFmtId="0" fontId="0"/><xf numFmtId="0" fontId="1" applyFont="1"/></cellXfs>',
        ),
    );
    const run = (text: string, font: string) =>
      `<r><rPr><rFont val="${font}"/></rPr><t xml:space="preserve">${text}</t></r>`;
    // Excel keeps text with several fonts in a shared list, not in the cell.
    zip.file(
      'xl/sharedStrings.xml',
      `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="1" uniqueCount="1"><si>${run('Size XL, ', 'Calibri')}${run('w', 'SutonnyMJ')}${run('`b', 'SutonnyMJ')}</si></sst>`,
    );
    await edit('[Content_Types].xml', (xml) =>
      xml.replace(
        '</Types>',
        '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>',
      ),
    );
    await edit('xl/worksheets/sheet1.xml', (xml) =>
      xml
        .replace(/<c r="(A1|A2)"( s="\d+")?/g, '<c r="$1" s="1"')
        .replace(
          /<c r="C2"[\s\S]*?<\/c>/,
          '<c r="C2" s="0" t="s"><v>0</v></c>',
        ),
    );
    const [table] = await parseExcel(
      await zip.generateAsync({ type: 'nodebuffer' }),
    );
    expect(nfc(table!.rows)).toEqual(
      nfc([
        ['নাম', 'Brand', 'Note'],
        ['সুতি পাঞ্জাবি', 'Nike Air', 'Size XL, দিন'],
      ]),
    );
  });

  it('reports damaged files and files with too many rows', async () => {
    await expect(parseExcel(Buffer.from('PK nonsense'))).rejects.toThrow(
      IngestionError,
    );
    const rows = Array.from({ length: MAX_ROWS + 1 }, (_, i) => [`p${i}`, i]);
    await expect(
      parseExcel(xlsx({ Sheet1: utils.aoa_to_sheet(rows) })),
    ).rejects.toThrow(/more than 5000 rows/);
  });
});

describe('parseCsv', () => {
  const csv = (text: string) => nfc(parseCsv(Buffer.from(text))[0]!.rows);

  it('reads quotes, line breaks, a byte order mark and leading zeros', () => {
    expect(
      csv('﻿পণ্য,দাম,ফোন\r\n"শাড়ি, ""নীল""","1,450",01712\r\n"a\nb",2\r\n'),
    ).toEqual(
      nfc([
        ['পণ্য', 'দাম', 'ফোন'],
        ['শাড়ি, "নীল"', '1,450', '01712'],
        ['a b', '2'],
      ]),
    );
  });

  it.each([';', '\t', '|'])('finds out that "%s" separates the cells', (d) => {
    expect(csv(`Product${d}Price\nSaree${d}"1,450"`)).toEqual([
      ['Product', 'Price'],
      ['Saree', '1,450'],
    ]);
  });

  it('converts Bijoy columns and leaves the others alone', () => {
    expect(
      csv(
        'cY¨,Brand,`vg\nmywZ cvÄvwe,Nike Air,1450 UvKv\ng~j¨vb kvwo,Puma,900',
      ),
    ).toMatchObject(
      nfc([
        ['পণ্য', 'Brand', 'দাম'],
        ['সুতি পাঞ্জাবি', 'Nike Air'],
        ['মূল্যান শাড়ি', 'Puma'],
      ])!.map((row) => expect.arrayContaining(row)),
    );
    expect(csv('Brand,Size\nNike Air,XL')).toEqual([
      ['Brand', 'Size'],
      ['Nike Air', 'XL'],
    ]);
  });

  it('reports unreadable files', () => {
    expect(() => parseCsv(Buffer.from([0x50, 0xff, 0x00]))).toThrow(
      IngestionError,
    );
  });
});
