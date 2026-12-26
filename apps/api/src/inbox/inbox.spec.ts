import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  type ChatEvent,
  chatEventSchema,
  conversationPageSchema,
  DEFAULT_BOT_ID,
  insightsSchema,
  leadSchema,
  storedMessageSchema,
  voiceSessionSchema,
} from '@asko/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../test/create-test-app.js';
import { FakeAi } from '../../test/fake-ai.js';
import { FakeMail } from '../../test/fake-mail.js';
import {
  clearDatabase,
  logIn,
  origin as dashboard,
} from '../../test/log-in.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { bots, conversations, messages } from '../db/schema.js';
import { seedDefaultBot } from '../db/seed.js';
import { signature } from './owner-api.js';

const shop = 'http://shop.test';

describe('conversations, orders and tools', () => {
  let app: NestExpressApplication;
  let db: Db;
  let ai: FakeAi;
  let mail: FakeMail;
  let owner: Awaited<ReturnType<typeof logIn>>;

  async function start(env = {}) {
    ai = new FakeAi();
    ai.answer = ['ঠিক আছে।'];
    mail = new FakeMail();
    app = await createTestApp({ ai, mail, env });
    db = app.get<Db>(DB);
    await clearDatabase(db);
    await seedDefaultBot(db);
    owner = await logIn(app);
  }

  beforeEach(() => start());
  afterEach(() => app.close());

  async function chat(body: object, from: string = shop): Promise<ChatEvent[]> {
    const res = await request(app.getHttpServer())
      .post('/api/chat-stream')
      .set('Origin', from)
      .send({ botId: DEFAULT_BOT_ID, message: 'দাম কত?', ...body })
      .expect(200);
    return res.text
      .split('\n\n')
      .filter(Boolean)
      .map((block) =>
        chatEventSchema.parse(JSON.parse(block.split('\ndata: ')[1]!)),
      );
  }

  const conversationOf = (id: string) =>
    db.select().from(messages).where(eq(messages.conversationId, id));

  it('keeps the chat with its answer, and lets only its visitor rate the answer', async () => {
    const id = crypto.randomUUID();
    const events = await chat({ conversationId: id });
    const saved = events.find((e) => e.type === 'saved');
    expect(saved).toBeDefined();
    expect(events.at(-1)).toEqual({ type: 'done' });
    expect(
      (await conversationOf(id)).map(({ role, content }) => [role, content]),
    ).toEqual([
      ['user', 'দাম কত?'],
      ['assistant', 'ঠিক আছে।'],
    ]);

    const messageId = saved?.type === 'saved' ? saved.id : 0;
    const rate = (conversationId: string, value: number) =>
      request(app.getHttpServer())
        .post('/api/feedback')
        .send({ conversationId, messageId, value });
    await rate(crypto.randomUUID(), -1).expect(404);
    await rate(id, -1).expect(204);
    expect((await conversationOf(id))[1]?.feedback).toBe(-1);
    await rate(id, 0).expect(204);
    expect((await conversationOf(id))[1]?.feedback).toBeNull();

    // A chat without an id is not kept.
    expect((await chat({})).some((e) => e.type === 'saved')).toBe(false);
  });

  it("never adds to another bot's conversation", async () => {
    const [other] = await db.insert(bots).values({}).returning();
    const id = crypto.randomUUID();
    await db.insert(conversations).values({ id, botId: other!.id });
    const events = await chat({ conversationId: id });
    expect(events.some((e) => e.type === 'saved')).toBe(false);
    expect(await conversationOf(id)).toEqual([]);
  });

  it('shows the order form when the customer wants to buy', async () => {
    ai.toolCalls = [
      {
        name: 'start_order',
        args: { product: 'Peshawari Chappal', quantity: 2 },
      },
    ];
    const events = await chat({ message: 'দুইটা নেব' });
    expect(events).toContainEqual({
      type: 'action',
      action: { kind: 'order', product: 'Peshawari Chappal', quantity: 2 },
    });
    expect(JSON.stringify(ai.toolResults)).toMatch(/order form/);
    // Stock needs the shop's system, which is not connected. Codes made here do not.
    expect(ai.tools?.declarations.map((d) => d.name)).toEqual([
      'note_missing_info',
      'start_order',
      'start_booking',
      'contact_person',
      'check_status',
    ]);
  });

  it('gives the WhatsApp number, or promises that someone will call', async () => {
    ai.toolCalls = [{ name: 'contact_person' }];
    expect(await chat({})).toContainEqual({
      type: 'action',
      action: { kind: 'contact' },
    });
    expect(JSON.stringify(ai.toolResults)).toMatch(/tell your boss/);

    await owner
      .patch(`/api/bots/${DEFAULT_BOT_ID}`)
      .send({ whatsapp: '+880 1712-345678' })
      .expect(200);
    expect(await chat({})).toContainEqual({
      type: 'action',
      action: { kind: 'whatsapp', number: '+8801712345678' },
    });
  });

  it('lists the questions that the documents could not answer', async () => {
    ai.toolCalls = [{ name: 'note_missing_info', args: { question: 'ছাতা?' } }];
    const id = crypto.randomUUID();
    await chat({ conversationId: id, message: 'ছাতা আছে?' });
    ai.toolCalls = [];
    await chat({ conversationId: crypto.randomUUID(), message: 'হ্যালো' });

    const page = conversationPageSchema.parse(
      (
        await owner
          .get(`/api/bots/${DEFAULT_BOT_ID}/conversations?filter=unanswered`)
          .expect(200)
      ).body,
    );
    expect(
      page.conversations.map((c) => [c.id, c.preview, c.unanswered]),
    ).toEqual([[id, 'ছাতা আছে?', 1]]);

    const insights = insightsSchema.parse(
      (await owner.get(`/api/bots/${DEFAULT_BOT_ID}/insights`).expect(200))
        .body,
    );
    expect(insights).toMatchObject({
      conversations: 2,
      questions: 2,
      unanswered: 1,
      unansweredQuestions: [{ conversationId: id, question: 'ছাতা আছে?' }],
    });
    expect(insights.daily).toHaveLength(30);
    expect(insights.daily.at(-1)?.questions).toBe(2);
    expect(insights.hours.reduce((a, b) => a + b)).toBe(2);
  });

  it('shows the owner every chat, but counts only real visitors', async () => {
    const real = crypto.randomUUID();
    const test = crypto.randomUUID();
    await chat({ conversationId: real });
    await chat({ conversationId: test }, dashboard);

    const url = `/api/bots/${DEFAULT_BOT_ID}/conversations`;
    const page = conversationPageSchema.parse((await owner.get(url)).body);
    expect(page.conversations.map((c) => [c.id, c.test, c.site])).toEqual([
      [test, true, 'web.test'],
      [real, false, 'shop.test'],
    ]);
    const shown = (await owner.get(`${url}/${real}`).expect(200)).body;
    expect(storedMessageSchema.array().parse(shown)).toHaveLength(2);

    const insights = (await owner.get(`/api/bots/${DEFAULT_BOT_ID}/insights`))
      .body;
    expect(insights.conversations).toBe(1);

    const stranger = await logIn(app, 'other@shop.test');
    // Another owner learns nothing, not even that the bot exists.
    await stranger.get(`${url}/${real}`).expect(404);
    await owner.delete(`${url}/${real}`).expect(204);
    await owner.get(`${url}/${real}`).expect(404);
  });

  it('takes orders and call-back requests, and tells the owner', async () => {
    const conversationId = crypto.randomUUID();
    await chat({ conversationId });
    const post = (body: object) =>
      request(app.getHttpServer())
        .post('/api/leads')
        .set('Origin', shop)
        .send({ botId: DEFAULT_BOT_ID, ...body });
    const order = {
      kind: 'order',
      conversationId,
      name: 'রহিম',
      phone: '01712-345678',
      address: 'বাড়ি 12, রোড 3, ধানমন্ডি, ঢাকা',
      product: 'Peshawari Chappal 42',
      quantity: 2,
      note: '=HYPERLINK("x")',
    };
    const res = await post(order).expect(201);
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(res.body).toEqual({ ok: true, code: 'OR-1001' });
    const contact = await post({
      kind: 'contact',
      name: 'করিম',
      phone: '+8801812345678',
    }).expect(201);
    expect(contact.body).toEqual({ ok: true, code: 'CB-1001' });
    await post({
      kind: 'booking',
      name: 'সালমা',
      phone: '01912345678',
      item: 'Dr. Hasan (Cardiology)',
      date: 'tomorrow',
    }).expect(400);
    await post({ ...order, phone: 'call me' }).expect(400);
    await post({ ...order, address: '' }).expect(400);

    const url = `/api/bots/${DEFAULT_BOT_ID}/leads`;
    const all = leadSchema.array().parse((await owner.get(url)).body);
    expect(all.map((l) => [l.code, l.kind, l.name, l.status])).toEqual([
      ['CB-1001', 'contact', 'করিম', 'new'],
      ['OR-1001', 'order', 'রহিম', 'new'],
    ]);
    expect(all[1]).toMatchObject({ conversationId, quantity: 2 });
    const orders = (await owner.get(`${url}?kind=order`)).body;
    expect(orders).toHaveLength(1);

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mail.sent.map((m) => [m.to, m.subject])).toEqual(
      expect.arrayContaining([
        [
          'owner@shop.test',
          'Asko Assistant: New order OR-1001: Peshawari Chappal 42 × 2',
        ],
        [
          'owner@shop.test',
          'Asko Assistant: CB-1001: a customer wants you to contact them',
        ],
      ]),
    );

    await owner
      .patch(`${url}/${all[1]!.id}`)
      .send({ status: 'done' })
      .expect(200);
    const csv = (await owner.get(`${url}.csv`).expect(200)).text;
    expect(csv.startsWith('\uFEFF"Code","Date","Type","Status"')).toBe(true);
    expect(csv).toContain('"done","রহিম","01712-345678"');
    // A spreadsheet must not run it.
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);

    const stranger = await logIn(app, 'other@shop.test');
    await stranger.delete(`${url}/${all[0]!.id}`).expect(404);
    await owner.delete(`${url}/${all[0]!.id}`).expect(204);
    expect((await owner.get(url)).body).toHaveLength(1);
  });

  it('books a day, and answers about a code from this chat', async () => {
    const post = (body: object) =>
      request(app.getHttpServer())
        .post('/api/leads')
        .send({ botId: DEFAULT_BOT_ID, ...body });
    const booked = await post({
      kind: 'booking',
      name: 'সালমা',
      phone: '01912345678',
      item: 'Dr. Hasan (Cardiology)',
      date: '2099-01-02',
      details: 'evening',
    }).expect(201);
    const { code } = booked.body as { code: string };

    ai.toolCalls = [
      {
        name: 'start_booking',
        args: { item: 'Dr. Hasan', date: '2099-01-03' },
      },
    ];
    const events = await chat({
      conversationId: crypto.randomUUID(),
      message: 'কাল ডাক্তার দেখাবো',
    });
    expect(events).toContainEqual({
      type: 'action',
      action: { kind: 'booking', item: 'Dr. Hasan', date: '2099-01-03' },
    });

    ai.toolCalls = [
      { name: 'check_status', args: { orderId: code.toLowerCase() } },
    ];
    await chat({
      conversationId: crypto.randomUUID(),
      message: `${code} এর খবর?`,
    });
    const answer = String(ai.toolResults.at(-1)?.answer);
    expect(answer).toContain(
      `Booking ${code}: Dr. Hasan (Cardiology) on 2099-01-02 (evening)`,
    );
    // Nothing about the person who booked.
    expect(answer).not.toContain('সালমা');
    expect(answer).not.toContain('01912345678');
    ai.toolCalls = [];
  });

  describe("the shop's own system", () => {
    let server: Server;
    let received: { body: string; signature: string | undefined }[];
    let reply: (res: import('node:http').ServerResponse) => void;

    beforeEach(async () => {
      await app.close();
      await start({ CRAWL_ALLOWED_HOSTS: ['localhost'] });
      received = [];
      reply = (res) => res.end(JSON.stringify({ answer: '42 সাইজ 3টা আছে।' }));
      server = createServer((req, res) => {
        let body = '';
        req.on('data', (piece: Buffer) => (body += piece.toString()));
        req.on('end', () => {
          received.push({
            body,
            signature: req.headers['x-asko-signature'] as string | undefined,
          });
          reply(res);
        });
      });
      await new Promise<void>((resolve) => server.listen(0, resolve));
      const { port } = server.address() as AddressInfo;
      await db
        .update(bots)
        .set({
          orderApiUrl: `http://localhost:${port}/asko`,
          orderApiSecret: 'shop-secret',
        })
        .where(eq(bots.id, DEFAULT_BOT_ID));
    });

    afterEach(() => new Promise((resolve) => server.close(resolve)));

    it('is asked with a signed request, and its answer goes to the model', async () => {
      ai.toolCalls = [
        { name: 'check_stock', args: { product: 'Chelsea Boot', size: '42' } },
      ];
      await chat({ message: 'Chelsea Boot 42 আছে?' });
      expect(ai.tools?.declarations.map((d) => d.name)).toContain(
        'check_status',
      );
      expect(received).toHaveLength(1);
      const [{ body, signature: sent }] = received as [(typeof received)[0]];
      expect(JSON.parse(body)).toEqual({
        type: 'stock',
        product: 'Chelsea Boot',
        size: '42',
      });
      expect(sent).toBe(`sha256=${signature('shop-secret', body)}`);
      expect(ai.toolResults).toEqual([{ answer: '42 সাইজ 3টা আছে।' }]);
    });

    it('is reported as not answering when it fails', async () => {
      reply = (res) => {
        res.statusCode = 500;
        res.end('oops');
      };
      ai.toolCalls = [{ name: 'check_status', args: { orderId: 'A-1' } }];
      await chat({ message: 'আমার অর্ডার A-1 কোথায়?' });
      expect(JSON.parse(received[0]!.body)).toEqual({
        type: 'order_status',
        orderId: 'A-1',
      });
      expect(JSON.stringify(ai.toolResults)).toMatch(
        /do not know this right now/,
      );
    });
  });

  it('keeps the turns of a call, and runs the same tools in it', async () => {
    const call = voiceSessionSchema.parse(
      (
        await request(app.getHttpServer())
          .post('/api/voice/session')
          .set('Origin', shop)
          .send({ botId: DEFAULT_BOT_ID })
          .expect(200)
      ).body,
    );
    const conversationId = crypto.randomUUID();
    const turn = (body: object) =>
      request(app.getHttpServer())
        .post('/api/voice/turn')
        .set('Origin', shop)
        .send({ callToken: call.callToken, conversationId, ...body });
    await turn({ role: 'user', content: 'ছাতা আছে?' }).expect(204);
    await turn({
      role: 'assistant',
      content: 'পাইনি।',
      unanswered: true,
    }).expect(204);
    await turn({ role: 'user', content: 'x', callToken: 'forged' }).expect(401);
    expect(
      (await conversationOf(conversationId)).map((m) => [
        m.role,
        m.channel,
        m.unanswered,
      ]),
    ).toEqual([
      ['user', 'call', false],
      ['assistant', 'call', true],
    ]);

    const tool = await request(app.getHttpServer())
      .post('/api/voice/tool')
      .set('Origin', shop)
      .send({
        callToken: call.callToken,
        name: 'start_order',
        args: { product: 'Chelsea Boot' },
      })
      .expect(200);
    expect(tool.body).toMatchObject({
      action: { kind: 'order', product: 'Chelsea Boot' },
    });
    const calls = conversationPageSchema.parse(
      (
        await owner.get(
          `/api/bots/${DEFAULT_BOT_ID}/conversations?filter=calls`,
        )
      ).body,
    );
    expect(calls.conversations.map((c) => c.hasCall)).toEqual([true]);
  });

  it('gives the owner a secret for the order system, and a new one on request', async () => {
    const url = `/api/bots/${DEFAULT_BOT_ID}`;
    await owner
      .patch(url)
      .send({ orderApiUrl: 'http://shop.test/api' })
      .expect(400);
    const first = (
      await owner.patch(url).send({ orderApiUrl: 'https://shop.test/api' })
    ).body;
    expect(first.orderApiSecret).toMatch(/^asko_/);
    const same = (
      await owner.patch(url).send({ orderApiUrl: 'https://shop.test/v2' })
    ).body;
    expect(same.orderApiSecret).toBe(first.orderApiSecret);
    const renewed = (await owner.post(`${url}/order-api-secret`).expect(200))
      .body;
    expect(renewed.orderApiSecret).not.toBe(first.orderApiSecret);
    // The widget never sees it.
    const visible = (await request(app.getHttpServer()).get(`${url}/public`))
      .body;
    expect(JSON.stringify(visible)).not.toContain('asko_');
  });
});
