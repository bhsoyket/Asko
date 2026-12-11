import { Agent, fetch, type Response } from 'undici';
import { IngestionError } from '../ingestion/ingestion-error.js';
import {
  BlockedAddressError,
  isBlockedHost,
  publicLookup,
} from './public-address.js';

const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;
const MAX_BYTES = 3 * 1024 * 1024;
export const USER_AGENT = 'AskoBot';

/** A page that could not be read. The message is shown to the user. */
export class PageError extends IngestionError {
  constructor(
    message: string,
    /** Trying again later may work. */
    readonly temporary = false,
  ) {
    super(message);
  }
}

export interface Page {
  /** Where the page was found, after any redirects. */
  url: URL;
  type: 'html' | 'xml' | 'text';
  body: string;
}

/** Reads pages that a user names, without giving them a way into our own network. */
export class WebClient {
  private readonly agent: Agent;

  constructor(
    private readonly allowedHosts: string[],
    private readonly signal: AbortSignal,
  ) {
    this.agent = new Agent({
      connect: { lookup: publicLookup(allowedHosts) },
    });
  }

  close(): Promise<void> {
    return this.agent.destroy();
  }

  async get(address: URL): Promise<Page> {
    const signal = AbortSignal.any([
      this.signal,
      AbortSignal.timeout(TIMEOUT_MS),
    ]);
    try {
      const { response, url } = await this.follow(address, signal);
      if (!response.ok) {
        await response.body?.cancel();
        throw statusError(response.status);
      }
      const contentType = response.headers.get('content-type') ?? 'text/html';
      const type = pageType(contentType);
      if (!type) {
        await response.body?.cancel();
        throw new PageError(
          'This address is not a web page. Upload files in the box above instead.',
        );
      }
      return { url, type, body: decode(await readBody(response), contentType) };
    } catch (error) {
      throw error instanceof PageError ? error : networkError(error);
    }
  }

  /** Redirects are followed by hand, because each new address has to be checked. */
  private async follow(start: URL, signal: AbortSignal) {
    let url = start;
    for (let i = 0; i <= MAX_REDIRECTS; i++) {
      this.assertAllowed(url);
      const response = await fetch(url, {
        dispatcher: this.agent,
        redirect: 'manual',
        signal,
        headers: {
          'user-agent': `Mozilla/5.0 (compatible; ${USER_AGENT}/1.0)`,
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9',
          'accept-language': 'bn,en;q=0.8',
        },
      });
      const location = response.headers.get('location');
      if (response.status < 300 || response.status >= 400 || !location) {
        return { response, url };
      }
      await response.body?.cancel();
      if (!URL.canParse(location, url)) break;
      url = new URL(location, url);
    }
    throw new PageError('The website redirects without end.');
  }

  private assertAllowed(url: URL): void {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new PageError('Only http and https addresses can be read.');
    }
    if (this.allowedHosts.includes(url.hostname)) return;
    // Any other port could be used to find out what else runs on a server.
    if (url.port !== '') {
      throw new PageError('Addresses with a port number cannot be read.');
    }
    if (isBlockedHost(url.hostname)) throw notPublic();
  }
}

function pageType(contentType: string): Page['type'] | undefined {
  const type = contentType.split(';')[0]!.trim().toLowerCase();
  if (type === 'text/html' || type === 'application/xhtml+xml') return 'html';
  if (type === 'text/xml' || type === 'application/xml') return 'xml';
  return type === 'text/plain' ? 'text' : undefined;
}

/** Counts after decompression, so a small file cannot grow into a huge one. */
async function readBody(response: Response): Promise<Buffer> {
  const pieces: Uint8Array[] = [];
  let size = 0;
  for await (const piece of response.body ?? []) {
    const bytes: Uint8Array = piece;
    size += bytes.length;
    if (size > MAX_BYTES) throw new PageError('The page is too large.');
    pieces.push(bytes);
  }
  return Buffer.concat(pieces);
}

function decode(data: Buffer, contentType: string): string {
  const charset = /charset\s*=\s*["']?([\w-]+)/i;
  const name =
    charset.exec(contentType)?.[1] ??
    charset.exec(data.toString('latin1', 0, 2048))?.[1] ??
    'utf-8';
  try {
    return new TextDecoder(name).decode(data);
  } catch {
    return new TextDecoder().decode(data);
  }
}

function notPublic(): PageError {
  return new PageError(
    'This address is not on the public internet, so it cannot be read.',
  );
}

function statusError(status: number): PageError {
  if (status === 404 || status === 410) {
    return new PageError('The page was not found (error 404).');
  }
  if (status === 401 || status === 403) {
    return new PageError(
      `The website does not let Asko read this page (error ${status}).`,
    );
  }
  return new PageError(
    `The website answered with error ${status}.`,
    status === 429 || status >= 500,
  );
}

/** undici wraps the real reason, sometimes more than once. */
function networkError(error: unknown): PageError {
  for (let e = error; e instanceof Error; e = e.cause) {
    if (e instanceof BlockedAddressError) return notPublic();
    if (e.name === 'TimeoutError') {
      return new PageError('The website took too long to answer.', true);
    }
    if ('code' in e && e.code === 'ENOTFOUND') {
      return new PageError('This website was not found. Check the address.');
    }
  }
  return new PageError('The website could not be reached.', true);
}
