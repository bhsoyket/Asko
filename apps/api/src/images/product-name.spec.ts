import { expect, it } from 'vitest';
import { productName } from './product-name.js';

it('productName keeps real names and drops those of a camera', () => {
  expect(productName('Classic_White Sneaker.jpg')).toBe(
    'Classic White Sneaker',
  );
  expect(productName('লাল শাড়ি ২২০০ টাকা.png')).toBe('লাল শাড়ি ২২০০ টাকা');
  for (const name of [
    'IMG_2031.jpg',
    'DSC00771.JPG',
    'WhatsApp Image 2026-12-01 at 10.30.11.jpeg',
    'Screenshot 2026-12-01.png',
    '9360c99b-520c-4499-91db-87484f4fbc04.webp',
    '20261201_103011.jpg',
  ]) {
    expect(productName(name), name).toBeUndefined();
  }
});
