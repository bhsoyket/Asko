import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { MAX_CRAWL_PAGES } from '@asko/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testEnv } from '../../test/test-env.js';
import { CrawlerService } from './crawler.service.js';
import { websiteName } from './website-name.js';

interface Reply {
  status?: number;
  type?: string;
  headers?: Record<string, string>;
  body?: string | Buffer;
}

const page = (text: string, links: string[] = []): Reply => ({
  body: `<html><head><title>Shop</title></head><body><main><p>${text}, with enough words to be a real page.</p></main>
    ${links.map((href) => `<a href="${href}">link</a>`).join('')}</body></html>`,
});

describe('CrawlerService', () => {
  let server: Server;
  let origin: string;
  let site: Record<string, Reply>;
  let requested: string[];

  beforeEach(async () => {
    site = {};
    requested = [];
    server = createServer((req, res) => {
      const path = req.url ?? '/';
      requested.push(path);
      const reply = site[path] ?? { status: 404, body: 'Not found' };
      res.writeHead(reply.status ?? 200, {
        'content-type': reply.type ?? 'text/html; charset=utf-8',
        ...reply.headers,
      });
      res.end(reply.body);
    });
    await new Promise<void>((done) => {
      server.listen(0, '127.0.0.1', done);
    });
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- it listens on a port
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(() => {
    server.closeAllConnections();
    server.close();
  });

  const crawl = (path = '/', wholeSite = true, allowed = ['127.0.0.1']) =>
    new CrawlerService({ ...testEnv, CRAWL_ALLOWED_HOSTS: allowed }).read({
      url: new URL(path, origin).href,
      wholeSite,
    });
  const textOf = async (...args: Parameters<typeof crawl>) =>
    (await crawl(...args)).chunks.map((c) => c.content).join('\n');

  it('reads one page only when asked', async () => {
    site = { '/': page('Home', ['/a']), '/a': page('Other') };
    const website = await crawl('/', false);
    expect(website).toMatchObject({ pages: 1, partial: false });
    expect(website.chunks[0]?.content).toBe(
      `Page: Shop ${origin}/\nHome, with enough words to be a real page.\nlink`,
    );
    expect(requested).toEqual(['/']);
  });

  it('follows links on the same site, once each', async () => {
    site = {
      '/': page('Home', [
        '/a',
        '/a#top',
        '/a/?utm_source=x',
        'https://elsewhere.test/',
        '/photo.jpg',
        '/cart/',
        'mailto:a@shop.test',
      ]),
      '/a': page('Page A', ['/', '/b']),
      '/b': page('Page B'),
    };
    expect((await crawl()).pages).toBe(3);
    expect(requested.toSorted()).toEqual([
      '/',
      '/a',
      '/b',
      '/robots.txt',
      '/sitemap.xml',
    ]);
  });

  it('obeys robots.txt and finds pages through the sitemap it names', async () => {
    site = {
      '/robots.txt': {
        type: 'text/plain',
        body: `User-agent: *\nDisallow: /private\nSitemap: ${origin}/index.xml`,
      },
      '/index.xml': {
        type: 'application/xml',
        body: `<sitemapindex><sitemap><loc>${origin}/pages.xml</loc></sitemap></sitemapindex>`,
      },
      '/pages.xml': {
        type: 'text/xml',
        body: `<urlset><url><loc>${origin}/hidden?a=1&amp;b=2</loc></url></urlset>`,
      },
      '/': page('Home', ['/private']),
      '/private': page('Secret'),
      '/hidden?a=1&b=2': page('From the sitemap'),
    };
    const text = await textOf();
    expect(text).toContain('From the sitemap');
    expect(text).not.toContain('Secret');
  });

  it('accepts the address of a sitemap', async () => {
    site = {
      '/sitemap.xml': {
        type: 'application/xml',
        body: `<urlset><url><loc>${origin}/a</loc></url></urlset>`,
      },
      '/a': page('Page A'),
    };
    expect((await crawl('/sitemap.xml', false)).pages).toBe(1);
  });

  it('stops at the page limit and says so', async () => {
    const paths = Array.from(
      { length: MAX_CRAWL_PAGES + 10 },
      (_, i) => `/${i}`,
    );
    site = { '/': page('Home', paths) };
    for (const path of paths) site[path] = page(`Page ${path}`);
    const website = await crawl();
    expect(website).toMatchObject({ pages: MAX_CRAWL_PAGES, partial: true });
    expect(websiteName('https://www.shop.test/', website)).toBe(
      `shop.test (first ${MAX_CRAWL_PAGES} pages)`,
    );
  });

  it('reads the delivery page before a long list of products', async () => {
    const paths = Array.from({ length: MAX_CRAWL_PAGES }, (_, i) => `/${i}`);
    site = { '/': page('Home', [...paths, '/delivery-policy']) };
    for (const path of paths) site[path] = page(`Page ${path}`);
    site['/delivery-policy'] = page('Delivery');
    expect(await textOf()).toContain('Delivery, with');
  });

  it('keeps a footer once, not once for each page', async () => {
    const footer = '<footer>Call 01711-000000</footer>';
    site = {
      '/': { body: `${String(page('Home', ['/a']).body)}${footer}` },
      '/a': { body: `${String(page('Page A').body)}${footer}` },
    };
    expect((await textOf()).split('01711-000000')).toHaveLength(2);
  });

  it('reads compressed pages and old character sets', async () => {
    site = {
      '/': {
        type: 'text/html; charset=windows-1252',
        headers: { 'content-encoding': 'gzip' },
        body: gzipSync(
          Buffer.from(`<p>Café ${'open every day '.repeat(5)}</p>`, 'latin1'),
        ),
      },
    };
    expect(await textOf('/', false)).toContain('Café');
  });

  it('refuses a small file that grows too large', async () => {
    site = {
      '/': {
        headers: { 'content-encoding': 'gzip' },
        body: gzipSync(Buffer.alloc(20 * 1024 * 1024, 'a')),
      },
    };
    await expect(crawl()).rejects.toThrow('too large');
  });

  it('explains what went wrong', async () => {
    site = {
      '/pdf': { type: 'application/pdf', body: '%PDF' },
      '/app': { body: '<div id="root"></div><noscript>Use JS</noscript>' },
      '/loop': { status: 302, headers: { location: '/loop' } },
      '/down': { status: 503 },
      '/closed': { status: 403 },
    };
    await expect(crawl('/missing')).rejects.toThrow('not found');
    await expect(crawl('/pdf')).rejects.toThrow('not a web page');
    await expect(crawl('/app')).rejects.toThrow('JavaScript');
    await expect(crawl('/loop')).rejects.toThrow('redirects without end');
    await expect(crawl('/down')).rejects.toThrow('error 503');
    await expect(crawl('/closed')).rejects.toThrow('error 403');
  });

  it('gives up when most pages fail for now', async () => {
    const paths = Array.from({ length: 8 }, (_, i) => `/${i}`);
    site = { '/': page('Home', paths) };
    for (const path of paths) site[path] = { status: 500 };
    await expect(crawl()).rejects.toThrow('Most pages could not be read');
  });

  describe('the private network', () => {
    it('refuses a private address, also behind a name', async () => {
      const secret = page('Secret');
      site = { '/': secret };
      await expect(crawl('/', false, [])).rejects.toThrow('port number');
      const read = (url: string) =>
        new CrawlerService(testEnv).read({ url, wholeSite: false });
      for (const url of [
        'http://127.0.0.1/',
        'http://2130706433/',
        'http://[::1]/',
        'http://169.254.169.254/latest/meta-data/',
        // Only the DNS lookup can find this one.
        'http://localhost/',
      ]) {
        await expect(read(url)).rejects.toThrow('not on the public internet');
      }
      expect(requested).toEqual([]);
    });

    it('checks the address of a redirect again', async () => {
      site = {
        '/': { status: 302, headers: { location: 'http://169.254.169.254/' } },
        '/name': { status: 302, headers: { location: 'http://localhost/' } },
        '/file': { status: 302, headers: { location: 'file:///etc/passwd' } },
      };
      await expect(crawl('/')).rejects.toThrow('not on the public internet');
      await expect(crawl('/name')).rejects.toThrow(
        'not on the public internet',
      );
      await expect(crawl('/file')).rejects.toThrow('Only http and https');
    });
  });
});
