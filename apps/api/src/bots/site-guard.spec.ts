import { botSiteSchema, DEFAULT_BOT_ID } from '@asko/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../test/create-test-app.js';
import { FakeAi } from '../../test/fake-ai.js';
import {
  clearDatabase,
  logIn,
  origin as dashboard,
} from '../../test/log-in.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { botSites } from '../db/schema.js';
import { seedDefaultBot } from '../db/seed.js';

describe('where the chat is used', () => {
  let app: NestExpressApplication;
  let db: Db;
  let owner: Awaited<ReturnType<typeof logIn>>;

  beforeEach(async () => {
    const ai = new FakeAi();
    ai.answer = ['হ্যাঁ'];
    app = await createTestApp({ ai });
    db = app.get<Db>(DB);
    await clearDatabase(db);
    await seedDefaultBot(db);
    owner = await logIn(app);
  });

  afterEach(() => app.close());

  const bot = `/api/bots/${DEFAULT_BOT_ID}`;
  const chatFrom = (origin?: string, ip = '203.0.113.1') => {
    const call = request(app.getHttpServer())
      .post('/api/chat-stream')
      .set('X-Forwarded-For', ip)
      .send({ botId: DEFAULT_BOT_ID, message: 'দাম কত?' });
    return origin ? call.set('Origin', origin) : call;
  };
  const loadFrom = (origin: string) =>
    request(app.getHttpServer()).get(`${bot}/public`).set('Origin', origin);
  const sites = async () =>
    botSiteSchema
      .array()
      .parse((await owner.get(`${bot}/sites`).expect(200)).body);

  it('counts messages for each website, but not the test chat', async () => {
    await chatFrom('https://shop.test').expect(200);
    await chatFrom('https://shop.test:8443').expect(200);
    await chatFrom('https://copy.test').expect(200);
    await chatFrom().expect(200);
    await chatFrom(dashboard).expect(200);
    const list = await sites();
    expect(
      list
        .map(({ host, messages }) => [host, messages] as const)
        .toSorted(([a], [b]) => a.localeCompare(b)),
    ).toEqual([
      ['', 1],
      ['copy.test', 1],
      ['shop.test', 2],
    ]);
    expect(list.every((site) => site.refusedAt === null)).toBe(true);
  });

  it('notes the websites that the list stopped, once a minute', async () => {
    await owner
      .patch(bot)
      .send({ allowedSites: ['shop.test'] })
      .expect(200);
    await loadFrom('https://copy.test').expect(403);
    await loadFrom('https://copy.test').expect(403);
    await chatFrom('https://copy.test').expect(403);
    await chatFrom('https://shop.test').expect(200);
    const list = await sites();
    expect(list.map((s) => [s.host, s.messages, s.refusedAt !== null])).toEqual(
      expect.arrayContaining([
        ['copy.test', 0, true],
        ['shop.test', 1, false],
      ]),
    );
    expect(list).toHaveLength(2);
  });

  it('keeps at most 200 websites for one bot', async () => {
    await db.insert(botSites).values(
      Array.from({ length: 200 }, (_, i) => ({
        botId: DEFAULT_BOT_ID,
        host: `site${i}.test`,
        messages: 1,
      })),
    );
    await chatFrom('https://one-more.test').expect(200);
    await chatFrom('https://site5.test', '203.0.113.2').expect(200);
    const list = await sites();
    expect(list).toHaveLength(200);
    expect(list.find((s) => s.host === 'site5.test')?.messages).toBe(2);
  });

  it("shows the websites only to the bot's owner", async () => {
    const stranger = await logIn(app, 'stranger@shop.test');
    await stranger.get(`${bot}/sites`).expect(404);
    await request(app.getHttpServer()).get(`${bot}/sites`).expect(401);
  });
});
