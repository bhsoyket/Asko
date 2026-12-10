import { describe, expect, it } from 'vitest';
import { filterImages } from './image-filter.js';

const allowed = new Set(['https://cdn.test/p1.jpg']);

async function run(pieces: string[]): Promise<string[]> {
  return Array.fromAsync(filterImages(stream(pieces), allowed));
}
async function* stream(pieces: string[]) {
  yield* pieces;
}

describe('filterImages', () => {
  const good = 'দেখুন ![নীল](https://cdn.test/p1.jpg) সুন্দর!';
  const bad = 'দেখুন ![x](https://evil.test/a.png?d=secret) শেষ';

  it.each([1, 2, 3, 7, 1000])(
    'works for pieces of %i characters',
    async (n) => {
      const split = (t: string) =>
        t.match(new RegExp(`[\\s\\S]{1,${n}}`, 'g'))!;
      expect((await run(split(good))).join('')).toBe(good);
      expect((await run(split(bad))).join('')).toBe('দেখুন  শেষ');
    },
  );

  it('never lets a part of a bad URL out', async () => {
    for (const piece of await run([
      'a ![x](https://evil',
      '.test/a.png',
      ') b',
    ])) {
      expect(piece).not.toContain('evil');
    }
    expect((await run(['a ![x](https://evil.test/a'])).join('')).toBe('a ');
  });

  it('does not hold back ordinary text', async () => {
    expect(
      await run(['Hi! ', 'A [link](https://x.test) ', '![note] ok']),
    ).toEqual(['Hi! ', 'A [link](https://x.test) ', '![note] ok']);
  });
});
