import { botSchema, botSummarySchema, DEFAULT_BOT_ID } from '@asko/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../test/create-test-app.js';
import { clearDatabase, logIn } from '../../test/log-in.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { bots, sources } from '../db/schema.js';
import { seedDefaultBot } from '../db/seed.js';
import { storageKey } from '../storage/keys.js';
import { StorageService } from '../storage/storage.service.js';

const url = `/api/bots/${DEFAULT_BOT_ID}`;

describe('bots API', () => {
  let app: INestApplication;
  let db: Db;
  let owner: Awaited<ReturnType<typeof logIn>>;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Db>(DB);
  });

  beforeEach(async () => {
    await clearDatabase(db);
    await seedDefaultBot(db);
    owner = await logIn(app);
  });

  afterAll(() => app.close());

  async function addSource(botId: string, name: string): Promise<string> {
    const key = storageKey(botId, 'files');
    await app.get(StorageService).put(botId, key, Buffer.from(name));
    await db.insert(sources).values({
      botId,
      fileName: `${name}.txt`,
      sourceType: 'text',
      storageKey: key,
      status: 'ready',
    });
    return key;
  }

  it('returns the seeded bot', async () => {
    const res = await owner.get(url).expect(200);
    const bot = botSchema.parse(res.body);
    expect(bot.name).toBe('Asko Assistant');
    expect(bot.welcomeMessage).toContain('হ্যালো');
  });

  it('updates only the given fields', async () => {
    await owner.patch(url).send({ name: 'দোকান বট' }).expect(200);
    const res = await owner.get(url);
    expect(res.body).toMatchObject({
      name: 'দোকান বট',
      themeColor: '#2563EB',
    });
  });

  it('keeps edited settings when the seed runs again', async () => {
    await owner.patch(url).send({ name: 'Edited' });
    await seedDefaultBot(db);
    const res = await owner.get(url);
    expect(res.body.name).toBe('Edited');
  });

  it('creates a bot and lists it with its number of sources', async () => {
    const created = await owner
      .post('/api/bots')
      .send({ name: '  দ্বিতীয় দোকান ' })
      .expect(201);
    const { id } = botSchema.parse(created.body);
    await addSource(id, 'one');
    await addSource(id, 'two');

    const list = async (client: typeof owner) =>
      botSummarySchema
        .array()
        .parse((await client.get('/api/bots')).body)
        .map((bot) => [bot.name, bot.sourceCount]);
    expect(await list(owner)).toEqual([
      ['Asko Assistant', 0],
      ['দ্বিতীয় দোকান', 2],
    ]);
    const other = await logIn(app, 'other@shop.test');
    expect(await list(other)).toEqual([['Asko Assistant', 0]]);
    await owner.post('/api/bots').send({ name: ' ' }).expect(400);
  });

  it('stops at the number of bots an account may have', async () => {
    const add = () => owner.post('/api/bots').send({ name: 'Shop' });
    const statuses = (await Promise.all([add(), add(), add()])).map(
      (res) => res.status,
    );
    expect(statuses.toSorted((a, b) => a - b)).toEqual([201, 201, 409]);
    expect((await add()).body.message).toContain('up to 3 bots');
  });

  it('deletes a bot with its sources and files, and no other bot', async () => {
    const created = await owner.post('/api/bots').send({ name: 'Old shop' });
    const oldKey = await addSource(created.body.id, 'old');
    const keptKey = await addSource(DEFAULT_BOT_ID, 'kept');

    await owner.delete(`/api/bots/${created.body.id}`).expect(204);

    expect(await db.select({ id: bots.id }).from(bots)).toEqual([
      { id: DEFAULT_BOT_ID },
    ]);
    expect(await db.select().from(sources)).toHaveLength(1);
    const storage = app.get(StorageService);
    expect(await storage.find(created.body.id, oldKey)).toBeUndefined();
    expect(await storage.find(DEFAULT_BOT_ID, keptKey)).toBeDefined();
  });

  it('does not bring a deleted default bot back for the next account', async () => {
    await owner.delete(url).expect(204);
    await seedDefaultBot(db);
    expect(await db.select().from(bots)).toEqual([]);
  });

  it.each([
    ['an empty body', {}],
    ['a CSS injection', { themeColor: 'red;}body{display:none' }],
    ['an unknown field', { ownerId: DEFAULT_BOT_ID }],
  ])('rejects %s', async (_name, body) => {
    await owner.patch(url).send(body).expect(400);
  });

  it('answers 400 for a malformed id and 404 for an unknown one', async () => {
    await owner.get('/api/bots/nope').expect(400);
    await owner.get(`/api/bots/${crypto.randomUUID()}`).expect(404);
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
