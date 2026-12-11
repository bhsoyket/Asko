import { DEFAULT_BOT_ID } from '@asko/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../test/create-test-app.js';
import { clearDatabase, logIn, origin } from '../../test/log-in.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { bots, sessions, sources, users } from '../db/schema.js';
import { seedDefaultBot } from '../db/seed.js';
import { AuthService } from './auth.service.js';

const account = { email: 'owner@shop.test', password: 'পাসওয়ার্ড ১২৩' };
const DAY = 24 * 60 * 60 * 1000;

describe('accounts', () => {
  let app: NestExpressApplication;
  let db: Db;

  beforeEach(async () => {
    app = await createTestApp();
    db = app.get<Db>(DB);
    await clearDatabase(db);
    await seedDefaultBot(db);
  });

  afterEach(() => app.close());

  const api = () => request(app.getHttpServer());
  const post = (path: string, body: object = {}) =>
    api().post(`/api/auth/${path}`).send(body);
  const cookieOf = (res: request.Response): string =>
    res.headers['set-cookie']?.[0] ?? '';
  const sessionOf = async (cookie: string) =>
    (await api().get('/api/auth/session').set('Cookie', cookie)).body;

  it('signs up, stays logged in and logs out', async () => {
    const res = await post('signup', {
      ...account,
      email: ' Owner@Shop.test ',
    }).expect(201);
    expect(res.body.user.email).toBe('owner@shop.test');
    const cookie = cookieOf(res);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(await sessionOf(cookie)).toEqual(res.body);

    await api().post('/api/auth/logout').set('Cookie', cookie).expect(204);
    // The session is gone on the server, not only in the browser.
    expect(await sessionOf(cookie)).toEqual({ user: null });
  });

  it('asks for https when the API has it', async () => {
    const secure = await createTestApp({
      env: { API_PUBLIC_URL: 'https://api.test' },
    });
    const res = await request(secure.getHttpServer())
      .post('/api/auth/signup')
      .send(account);
    expect(cookieOf(res)).toContain('Secure');
    await secure.close();
  });

  it('stores neither the password nor the token', async () => {
    const res = await post('signup', account);
    const stored = JSON.stringify([
      await db.select().from(users),
      await db.select().from(sessions),
    ]);
    expect(stored).not.toContain(account.password);
    expect(stored).not.toContain(
      /asko_session=([^;]+)/.exec(cookieOf(res))![1],
    );
  });

  it('logs in with the right password only', async () => {
    await post('signup', account);
    await post('login', { ...account, email: 'OWNER@shop.test' }).expect(200);
    const wrong = await post('login', { ...account, password: 'wrong' });
    const unknown = await post('login', { ...account, email: 'x@shop.test' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
    expect(wrong.headers['set-cookie']).toBeUndefined();
  });

  it('refuses a second account with the same email', async () => {
    await post('signup', account).expect(201);
    await post('signup', { ...account, email: 'OWNER@shop.test' }).expect(409);
    expect(await db.select().from(users)).toHaveLength(1);
  });

  it.each([
    ['a short password', { ...account, password: 'short' }],
    ['a bad email', { ...account, email: 'owner' }],
    ['an unknown field', { ...account, id: DEFAULT_BOT_ID }],
  ])('refuses %s', async (_name, body) => {
    await post('signup', body).expect(400);
  });

  it('stops guessing after 10 tries, for that account only', async () => {
    await post('signup', account);
    await post('signup', { ...account, email: 'other@shop.test' });
    for (let i = 0; i < 10; i++) {
      await post('login', { ...account, password: 'wrong' }).expect(401);
    }
    await post('login', account).expect(429);
    await post('login', { ...account, email: 'other@shop.test' }).expect(200);
  });

  it('gives the default bot to the first account, and others a new one', async () => {
    const first = await logIn(app);
    const second = await logIn(app, 'second@shop.test');
    const mine = (await first.get('/api/bots').expect(200)).body;
    const theirs = (await second.get('/api/bots').expect(200)).body;
    expect(mine).toMatchObject([{ id: DEFAULT_BOT_ID }]);
    expect(theirs).toHaveLength(1);
    expect(theirs[0].id).not.toBe(DEFAULT_BOT_ID);
  });

  it('ends a session after 30 days, or extends it while it is used', async () => {
    const cookie = cookieOf(await post('signup', account));
    const expires = (days: number) =>
      db.update(sessions).set({ expiresAt: new Date(Date.now() + days * DAY) });

    await expires(10);
    const res = await api().get('/api/bots').set('Cookie', cookie).expect(200);
    expect(cookieOf(res)).toContain('asko_session=');
    const [row] = await db.select().from(sessions);
    expect(row!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * DAY);

    await expires(-1);
    await api().get('/api/bots').set('Cookie', cookie).expect(401);
  });

  it('logs out everywhere when the password is changed', async () => {
    const cookie = cookieOf(await post('signup', account));
    const auth = app.get(AuthService);
    expect(await auth.setPassword(account.email, 'another one')).toBe(true);
    expect(await auth.setPassword('x@shop.test', 'another one')).toBe(false);
    expect(await sessionOf(cookie)).toEqual({ user: null });
    await post('login', account).expect(401);
    await post('login', { ...account, password: 'another one' }).expect(200);
  });

  describe('who may do what', () => {
    const bot = `/api/bots/${DEFAULT_BOT_ID}`;
    let sourceId: string;
    const routes = (): [
      method: 'get' | 'post' | 'put' | 'patch' | 'delete',
      path: string,
    ][] => [
      ['get', bot],
      ['patch', bot],
      ['delete', bot],
      ['get', `${bot}/sources`],
      ['post', `${bot}/sources/files`],
      ['post', `${bot}/sources/text`],
      ['post', `${bot}/sources/url`],
      ['post', `${bot}/sources/${sourceId}/refresh`],
      ['put', `${bot}/sources/${sourceId}/file`],
      ['delete', `${bot}/sources/${sourceId}`],
    ];

    beforeEach(async () => {
      const [source] = await db
        .insert(sources)
        .values({
          botId: DEFAULT_BOT_ID,
          fileName: 'prices.csv',
          sourceType: 'csv',
          storageKey: 'test',
          status: 'ready',
        })
        .returning();
      sourceId = source!.id;
    });

    it('needs a login for everything in the dashboard', async () => {
      for (const [method, path] of [
        ['get', '/api/bots'] as const,
        ['post', '/api/bots'] as const,
        ...routes(),
      ]) {
        const client = api();
        const res = await client[method](path).set(
          'Cookie',
          'asko_session=invented',
        );
        expect([path, res.status]).toEqual([path, 401]);
      }
    });

    it("hides another owner's bot completely", async () => {
      await logIn(app);
      const stranger = await logIn(app, 'stranger@shop.test');
      for (const [method, path] of routes()) {
        const res = await stranger[method](path).send(
          method === 'patch' ? { name: 'Mine now' } : undefined,
        );
        expect([path, res.status]).toEqual([path, 404]);
      }
      const [row] = await db
        .select()
        .from(bots)
        .where(eq(bots.id, DEFAULT_BOT_ID));
      expect(row!.name).toBe('Asko Assistant');
      expect(await db.select().from(sources)).toHaveLength(1);
    });

    it('does not let a bot of my own open a source of another bot', async () => {
      await logIn(app);
      const stranger = await logIn(app, 'stranger@shop.test');
      const [own] = (await stranger.get('/api/bots')).body;
      await stranger
        .delete(`/api/bots/${own.id}/sources/${sourceId}`)
        .expect(404);
      expect(await db.select().from(sources)).toHaveLength(1);
    });

    it('keeps the widget open to visitors', async () => {
      await api().get(`${bot}/public`).expect(200);
      await api().get('/api/health').expect(200);
      await api()
        .post('/api/chat-stream')
        .set('Origin', 'http://customer-shop.test')
        .send({ botId: DEFAULT_BOT_ID, message: 'দাম কত?', history: [] })
        .expect(200);
    });

    it('refuses changes that come from another website', async () => {
      const owner = await logIn(app);
      const rename = (from: string) =>
        owner.patch(bot).set('Origin', from).send({ name: 'New' });
      await rename('http://evil.test').expect(403);
      await rename('null').expect(403);
      const res = await rename(origin).expect(200);
      expect(res.headers['access-control-allow-origin']).toBe(origin);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });
  });
});
