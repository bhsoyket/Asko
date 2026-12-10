import { describe, expect, it } from 'vitest';
import { chunkText } from './chunker.js';

const sentence = 'আমাদের পণ্য সাত দিনের মধ্যে ফেরত দেওয়া যায়।';

describe('chunkText', () => {
  it('keeps short text as one chunk and drops blank text', () => {
    expect(chunkText('  হ্যালো  ')).toEqual(['হ্যালো']);
    expect(chunkText(' \n\n ')).toEqual([]);
  });

  it('cuts Bangla text at the end of a sentence', () => {
    const chunks = chunkText(Array(100).fill(sentence).join(' '));
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.endsWith('।')).toBe(true);
    for (const chunk of chunks.slice(0, -1)) {
      expect(chunk.length).toBeGreaterThanOrEqual(790);
      expect(chunk.length).toBeLessThanOrEqual(1000);
    }
  });

  it('loses nothing and overlaps by at most 100 characters', () => {
    const words = Array.from({ length: 1500 }, (_, i) => `শব্দ${i}`);
    const chunks = chunkText(words.join(' '));
    expect(new Set(chunks.flatMap((c) => c.split(' ')))).toEqual(
      new Set(words),
    );
    for (let i = 1; i < chunks.length; i++) {
      const previous = new Set(chunks[i - 1]!.split(' '));
      const shared = chunks[i]!.split(' ').filter((w) => previous.has(w));
      expect(shared.length).toBeGreaterThan(0);
      expect(shared.join(' ').length).toBeLessThanOrEqual(100);
    }
  });

  it('prefers a paragraph break over a later sentence end', () => {
    const first = `${'ক'.repeat(850)}।`;
    const chunks = chunkText(
      `${first}\n\nছোট বাক্য। আরেকটা। ${'খ '.repeat(300)}`,
    );
    expect(chunks[0]).toBe(first);
  });

  it('never splits a letter from its vowel sign when there are no spaces', () => {
    const chunks = chunkText('কি'.repeat(1501));
    for (const chunk of chunks) expect(chunk).toMatch(/^(কি)+$/);
  });

  it('removes characters Postgres cannot store', () => {
    expect(chunkText('a\0b')).toEqual(['ab']);
  });
});
