import {
  allowedSitesSchema,
  DEFAULT_BOT_ID,
  isAllowedSite,
} from '@asko/shared';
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
import { seedDefaultBot } from '../db/seed.js';

describe('websites of a bot', () => {
  it('turns what the owner types into host names', () => {
    expect(
      allowedSitesSchema.parse([
        'https://www.Shop.com/about?x=1',
        'shop.com',
        ' rahim-fashion.com.bd ',
        'http://localhost:5500',
        'shop.com',
      ]),
    ).toEqual([
      'www.shop.com',
      'shop.com',
      'rahim-fashion.com.bd',
      'localhost',
    ]);
    for (const wrong of ['shop', 'ftp://shop.com', 'not a site', '']) {
      expect(allowedSitesSchema.safeParse([wrong]).success).toBe(false);
    }
  });

  it('allows a listed site and its subdomains, nothing that only looks alike', () => {
    const sites = ['shop.com'];
    expect(isAllowedSite(sites, 'https://shop.com')).toBe(true);
    expect(isAllowedSite(sites, 'https://www.shop.com')).toBe(true);
    expect(isAllowedSite(sites, 'http://shop.com:8080')).toBe(true);
    expect(isAllowedSite(sites, 'https://evilshop.com')).toBe(false);
    expect(isAllowedSite(sites, 'https://shop.com.evil.test')).toBe(false);
    expect(isAllowedSite(sites, 'null')).toBe(false);
    expect(isAllowedSite([], 'https://anything.test')).toBe(true);
  });
});

describe('a bot with a list of websites', () => {
  let app: NestExpressApplication;
  let owner: Awaited<ReturnType<typeof logIn>>;

  beforeEach(async () => {
    const ai = new FakeAi();
    ai.answer = ['হ্যাঁ'];
    app = await createTestApp({ ai });
    const db = app.get<Db>(DB);
    await clearDatabase(db);
    await seedDefaultBot(db);
    owner = await logIn(app);
  });

  afterEach(() => app.close());

  const bot = `/api/bots/${DEFAULT_BOT_ID}`;
  const fromSite = (origin?: string) => {
    const http = request(app.getHttpServer());
    const calls = {
      info: http.get(`${bot}/public`),
      chat: http
        .post('/api/chat-stream')
        .send({ botId: DEFAULT_BOT_ID, message: 'দাম কত?' }),
      voice: http.post('/api/transcribe').send({
        botId: DEFAULT_BOT_ID,
        audio: Buffer.concat([
          Buffer.from('OggS'),
          Buffer.alloc(24),
          Buffer.from('OpusHead'),
          Buffer.alloc(100),
        ]).toString('base64'),
      }),
    };
    if (origin)
      for (const call of Object.values(calls)) call.set('Origin', origin);
    return Promise.all(Object.values(calls)).then((all) =>
      all.map((res) => res.status),
    );
  };

  it('works everywhere while the list is empty', async () => {
    expect(await fromSite('https://anything.test')).toEqual([200, 200, 200]);
    expect(await fromSite()).toEqual([200, 200, 200]);
  });

  it('answers only on the listed websites, the dashboard and the demo', async () => {
    const res = await owner
      .patch(bot)
      .send({ allowedSites: ['https://www.shop.com/', 'shop.com'] })
      .expect(200);
    expect(res.body.allowedSites).toEqual(['www.shop.com', 'shop.com']);

    expect(await fromSite('https://shop.com')).toEqual([200, 200, 200]);
    expect(await fromSite('https://blog.shop.com')).toEqual([200, 200, 200]);
    expect(await fromSite(dashboard)).toEqual([200, 200, 200]);
    expect(await fromSite('https://copy-of-shop.test')).toEqual([
      403, 403, 403,
    ]);
    // Without the name of a page, as from a script outside a browser.
    expect(await fromSite()).toEqual([403, 403, 403]);

    const refused = await request(app.getHttpServer())
      .get(`${bot}/public`)
      .set('Origin', 'https://copy-of-shop.test');
    expect(refused.body.message).toContain('Bot settings');
    // A chat and a recording on each of the three allowed pages. What was refused
    // costs the shop nothing.
    expect((await owner.get('/api/usage')).body.messages.used).toBe(6);
  });

  it('can be emptied again, and refuses what is not a website', async () => {
    await owner
      .patch(bot)
      .send({ allowedSites: ['shop.com'] })
      .expect(200);
    await owner
      .patch(bot)
      .send({ allowedSites: ['not a site'] })
      .expect(400);
    await owner.patch(bot).send({ allowedSites: [] }).expect(200);
    expect(await fromSite('https://anything.test')).toEqual([200, 200, 200]);
  });
});
