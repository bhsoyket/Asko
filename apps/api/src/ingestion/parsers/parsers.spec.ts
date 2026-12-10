import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { IngestionError } from '../ingestion-error.js';
import { parseDocx } from './docx.js';
import { batchNeighbours, isReliable, parsePdf } from './pdf.js';
import { decodeText } from './text.js';

const fixture = (name: string) =>
  readFileSync(resolve(import.meta.dirname, '../../../test/fixtures', name));

describe('parsePdf', () => {
  it('reads a Bangla PDF from its page images, not its broken text layer', async () => {
    const transcribe = vi.fn(async (_pages: Buffer[]) => 'ফেরত নীতি');
    await expect(parsePdf(fixture('policy.pdf'), transcribe)).resolves.toBe(
      'ফেরত নীতি',
    );
    const [pages] = transcribe.mock.calls[0]!;
    expect(pages).toHaveLength(1);
    expect(pages[0]!.subarray(1, 4).toString()).toBe('PNG');
  });

  it('also transcribes a PDF without any text', async () => {
    const transcribe = vi.fn(async () => '');
    await parsePdf(fixture('no-text.pdf'), transcribe);
    expect(transcribe).toHaveBeenCalledOnce();
  });

  it('reports a damaged file, and passes on AI errors unchanged', async () => {
    await expect(
      parsePdf(Buffer.from('%PDF-1.7 nonsense'), async () => ''),
    ).rejects.toThrow(IngestionError);
    await expect(
      parsePdf(fixture('policy.pdf'), async () => {
        throw new Error('quota');
      }),
    ).rejects.toThrow('quota');
  });
});

it('batches only neighbouring pages, four at a time', () => {
  expect(batchNeighbours([1, 2, 3, 4, 5, 8, 10, 11])).toEqual([
    [1, 2, 3, 4],
    [5],
    [8],
    [10, 11],
  ]);
});

it('isReliable accepts English and rejects Bangla and Bijoy text', () => {
  expect(
    isReliable('Delivery costs 60 BDT. © 2026 Asko, all rights reserved.'),
  ).toBe(true);
  expect(isReliable('ফরত নীিত')).toBe(false);
  expect(isReliable('cY¨ mvZ w`‡bi g‡a¨ †diZ †`Iqv hvq')).toBe(false);
  expect(isReliable(' \n ')).toBe(false);
});

it('parseDocx reads Bangla text', async () => {
  const text = (await parseDocx(fixture('policy.docx'))).normalize('NFC');
  expect(text).toContain(
    'পণ্য কেনার সাত দিনের মধ্যে ফেরত দেওয়া যায়।'.normalize('NFC'),
  );
  expect(text).toContain('costs 60 BDT');
});

describe('decodeText', () => {
  it('reads UTF-8 and the UTF-16 that Notepad writes', () => {
    expect(decodeText(Buffer.from('হ্যালো'))).toBe('হ্যালো');
    expect(decodeText(Buffer.from('﻿হ্যালো', 'utf16le'))).toBe('হ্যালো');
  });

  it('rejects binary data', () => {
    expect(() => decodeText(Buffer.from([0x89, 0x50, 0xff, 0x00]))).toThrow(
      IngestionError,
    );
  });
});
