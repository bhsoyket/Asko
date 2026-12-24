import { createHmac } from 'node:crypto';
import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { Agent, fetch } from 'undici';
import { ENV, type Env } from '../config/env.js';
import { isBlockedHost, publicLookup } from '../crawler/public-address.js';

const TIMEOUT_MS = 8_000;
/** What the bot reads of the answer. A shop's answer to one question is short. */
const MAX_ANSWER_CHARACTERS = 3_000;
const MAX_BYTES = 64 * 1024;

export type OwnerQuestion =
  | { type: 'order_status'; orderId?: string; phone?: string }
  | { type: 'stock'; product: string; size?: string; colour?: string };

/**
 * Asks the shop's own server about orders and stock. The request is signed with the
 * bot's secret, and only public internet addresses are reached, as for websites.
 */
@Injectable()
export class OwnerApi implements OnModuleDestroy {
  private readonly agent: Agent;
  private readonly allowedHosts: string[];

  constructor(@Inject(ENV) env: Env) {
    this.allowedHosts = env.CRAWL_ALLOWED_HOSTS;
    this.agent = new Agent({
      connect: { lookup: publicLookup(env.CRAWL_ALLOWED_HOSTS) },
    });
  }

  onModuleDestroy(): Promise<void> {
    return this.agent.destroy();
  }

  /** The shop's answer as text, or undefined when it gave none in time. */
  async ask(
    bot: { id: string; orderApiUrl: string; orderApiSecret: string },
    question: OwnerQuestion,
  ): Promise<string | undefined> {
    let url: URL;
    try {
      url = new URL(bot.orderApiUrl);
    } catch {
      return undefined;
    }
    // Hosts allowed for development and tests may also use http and a port.
    const trusted = this.allowedHosts.includes(url.hostname);
    if (
      !trusted &&
      (url.protocol !== 'https:' ||
        url.port !== '' ||
        isBlockedHost(url.hostname))
    ) {
      return undefined;
    }
    const body = JSON.stringify(question);
    try {
      const res = await fetch(url, {
        method: 'POST',
        dispatcher: this.agent,
        // A redirect could lead to an address that was not checked.
        redirect: 'error',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Asko/1.0',
          'x-asko-bot': bot.id,
          'x-asko-signature': `sha256=${signature(bot.orderApiSecret, body)}`,
        },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        await res.body?.cancel();
        return undefined;
      }
      const text = await readText(res.body);
      return readAnswer(text);
    } catch {
      return undefined;
    }
  }
}

/** Shops check this to know that a request comes from Asko. */
export function signature(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body).digest('hex');
}

/** `{"answer": "…"}` as the documentation asks, or whatever else the shop sent. */
function readAnswer(text: string): string | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  try {
    const json: unknown = JSON.parse(trimmed);
    if (
      json &&
      typeof json === 'object' &&
      'answer' in json &&
      typeof json.answer === 'string'
    ) {
      return json.answer.trim().slice(0, MAX_ANSWER_CHARACTERS) || undefined;
    }
  } catch {
    // Plain text is fine too.
  }
  return trimmed.slice(0, MAX_ANSWER_CHARACTERS);
}

async function readText(
  body: ReadableStream<Uint8Array> | null,
): Promise<string> {
  if (!body) return '';
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_BYTES) {
      await reader.cancel();
      break;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}
