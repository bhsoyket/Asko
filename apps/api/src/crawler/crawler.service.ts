import type { CreateUrlSource } from '@asko/shared';
import { MAX_CRAWL_PAGES } from '@asko/shared';
import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { chunkText, normalizeText } from '../ingestion/chunker.js';
import { convertLegacyBanglaLines } from '../ingestion/parsers/legacy-bangla.js';
import type { Chunk } from '../ingestion/parsers/table.js';
import { type HtmlPage, readHtml } from './html.js';
import { parseRobots, type Robots } from './robots.js';
import { readable } from './website-name.js';
import { type Page, PageError, WebClient } from './web-client.js';

/** A slow website must not hold up the other sources for longer than this. */
const MAX_CRAWL_MS = 3 * 60_000;
/** At the same time, so as not to be a burden on a small website. */
const PARALLEL = 4;
/** Addresses to remember. Sitemaps of large shops have many thousands. */
const MAX_KNOWN = 5000;
const MAX_SITEMAPS = 10;
/** Less than this is a "Loading…" or an empty shell. */
const MIN_TEXT = 40;

const FILES =
  /\.(?:jpe?g|png|gif|webp|avif|svg|ico|css|js|json|xml|rss|pdf|docx?|xlsx?|pptx?|csv|zip|rar|gz|mp[34]|webm|apk|exe)$/i;
/** Pages about one visitor, and links that change something when they are opened. */
const PERSONAL =
  /\/(?:cart|checkout|my-account|account|login|signin|signup|register|logout|wishlist|compare|wp-admin|wp-login\.php|wp-json|feed)(?:\/|$)|[?&](?:add-to-cart|add_to_wishlist|remove_item|replytocom|logout)/i;
/** What customers ask about most, so a large website must not push these out. */
const INFORMATION =
  /\b(?:about|contact|deliver|shipping|return|refund|exchange|polic|faq|terms|warrant|payment|help|support|how-to|order|store-locat|branch)|ডেলিভারি|যোগাযোগ|নীতি|ফেরত|শর্ত|জিজ্ঞাসা/i;
const TRACKING = /^(?:utm_.*|fbclid|gclid|ref|srsltid)$/i;

export interface Website {
  pages: number;
  /** There were more pages than we read. */
  partial: boolean;
  chunks: Chunk[];
}

@Injectable()
export class CrawlerService {
  constructor(@Inject(ENV) private readonly env: Env) {}

  async read({ url, wholeSite }: CreateUrlSource): Promise<Website> {
    const signal = AbortSignal.timeout(MAX_CRAWL_MS);
    const client = new WebClient(this.env.CRAWL_ALLOWED_HOSTS, signal);
    try {
      return await new Crawl(client, signal).run(new URL(url), wholeSite);
    } finally {
      await client.close();
    }
  }
}

/** One reading of one website. */
class Crawl {
  private readonly known = new Set<string>();
  private readonly waiting: URL[] = [];
  private readonly pages: { url: URL; html: HtmlPage }[] = [];
  private readonly texts = new Set<string>();
  private site = '';
  private robots: Robots = parseRobots('');

  constructor(
    private readonly client: WebClient,
    private readonly signal: AbortSignal,
  ) {}

  async run(start: URL, wholeSite: boolean): Promise<Website> {
    const first = await this.client.get(start);
    this.site = siteOf(first.url);
    this.known.add(keyOf(start)).add(keyOf(first.url));
    // A sitemap is a list of pages, so reading only "this page" makes no sense.
    const followLinks = wholeSite || first.type === 'xml';
    if (followLinks) await this.readSite(first);
    else this.add(first);

    const length = this.pages.reduce((n, { html }) => n + html.text.length, 0);
    const shared = this.pages.flatMap(({ html }) => html.shared).join('');
    if (length + shared.length < MIN_TEXT) {
      throw new PageError(
        'No text was found. The website may build its pages with JavaScript, which cannot be read yet. Use "Paste text" instead.',
      );
    }
    return {
      pages: this.pages.length,
      partial: followLinks && (this.waiting.length > 0 || this.signal.aborted),
      chunks: toChunks(this.pages),
    };
  }

  private async readSite(first: Page): Promise<void> {
    const robots = await this.tryGet(new URL('/robots.txt', first.url));
    if (robots?.type === 'text') this.robots = parseRobots(robots.body);
    if (first.type === 'xml') {
      await this.readSitemaps([first.url.href], first);
      if (this.waiting.length === 0) {
        throw new PageError('No pages were found in this sitemap.');
      }
    } else {
      // What the start page links to matters most, so it goes before the sitemap.
      this.add(first);
      const { sitemaps } = this.robots;
      await this.readSitemaps(
        sitemaps.length > 0
          ? sitemaps
          : [new URL('/sitemap.xml', first.url).href],
      );
    }

    let read = 0;
    let failed = 0;
    let lastError: PageError | undefined;
    while (
      this.waiting.length > 0 &&
      this.pages.length < MAX_CRAWL_PAGES &&
      !this.signal.aborted
    ) {
      const room = MAX_CRAWL_PAGES - this.pages.length;
      const batch = this.next(Math.min(PARALLEL, room));
      const results = await Promise.all(
        batch.map((url) => this.getOrError(url)),
      );
      for (const result of results) {
        if (!(result instanceof PageError)) {
          read++;
          this.add(result);
        } else if (result.temporary) {
          failed++;
          lastError = result;
        }
      }
      // Many pages that only fail today would replace good content with gaps.
      if (this.signal.aborted) break;
      if (lastError && failed >= 5 && failed > read) {
        throw new PageError(
          `Most pages could not be read. ${lastError.message}`,
          true,
        );
      }
    }
  }

