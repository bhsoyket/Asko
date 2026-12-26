import { DEFAULT_BOT_ID, voiceSessionSchema } from '@asko/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../test/create-test-app.js';
import { FakeAi } from '../../test/fake-ai.js';
import { clearDatabase } from '../../test/log-in.js';
import { testEnv } from '../../test/test-env.js';
import { RateLimitError } from '../ai/retry.js';
import { createDb, type Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { bots, knowledgeChunks, sources } from '../db/schema.js';
import { seedDefaultBot } from '../db/seed.js';
import { CallTokens } from './call-tokens.js';
import { SEARCH_TOOL } from './voice-prompt.js';

describe('voice calls', () => {
  let app: NestExpressApplication;
  let db: Db;
  let ai: FakeAi;

  beforeEach(async () => {
    const setup = createDb(testEnv.DATABASE_URL);
    await clearDatabase(setup);
    await seedDefaultBot(setup);
    await setup.close();
    ai = new FakeAi();
    app = await createTestApp({ ai });
    db = app.get<Db>(DB);
  });

  afterEach(() => app.close());

  const post = (path: string, body: object) =>
    request(app.getHttpServer())
      .post(`/api/voice/${path}`)
      .set('Origin', 'http://shop.test')
      .send(body);

  async function startCall(botId = DEFAULT_BOT_ID) {
    const res = await post('session', { botId }).expect(200);
    return voiceSessionSchema.parse(res.body);
  }

  async function addChunk(botId: string, content: string) {
    const [source] = await db
      .insert(sources)
      .values({ botId, fileName: 'f', sourceType: 'text', storageKey: 'f' })
      .returning();
    await db.insert(knowledgeChunks).values({
      botId,
      sourceId: source!.id,
      content,
      images: [{ url: 'http://api.test/api/images/x', caption: 'ছবি' }],
      embedding: await ai.embedQuery(''),
      embeddingModel: testEnv.GEMINI_EMBEDDING_MODEL,
    });
    ai.queries = [];
  }

  it('gives any site a token for one call, with the rules locked in it', async () => {
    await db
      .update(bots)
      .set({ systemPrompt: 'Be brief.', welcomeMessage: 'আসসালামু আলাইকুম!' })
      .where(eq(bots.id, DEFAULT_BOT_ID));
    const res = await post('session', { botId: DEFAULT_BOT_ID }).expect(200);
    expect(res.headers['access-control-allow-origin']).toBe('*');

    const call = voiceSessionSchema.parse(res.body);
    expect(call).toMatchObject({
      liveToken: 'auth_tokens/test-1',
      model: 'test-live',
    });
    const minutes = (Date.parse(call.endsAt) - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(9);
    expect(minutes).toBeLessThanOrEqual(10);

    const [locked] = ai.liveCalls;
    expect(locked?.endsAt.toISOString()).toBe(call.endsAt);
    expect(locked?.tools.map((t) => t.name)).toEqual([
      SEARCH_TOOL,
      'note_missing_info',
      'start_order',
      'start_booking',
      'contact_person',
      'check_status',
    ]);
    expect(locked?.voice).toBe('Kore');
    expect(locked?.system).toContain('Be brief.');
    expect(locked?.system).toContain('in Bangla');
  });

  it('calls an example bot with the settings a visitor tries', async () => {
    await post('session', {
      botId: DEFAULT_BOT_ID,
      preview: { voice: 'Puck' },
    }).expect(200);
    const [locked] = ai.liveCalls;
    expect(locked?.voice).toBe('Puck');

    await post('session', {
      botId: DEFAULT_BOT_ID,
      preview: { systemPrompt: 'Talk like a pirate.' },
    }).expect(400);

    const [other] = await db.insert(bots).values({}).returning();
    await post('session', {
      botId: other!.id,
      preview: { voice: 'Puck' },
    }).expect(403);
  });

  it("searches this bot's documents during the call, and only them", async () => {
    const [other] = await db.insert(bots).values({}).returning();
    await addChunk(DEFAULT_BOT_ID, 'Peshawari Chappal: 2450 BDT');
    await addChunk(other!.id, 'other shop secret');
    const { callToken } = await startCall();

    const res = await post('search', {
      callToken,
      query: 'পেশোয়ারি চপ্পল',
    }).expect(200);
    expect(res.headers['access-control-allow-origin']).toBe('*');
    // Pictures are no use on a call.
    // Each price comes with its words, so that it is said right.
    expect(res.body).toEqual({
      results: ['Peshawari Chappal: 2450 BDT (দুই হাজার চারশো পঞ্চাশ)'],
    });
    expect(ai.queries).toHaveLength(1);
  });

  it('refuses a search without a real call', async () => {
    const { callToken } = await startCall();
    const [botId, endsAt, signature] = callToken.split('.');
    const [other] = await db.insert(bots).values({}).returning();
    const forged = [
      `${other!.id}.${endsAt}.${signature}`,
      `${botId}.${Number(endsAt) + 60_000}.${signature}`,
      `${botId}.${endsAt}`,
      'nonsense',
    ];
    for (const token of forged) {
      await post('search', { callToken: token, query: 'দাম' }).expect(401);
    }
    await post('search', { callToken, query: ' ' }).expect(400);
    expect(ai.queries).toEqual([]);
  });

  it('refuses unknown bots and sites the owner did not allow', async () => {
    await post('session', { botId: crypto.randomUUID() }).expect(404);
    const { callToken } = await startCall();
    await db
      .update(bots)
      .set({ allowedSites: ['other.test'] })
      .where(eq(bots.id, DEFAULT_BOT_ID));
    await post('session', { botId: DEFAULT_BOT_ID }).expect(403);
    await post('search', { callToken, query: 'দাম' }).expect(403);
  });

  it('says when the AI is busy', async () => {
    ai.failure = new RateLimitError('quota details');
    const res = await post('session', { botId: DEFAULT_BOT_ID }).expect(503);
    expect(res.body.message).toMatch(/busy/);
  });
});

describe('call tokens', () => {
  it('end with the call', () => {
    const tokens = new CallTokens();
    const endsAt = new Date(Date.now() + 60_000);
    const token = tokens.issue(DEFAULT_BOT_ID, endsAt);
    expect(tokens.botOf(token)).toBe(DEFAULT_BOT_ID);
    expect(() => tokens.botOf(token, endsAt.getTime())).toThrow(/ended/);
    // A restart makes a new key.
    expect(() => new CallTokens().botOf(token)).toThrow(/ended/);
  });
});
