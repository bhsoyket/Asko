import { describe, expect, it } from 'vitest';
import { readHtml } from './html.js';

const read = (body: string, head = '') =>
  readHtml(
    `<!doctype html><html><head>${head}</head><body>${body}</body></html>`,
    new URL('https://shop.test/shoes/'),
  );

describe('readHtml', () => {
  it('keeps what visitors read and drops menus and code', () => {
    const page = read(
      `<nav><a href="/a">Menu</a></nav>
       <script>let x = '<p>code</p>';</script><style>p{}</style>
       <main><h1>জুতা</h1><p>সারা দেশে <b>ডেলিভারি</b> দেওয়া হয়।</p>
       <p hidden>Sold out</p><p style="display: none">Sold out</p></main>`,
      '<title>পায়ে পায়ে | দোকান</title>',
    );
    expect(page.title).toBe('পায়ে পায়ে | দোকান'.normalize('NFC'));
    expect(page.text).toBe(
      'জুতা\nসারা দেশে ডেলিভারি দেওয়া হয়।'.normalize('NFC'),
    );
  });

  it('keeps a product together with its price', () => {
    const { text } = read(
      `<ul><li><h3>Blue Sneaker</h3><span>1850 BDT</span><span>In stock</span></li>
       <li><h3>White Sneaker</h3><p><del>3900</del> 3400 BDT</p></li></ul>`,
    );
    expect(text).toBe(
      'Blue Sneaker\n1850 BDT In stock\n\nWhite Sneaker\n(old, no longer valid: 3900) 3400 BDT',
    );
  });

  it('recognises an old price by its class', () => {
    const { text } = read(
      `<div class="price"><span class="price-new">39,900৳</span><span class="price-old">49,900৳</span></div>
       <span class="material-icons">shopping_cart</span>`,
    );
    expect(text).toBe('39,900৳ (old, no longer valid: 49,900৳)');
  });

  it('names the column in every row of a table', () => {
    const { text } = read(
      `<table><thead><tr><th>এলাকা</th><th>চার্জ</th></tr></thead>
       <tr><td>ঢাকা</td><td>60</td></tr><tr><td>বাইরে</td><td>120</td></tr></table>
       <table><tr><th>Material</th><td>Leather</td></tr></table>`,
    );
    expect(text).toBe(
      'এলাকা: ঢাকা | চার্জ: 60\nএলাকা: বাইরে | চার্জ: 120\n\nMaterial | Leather'.normalize(
        'NFC',
      ),
    );
  });

  it('adds phone numbers that only the link has', () => {
    const { text } = read(
      `<p><a href="tel:+8801711000000">Call us</a></p>
       <p><a href="tel:01711000000">01711-000000</a></p>`,
    );
    expect(text).toBe('Call us (+8801711000000)\n01711-000000');
  });

  it('lists the choices of a short select', () => {
    const { text } = read(
      '<select><option>40</option><option>41</option></select>',
    );
    expect(text).toBe('40, 41');
  });

  it('separates what every page of the site repeats', () => {
    const page = read(
      `<header>Logo</header><article><header>Post</header>Text</article>
       <footer>Phone 01711</footer>`,
    );
    expect(page.text).toBe('Post\nText');
    expect(page.shared).toEqual(['Logo', 'Phone 01711']);
  });

  it('collects absolute links, without those that do something', () => {
    const { links } = read(
      `<a href="blue">Blue</a><a href="/about#team">About</a>
       <a href="?add-to-cart=1" rel="nofollow">Buy</a><a href="http://[">Bad</a>`,
    );
    expect(links.map(String)).toEqual([
      'https://shop.test/shoes/blue',
      'https://shop.test/about#team',
    ]);
  });
});
