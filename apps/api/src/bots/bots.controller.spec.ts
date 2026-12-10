import { botSchema, DEFAULT_BOT_ID } from '@asko/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../test/create-test-app.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { bots } from '../db/schema.js';
import { seedDefaultBot } from '../db/seed.js';

const url = `/api/bots/${DEFAULT_BOT_ID}`;

describe('bots API', () => {
  let app: INestApplication;
  let db: Db;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Db>(DB);
  });

  beforeEach(async () => {
    await db.delete(bots);
    await seedDefaultBot(db);
  });

  afterAll(() => app.close());

  it('returns the seeded bot', async () => {
    const res = await request(app.getHttpServer()).get(url).expect(200);
    const bot = botSchema.parse(res.body);
    expect(bot.name).toBe('Asko Assistant');
    expect(bot.welcomeMessage).toContain('হ্যালো');
  });

  it('updates only the given fields', async () => {
    const server = app.getHttpServer();
    await request(server).patch(url).send({ name: 'দোকান বট' }).expect(200);
    const res = await request(server).get(url);
    expect(res.body).toMatchObject({
      name: 'দোকান বট',
      themeColor: '#2563EB',
    });
  });

  it('keeps edited settings when the seed runs again', async () => {
    const server = app.getHttpServer();
    await request(server).patch(url).send({ name: 'Edited' });
    await seedDefaultBot(db);
    const res = await request(server).get(url);
    expect(res.body.name).toBe('Edited');
  });

  it.each([
    ['an empty body', {}],
    ['a CSS injection', { themeColor: 'red;}body{display:none' }],
    ['an unknown field', { ownerId: DEFAULT_BOT_ID }],
  ])('rejects %s', async (_name, body) => {
    await request(app.getHttpServer()).patch(url).send(body).expect(400);
  });

  it('answers 400 for a malformed id and 404 for an unknown one', async () => {
    const server = app.getHttpServer();
    await request(server).get('/api/bots/nope').expect(400);
    await request(server).get(`/api/bots/${crypto.randomUUID()}`).expect(404);
  });

  it('exposes public settings to any site, without the system prompt', async () => {
    const res = await request(app.getHttpServer())
      .get(`${url}/public`)
      .set('Origin', 'http://customer-shop.test')
      .expect(200);
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(Object.keys(res.body).toSorted()).toEqual([
      'id',
      'name',
      'themeColor',
      'welcomeMessage',
    ]);
  });
});
