import { type ChatEvent, DEFAULT_BOT_ID, usageSchema } from '@asko/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../../test/create-test-app.js';
import { FakeAi } from '../../test/fake-ai.js';
import { clearDatabase, logIn } from '../../test/log-in.js';
import { testEnv } from '../../test/test-env.js';
import { createDb, type Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { usage } from '../db/schema.js';
import { seedDefaultBot } from '../db/seed.js';
import { IngestionService } from '../ingestion/ingestion.service.js';
import { UsageService } from './usage.service.js';

describe('monthly quota', () => {
  let app: NestExpressApplication;
  let ai: FakeAi;
  let owner: Awaited<ReturnType<typeof logIn>>;

  beforeEach(async () => {
    const setup = createDb(testEnv.DATABASE_URL);
    await clearDatabase(setup);
    await seedDefaultBot(setup);
    await setup.close();
    ai = new FakeAi();
    ai.answer = ['১৪৫০ টাকা।'];
    app = await createTestApp({
      ai,
      env: { MONTHLY_MESSAGES: 3, MONTHLY_CHUNKS: 3 },
    });
    owner = await logIn(app);
  });

  afterEach(() => app.close());

  const chat = (botId = DEFAULT_BOT_ID) =>
    request(app.getHttpServer())
      .post('/api/chat-stream')
      .send({ botId, message: 'দাম কত?' });
  const used = async (client = owner) => {
    const { messages, chunks } = usageSchema.parse(
      (await client.get('/api/usage').expect(200)).body,
    );
    return [messages.used, chunks.used];
  };
  const addText = async (title: string) => {
    const url = `/api/bots/${DEFAULT_BOT_ID}/sources`;
    await owner.post(`${url}/text`).send({ title, text: title }).expect(202);
    await app.get(IngestionService).whenIdle();
    const [source] = (await owner.get(url)).body;
    return source;
  };

  it('counts the bots of an account together, and stops at the limit', async () => {
    const { id } = (await owner.post('/api/bots').send({ name: 'Two' })).body;
    const other = await logIn(app, 'other@shop.test');
    const [theirs] = (await other.get('/api/bots')).body;

    await chat().expect(200);
    await chat(id).expect(200);
    await chat().expect(200);
    const res = await chat(id).expect(402);
    expect(res.body.message).toMatch(/used up.* from 1 \w+/);
    // Another shop must not notice.
    await chat(theirs.id).expect(200);
    expect(await used()).toEqual([3, 0]);
    expect(await used(other)).toEqual([1, 0]);
  });

  it('lets only one of two requests have the last message', async () => {
    await chat();
    await chat();
    const statuses = (await Promise.all([chat(), chat(), chat()])).map(
      (res) => res.status,
    );
    expect(statuses.toSorted((a, b) => a - b)).toEqual([200, 402, 402]);
    expect(await used()).toEqual([3, 0]);
  });

  it('does not count a question that got no answer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    ai.failure = new Error('Gemini is down');
    const res = await chat().expect(200);
    expect(res.text).toContain('"error"' satisfies `"${ChatEvent['type']}"`);
    expect(await used()).toEqual([0, 0]);
  });

  it('starts again in a new month', async () => {
    for (let i = 0; i < 3; i++) await chat();
    await chat().expect(402);
    await app.get<Db>(DB).update(usage).set({ month: '2020-01' });
    await chat().expect(200);
    expect(await used()).toEqual([1, 0]);
  });

  it('counts a voice recording as a message', async () => {
    const audio = Buffer.concat([
      Buffer.from('OggS'),
      Buffer.alloc(24),
      Buffer.from('OpusHead'),
      Buffer.alloc(100),
    ]).toString('base64');
    const speak = () =>
      request(app.getHttpServer())
        .post('/api/transcribe')
        .send({ botId: DEFAULT_BOT_ID, audio });
    for (let i = 0; i < 3; i++) await speak().expect(200);
    await speak().expect(402);
    expect(ai.heard).toHaveLength(3);
  });

  it('stops reading sources at the limit, before anything is sent to the AI', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const title of ['a', 'b', 'c']) {
      expect(await addText(title)).toMatchObject({ status: 'ready' });
    }
    const embed = vi.spyOn(ai, 'embedDocuments');
    const url = `/api/bots/${DEFAULT_BOT_ID}/sources`;
    const res = await owner
      .post(`${url}/text`)
      .send({ title: 'd', text: 'd' })
      .expect(402);
    expect(res.body.message).toContain('You can add more from 1');
    expect((await owner.get(url)).body).toHaveLength(3);
    expect(embed).not.toHaveBeenCalled();
    expect(await used()).toEqual([0, 3]);
  });

  it('gives back what a failed source took', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    ai.failure = new Error('Gemini is down');
    expect(await addText('a')).toMatchObject({ status: 'failed' });
    expect(await used()).toEqual([0, 0]);
  });

  it('says how much is left when a source is too large', async () => {
    const usageService = app.get(UsageService);
    await usageService.take(DEFAULT_BOT_ID, 'chunks', 2);
    await expect(
      usageService.take(DEFAULT_BOT_ID, 'chunks', 2),
    ).rejects.toThrow('This has 2 chunks, but only 1 are left');
    await expect(
      usageService.take(DEFAULT_BOT_ID, 'chunks', 4),
    ).rejects.toThrow('only 1 are left');
    expect(await used()).toEqual([0, 2]);
  });

  it('needs a login to see the usage', async () => {
    await request(app.getHttpServer()).get('/api/usage').expect(401);
  });
});

describe('limits for visitors', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    const setup = createDb(testEnv.DATABASE_URL);
    await clearDatabase(setup);
    await seedDefaultBot(setup);
    await setup.close();
    const ai = new FakeAi();
    ai.answer = ['হ্যাঁ'];
    app = await createTestApp({ ai });
  });

  afterEach(() => app.close());

  const chatFrom = (ip: string) =>
    request(app.getHttpServer())
      .post('/api/chat-stream')
      .set('X-Forwarded-For', ip)
      .send({ botId: DEFAULT_BOT_ID, message: 'hi' });

  it('stops one visitor after ten messages in a minute, and nobody else', async () => {
    const owner = await logIn(app);
    for (let i = 0; i < 10; i++) await chatFrom('203.0.113.1').expect(200);
    const res = await chatFrom('203.0.113.1').expect(429);
    expect(res.body.message).toBe(
      'Too many messages in a short time. Please wait a minute and try again.',
    );
    // An invented first address does not help: only the proxy's own entry counts.
    await chatFrom('198.51.100.9, 203.0.113.1').expect(429);
    await chatFrom('203.0.113.2').expect(200);
    // What was refused costs the shop nothing.
    expect((await owner.get('/api/usage')).body.messages.used).toBe(11);
  });

  it('stops a crowd of addresses at sixty messages a minute for one bot', async () => {
    for (let i = 0; i < 60; i++) await chatFrom(`203.0.113.${i}`).expect(200);
    await chatFrom('203.0.113.200').expect(429);
  });
});
