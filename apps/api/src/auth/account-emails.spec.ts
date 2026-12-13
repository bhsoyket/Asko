import { DEFAULT_BOT_ID } from '@asko/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../../test/create-test-app.js';
import { FakeAi } from '../../test/fake-ai.js';
import { FakeMail } from '../../test/fake-mail.js';
import { clearDatabase } from '../../test/log-in.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { emailTokens } from '../db/schema.js';
import { seedDefaultBot } from '../db/seed.js';

const account = { email: 'owner@shop.test', password: 'first password' };

describe('emails of an account', () => {
  let app: NestExpressApplication;
  let db: Db;
  let mail: FakeMail;

  beforeEach(async () => {
    mail = new FakeMail();
    const ai = new FakeAi();
    ai.answer = ['হ্যাঁ'];
    app = await createTestApp({ mail, ai });
    db = app.get<Db>(DB);
    await clearDatabase(db);
    await seedDefaultBot(db);
  });

  afterEach(() => app.close());

  const post = (path: string, body: object = {}, cookie = '') =>
    request(app.getHttpServer())
      .post(`/api/${path}`)
      .set('Cookie', cookie)
      .send(body);
  const chat = () =>
    post('chat-stream', { botId: DEFAULT_BOT_ID, message: 'দাম কত?' });
  const signUp = async () => {
    const res = await post('auth/signup', account).expect(201);
    return { cookie: res.headers['set-cookie']![0]!, user: res.body.user };
  };
  /** Waits for the next email and returns the secret from its link. */
  const tokenFrom = async (index: number, path: string): Promise<string> => {
    await vi.waitFor(() => expect(mail.sent.length).toBeGreaterThan(index));
    const { to, text, html } = mail.sent[index]!;
    expect(to).toBe(account.email);
    const link = new RegExp(`http://web\\.test${path}#([\\w-]{43})`);
    expect(html).toMatch(link);
    return link.exec(text)![1]!;
  };
  const makeOld = () =>
    db.update(emailTokens).set({ expiresAt: new Date(Date.now() - 1) });

  it('keeps bots quiet until the email is confirmed', async () => {
    const { cookie, user } = await signUp();
    expect(user.emailVerified).toBe(false);
    const addText = () =>
      post(
        `bots/${DEFAULT_BOT_ID}/sources/text`,
        { title: 'a', text: 'b' },
        cookie,
      );
    await chat().expect(403);
    expect((await addText().expect(403)).body.message).toContain('Confirm');

    const token = await tokenFrom(0, '/verify-email');
    await post('auth/verify-email', { token }).expect(204);

    await chat().expect(200);
    await addText().expect(202);
    const session = await request(app.getHttpServer())
      .get('/api/auth/session')
      .set('Cookie', cookie);
    expect(session.body.user.emailVerified).toBe(true);
    // It works once.
    await post('auth/verify-email', { token }).expect(400);
  });

  it('lets a new account work at once when confirming is turned off', async () => {
    await app.close();
    app = await createTestApp({
      mail,
      ai: Object.assign(new FakeAi(), { answer: ['হ্যাঁ'] }),
      env: { REQUIRE_EMAIL_VERIFICATION: false },
    });
    db = app.get<Db>(DB);
    await clearDatabase(db);
    await seedDefaultBot(db);

    const { cookie, user } = await signUp();
    expect(user.emailVerified).toBe(true);
    await chat().expect(200);
    await post(
      `bots/${DEFAULT_BOT_ID}/sources/text`,
      { title: 'a', text: 'b' },
      cookie,
    ).expect(202);
    await post('auth/resend-verification', {}, cookie).expect(204);
    expect(mail.sent).toHaveLength(0);
  });

  it('sends the confirmation again, but not after it was used', async () => {
    const { cookie } = await signUp();
    await tokenFrom(0, '/verify-email');
    await makeOld();
    await post('auth/resend-verification', {}, cookie).expect(204);
    const token = await tokenFrom(1, '/verify-email');
    await post('auth/verify-email', { token }).expect(204);
    await post('auth/resend-verification', {}, cookie).expect(204);
    expect(mail.sent).toHaveLength(2);
    await post('auth/resend-verification').expect(401);
  });

  it('creates the account also when the email cannot be sent', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mail.failure = new Error('Resend is down');
    const { cookie } = await signUp();
    await post('auth/resend-verification', {}, cookie).expect(502);
  });

  it('resets a password, logs out everywhere and confirms the email', async () => {
    const { cookie } = await signUp();
    await tokenFrom(0, '/verify-email');
    await post('auth/forgot-password', { email: account.email }).expect(204);
    const token = await tokenFrom(1, '/reset-password');
    const password = 'second password';
    await post('auth/reset-password', { token, password: 'short' }).expect(400);

    const res = await post('auth/reset-password', { token, password });
    expect(res.status).toBe(200);
    expect(res.body.user.emailVerified).toBe(true);
    expect(res.headers['set-cookie']![0]).toContain('asko_session=');

    const old = await request(app.getHttpServer())
      .get('/api/auth/session')
      .set('Cookie', cookie);
    expect(old.body).toEqual({ user: null });
    await post('auth/login', account).expect(401);
    await post('auth/login', { ...account, password }).expect(200);
    await post('auth/reset-password', { token, password }).expect(400);
    // The other link of this account is gone too.
    expect(await db.select().from(emailTokens)).toEqual([]);
  });

  it('refuses a link that is old, invented or meant for something else', async () => {
    await signUp();
    const verify = await tokenFrom(0, '/verify-email');
    const reset = (token: string) =>
      post('auth/reset-password', { token, password: 'second password' });
    await reset(verify).expect(400);
    await reset('A'.repeat(43)).expect(400);
    await reset("' or 1=1 --").expect(400);
    await post('auth/forgot-password', { email: account.email });
    const token = await tokenFrom(1, '/reset-password');
    await post('auth/verify-email', { token }).expect(400);
    await makeOld();
    await reset(token).expect(400);
    await post('auth/login', account).expect(200);
  });

  it('does not tell who has an account', async () => {
    await signUp();
    await tokenFrom(0, '/verify-email');
    const ask = (email: string) => post('auth/forgot-password', { email });
    const unknown = await ask('nobody@shop.test').expect(204);
    const known = await ask(account.email).expect(204);
    expect(unknown.text).toBe(known.text);
    await tokenFrom(1, '/reset-password');
    expect(mail.sent).toHaveLength(2);
  });

  it('sends only a few emails to one address', async () => {
    const ask = () => post('auth/forgot-password', { email: 'a@shop.test' });
    for (let i = 0; i < 5; i++) await ask().expect(204);
    await ask().expect(429);
  });

  it('stores no secret that works in a link', async () => {
    await signUp();
    const token = await tokenFrom(0, '/verify-email');
    expect(JSON.stringify(await db.select().from(emailTokens))).not.toContain(
      token,
    );
  });
});
