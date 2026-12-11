import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type ChatEvent, chatEventSchema, DEFAULT_BOT_ID } from '@asko/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../../test/create-test-app.js';
import { FakeAi } from '../../test/fake-ai.js';
import { testEnv } from '../../test/test-env.js';
import { RateLimitError } from '../ai/retry.js';
import { createDb, type Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import {
  bots,
  EMBEDDING_DIMENSIONS,
  knowledgeChunks,
  sources,
} from '../db/schema.js';
import { seedDefaultBot } from '../db/seed.js';

const url = '/api/chat-stream';

function vectorAt(degrees: number): number[] {
  const radians = (degrees * Math.PI) / 180;
  const v = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0);
  v[0] = Math.cos(radians);
  v[1] = Math.sin(radians);
  return v;
}

describe('chat stream', () => {
  let app: NestExpressApplication;
  let db: Db;
  let ai: FakeAi;

  beforeEach(async () => {
    const setup = createDb(testEnv.DATABASE_URL);
    await setup.delete(bots);
    await seedDefaultBot(setup);
    await setup.close();
    ai = new FakeAi();
    ai.answer = ['দাম ', '১৪৫০ টাকা।'];
    app = await createTestApp({ ai });
    db = app.get<Db>(DB);
  });

  afterEach(() => app.close());

  async function addChunk(
    botId: string,
    content: string,
    degrees: number,
    imageUrl?: string,
  ) {
    const [source] = await db
      .insert(sources)
      .values({ botId, fileName: 'f', sourceType: 'text', storageKey: 'f' })
      .returning();
    await db.insert(knowledgeChunks).values({
      botId,
      sourceId: source!.id,
      content,
      images: imageUrl ? [{ url: imageUrl, caption: 'ছবি' }] : [],
      embedding: vectorAt(degrees),
      embeddingModel: testEnv.GEMINI_EMBEDDING_MODEL,
    });
  }

  async function chat(body: object = {}): Promise<ChatEvent[]> {
    const res = await request(app.getHttpServer())
      .post(url)
      .send({ botId: DEFAULT_BOT_ID, message: 'দাম কত?', ...body })
      .expect(200)
      .expect('content-type', /text\/event-stream/);
    return res.text
      .split('\n\n')
      .filter(Boolean)
      .map((block) =>
        chatEventSchema.parse(JSON.parse(block.split('\ndata: ')[1]!)),
      );
  }
  const promptText = () => JSON.stringify(ai.prompt?.contents);

  it('streams the answer piece by piece and ends with done', async () => {
    expect(await chat()).toEqual([
      { type: 'token', text: 'দাম ' },
      { type: 'token', text: '১৪৫০ টাকা।' },
      { type: 'done' },
    ]);
  });

  it("gives Gemini the close chunks of this bot, and never another bot's", async () => {
    const [other] = await db.insert(bots).values({}).returning();
    await addChunk(DEFAULT_BOT_ID, 'near chunk', 20);
    await addChunk(DEFAULT_BOT_ID, 'far chunk', 70);
    await addChunk(other!.id, 'other shop secret', 0);
    await chat();
    expect(promptText()).toContain('near chunk');
    expect(promptText()).not.toContain('far chunk');
    expect(promptText()).not.toContain('secret');
  });

  it('finds a product by its exact code, however far its vector is', async () => {
    const [other] = await db.insert(bots).values({}).returning();
    await addChunk(DEFAULT_BOT_ID, 'SKU: SB-068 | Price: 3216', 80);
    await addChunk(DEFAULT_BOT_ID, 'SKU: SB-0681 | Price: 1', 80);
    await addChunk(DEFAULT_BOT_ID, 'SKU: SBx068 | Price: 2', 80);
    await addChunk(other!.id, 'SKU: SB-068 | Price: 9', 80);
    await chat({ message: 'sb-068-এর দাম কত?' });
    expect(promptText()).toContain('Price: 3216');
    expect(promptText()).not.toMatch(/Price: [129]\b/);
  });

  it('searches with the rewritten question, but answers the original', async () => {
    ai.rewritten = 'সুতির পাঞ্জাবির দাম কত?';
    await chat({
      message: 'এটার দাম কত?',
      history: [
        { role: 'assistant', content: 'হ্যালো!' },
        { role: 'user', content: 'সুতির পাঞ্জাবি আছে?' },
        { role: 'assistant', content: 'আছে।' },
      ],
    });
    expect(ai.queries).toEqual([ai.rewritten]);
    expect(promptText()).toContain('এটার দাম কত?');
    expect(ai.prompt!.contents.map((c) => c.role)).toEqual([
      'user',
      'model',
      'user',
    ]);
  });

  it('does not rewrite a first message, and uses only the last six', async () => {
    ai.rewritten = 'must not be used';
    await chat();
    expect(ai.queries).toEqual(['দাম কত?']);
    const history = Array.from({ length: 20 }, (_, i) => ({
      role: i % 2 ? 'assistant' : 'user',
      content: `message ${i}`,
    }));
    await chat({ history });
    expect(promptText()).not.toContain('message 13');
    expect(promptText()).toContain('message 14');
  });

  it('shows images from the context and removes invented ones', async () => {
    await addChunk(DEFAULT_BOT_ID, 'Panjabi', 0, 'https://cdn.test/p.jpg');
    ai.answer = [
      '![a](https://cdn.test/p.jpg) ',
      '![b](https://evil.test/x.jpg)',
    ];
    const text = (await chat())
      .map((e) => (e.type === 'token' ? e.text : ''))
      .join('');
    expect(text).toContain('cdn.test');
    expect(text).not.toContain('evil.test');
  });

  it('reports failures as an event without internal details', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    ai.failure = new RateLimitError('quota details');
    expect(await chat()).toEqual([{ type: 'error', code: 'busy' }]);
    ai.failure = new Error('secret');
    expect(await chat()).toEqual([{ type: 'error', code: 'failed' }]);
    ai.failure = undefined;
    ai.answer = [];
    expect(await chat()).toEqual([{ type: 'error', code: 'failed' }]);
  });

  it('answers 404 and 400 before streaming, and allows any origin', async () => {
    const post = (body: object) =>
      request(app.getHttpServer())
        .post(url)
        .set('Origin', 'http://shop.test')
        .send(body);
    await post({ botId: crypto.randomUUID(), message: 'hi' }).expect(404);
    await post({ botId: DEFAULT_BOT_ID, message: ' ' }).expect(400);
    const res = await post({ botId: DEFAULT_BOT_ID, message: 'hi' }).expect(
      200,
    );
    expect(res.headers['access-control-allow-origin']).toBe('*');
  });

  it('stops Gemini when the visitor disconnects', async () => {
    ai.gate = new Promise(() => {});
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    const client = httpRequest({
      port,
      host: '127.0.0.1',
      path: url,
      method: 'POST',
      headers: { 'content-type': 'application/json' },
    });
    client.on('error', () => {});
    client.end(JSON.stringify({ botId: DEFAULT_BOT_ID, message: 'hi' }));
    await vi.waitFor(() => expect(ai.signal).toBeDefined());
    client.destroy();
    await vi.waitFor(() => expect(ai.signal!.aborted).toBe(true));
  });
});
