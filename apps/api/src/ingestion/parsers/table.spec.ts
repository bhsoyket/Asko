import { describe, expect, it } from 'vitest';
import { tableToChunks } from './table.js';

const contents = (rows: string[][], name?: string) =>
  tableToChunks({ name, rows }).map((chunk) => chunk.content);

describe('tableToChunks', () => {
  it('writes each row with its headers and skips empty cells and rows', () => {
    expect(
      contents([
        ['Product', 'Price', 'Stock'],
        ['Cotton Panjabi', '1450 BDT', 'Available'],
        ['', '', ''],
        ['Silk Panjabi', '2800 BDT', ''],
      ]),
    ).toEqual([
      'Product: Cotton Panjabi | Price: 1450 BDT | Stock: Available',
      'Product: Silk Panjabi | Price: 2800 BDT',
    ]);
  });

  it('finds the header below a title, and keeps the title as a note', () => {
    expect(
      contents([
        ['শাপলা বুটিক', '', ''],
        ['হালনাগাদ', '২০২৬-১২-০১', ''],
        ['পণ্য', 'দাম', 'স্টক'],
        ['জামদানি', '৪৫০০', '৩'],
        ['সব দাম ভ্যাটসহ', '', ''],
      ]),
    ).toEqual([
      'শাপলা বুটিক\nহালনাগাদ | ২০২৬-১২-০১',
      'পণ্য: জামদানি | দাম: ৪৫০০ | স্টক: ৩',
      'সব দাম ভ্যাটসহ',
    ]);
  });

  it('does not use the first product as a header when there is none', () => {
    expect(
      contents([
        ['Cotton Panjabi', '৳1,450', 'Available'],
        ['Silk Panjabi', '৳2,800', 'Available'],
      ]),
    ).toEqual([
      'Cotton Panjabi | ৳1,450 | Available',
      'Silk Panjabi | ৳2,800 | Available',
    ]);
  });

  it('puts the sheet name on every row', () => {
    expect(
      contents(
        [
          ['Area', 'Charge'],
          ['Savar', '130'],
        ],
        'Outside Dhaka',
      ),
    ).toEqual(['Sheet: Outside Dhaka | Area: Savar | Charge: 130']);
  });

  it('reads a single column as text', () => {
    expect(contents([['Open daily.'], ['Closed on Friday.']])).toEqual([
      'Open daily.\nClosed on Friday.',
    ]);
  });

  it('splits only a very long row, and names the product in each part', () => {
    const parts = contents([
      ['Product', 'Description'],
      ['Cotton Panjabi', 'Soft and light. '.repeat(400)],
    ]);
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) {
      expect(part).toMatch(/^Product: Cotton Panjabi \| \S/);
    }
    expect(
      contents([
        ['Product', 'Description'],
        ['Cotton Panjabi', 'Soft and light. '.repeat(100)],
      ]),
    ).toHaveLength(1);
  });

  describe('images', () => {
    const images = (header: string, value: string) =>
      tableToChunks({
        rows: [
          ['SKU', 'Product', header, 'Back photo'],
          ['P-1', 'Cotton Panjabi', value, ''],
        ],
      })[0]!;

    it('moves every image URL out of the text', () => {
      const [chunk] = tableToChunks({
        rows: [
          ['SKU', 'পণ্যের নাম', 'ছবি', 'Back photo'],
          ['P-1', 'পাঞ্জাবি', 'https://a.test/1', 'https://a.test/2.jpg'],
        ],
      });
      expect(chunk).toEqual({
        content: 'SKU: P-1 | পণ্যের নাম: পাঞ্জাবি',
        images: [
          { url: 'https://a.test/1', caption: 'পাঞ্জাবি, ছবি' },
          { url: 'https://a.test/2.jpg', caption: 'পাঞ্জাবি, Back photo' },
        ],
      });
    });

    it('reads several URLs from one cell, with commas inside them', () => {
      expect(
        images(
          'Image',
          'https://a.test/w_300,h_300/1.jpg, https://a.test/2.jpg',
        ).images.map((image) => image.url),
      ).toEqual(['https://a.test/w_300,h_300/1.jpg', 'https://a.test/2.jpg']);
    });

    it('writes a URL so that it works inside Markdown', () => {
      expect(images('Image', 'https://a.test/ক(1).jpg').images[0]!.url).toBe(
        'https://a.test/%E0%A6%95%281%29.jpg',
      );
    });

    it('leaves other links and unsafe addresses in the text', () => {
      for (const value of ['https://shop.test/p/1', 'javascript:alert(1)']) {
        expect(images('Link', value)).toEqual({
          content: `SKU: P-1 | Product: Cotton Panjabi | Link: ${value}`,
          images: [],
        });
      }
      expect(images('Image', 'javascript:alert(1)').images).toEqual([]);
    });
  });
});