  private add({ url, type, body }: Page): void {
    if (siteOf(url) !== this.site || type === 'xml') return;
    this.known.add(keyOf(url));
    const html: HtmlPage =
      type === 'html'
        ? readHtml(body, url)
        : { title: '', text: normalizeText(body), shared: [], links: [] };
    this.follow(html.links);
    html.text = convertLegacyBanglaLines(html.text);
    // The same page under another address, such as ?sort=price.
    if (this.pages.length > 0 && (!html.text || this.texts.has(html.text))) {
      return;
    }
    this.texts.add(html.text);
    this.pages.push({ url, html });
  }

  private follow(links: URL[]): void {
    for (const link of links) {
      if (this.known.size >= MAX_KNOWN) return;
      if (!isWebPage(link) || siteOf(link) !== this.site) continue;
      if (!this.robots.allows(link)) continue;
      const url = clean(link);
      const key = keyOf(url);
      if (this.known.has(key)) continue;
      this.known.add(key);
      this.waiting.push(url);
    }
  }

  private next(count: number): URL[] {
    // The sort is stable, so the order of the links stays the same otherwise.
    this.waiting.sort((a, b) => rank(a) - rank(b));
    return this.waiting.splice(0, count);
  }

  /** A sitemap can also be a list of other sitemaps. */
  private async readSitemaps(addresses: string[], loaded?: Page) {
    const queue = [...addresses];
    for (let i = 0; i < Math.min(queue.length, MAX_SITEMAPS); i++) {
      const url = URL.parse(queue[i]!);
      if (!url || siteOf(url) !== this.site) continue;
      const page = loaded && i === 0 ? loaded : await this.tryGet(url);
      if (page?.type !== 'xml') continue;
      const links = [
        ...page.body.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+)/g),
      ].map((match) => match[1]!.trim().replaceAll('&amp;', '&'));
      if (page.body.includes('<sitemapindex')) queue.push(...links);
      else this.follow(links.flatMap((link) => URL.parse(link) ?? []));
    }
  }

  private async tryGet(url: URL): Promise<Page | undefined> {
    const result = await this.getOrError(url);
    return result instanceof PageError ? undefined : result;
  }

  private async getOrError(url: URL): Promise<Page | PageError> {
    try {
      return await this.client.get(url);
    } catch (error) {
      if (error instanceof PageError) return error;
      throw error;
    }
  }
}

/** A page's name and address go with every chunk: "Price: 900" alone says little. */
function toChunks(pages: { url: URL; html: HtmlPage }[]): Chunk[] {
  const seen = new Set<string>();
  return pages.flatMap(({ url, html }) => {
    const shared = html.shared.filter((text) => !seen.has(text));
    for (const text of shared) seen.add(text);
    // Very long Bangla addresses would crowd out the text.
    const address = url.href.length <= 300 ? url.href : '';
    const heading = ['Page:', html.title, address].filter(Boolean).join(' ');
    return [html.text, shared.join('\n\n')]
      .flatMap((text) => chunkText(text))
      .map((text) => ({ content: `${heading}\n${text}`, images: [] }));
  });
}

function isWebPage(url: URL): boolean {
  return (
    /^https?:$/.test(url.protocol) &&
    !FILES.test(url.pathname) &&
    !PERSONAL.test(url.pathname + url.search)
  );
}

/** Addresses with a query go last: they are often the same list, sorted differently. */
function rank({ pathname, search }: URL): number {
  if (search) return 2;
  // Only short addresses: a blog post can have any word in its title.
  const short = pathname.split('/').length <= 4;
  return short && INFORMATION.test(readable(pathname)) ? 0 : 1;
}

function clean(link: URL): URL {
  const url = new URL(link);
  url.hash = '';
  const names = [...url.searchParams.keys()].filter((n) => TRACKING.test(n));
  for (const name of names) url.searchParams.delete(name);
  return url;
}

/** example.com and www.example.com are one website, with http and with https. */
function siteOf(url: URL): string {
  return url.host.replace(/^www\./, '');
}

function keyOf(url: URL): string {
  const { pathname, search } = clean(url);
  return (
    siteOf(url) + pathname.replace(/\/(?:index\.(?:html?|php))?$/, '') + search
  );
}
