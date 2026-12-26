import { describe, expect, it } from 'vitest';
import type { ChatEvent, ChatRequest } from './chat.js';
import { ChatSession } from './chat-session.js';

const botId = '00000000-0000-4000-8000-000000000001';

function setup(
  events: ChatEvent[] = [{ type: 'token', text: 'ok' }, { type: 'done' }],
) {
  const requests: ChatRequest[] = [];
  const state = { events, failure: undefined as Error | undefined };
  const session = new ChatSession({
    botId,
    open: async (request) => {
      requests.push(request);
      if (state.failure) throw state.failure;
      const text = state.events
        .map((e) => `data: ${JSON.stringify(e)}\n\n`)
        .join('');
      return new Blob([text]).stream();
    },
    describeError: (code, cause) =>
      cause instanceof Error ? cause.message : code,
  });
  return { session, requests, state };
}

describe('ChatSession', () => {
  it('collects the answer and sends earlier messages along', async () => {
    const { session, requests } = setup([
      { type: 'token', text: 'দাম ' },
      { type: 'token', text: '1450' },
      { type: 'done' },
    ]);
    await session.send('দাম কত?', 'cGhvdG8=');
    expect(session.get()).toMatchObject([
      { role: 'user', content: 'দাম কত?', image: 'cGhvdG8=' },
      { role: 'assistant', content: 'দাম 1450', streaming: false },
    ]);
    await session.send('আর?');
    expect(requests[1]).toMatchObject({
      message: 'আর?',
      history: [
        { role: 'user', content: '[Photo] দাম কত?' },
        { role: 'assistant', content: 'দাম 1450' },
      ],
    });
    expect(new Set(session.get().map((m) => m.id)).size).toBe(4);
  });

  it('shows errors, and asks again in place of the failed answer', async () => {
    const { session, requests, state } = setup([
      { type: 'error', code: 'busy' },
    ]);
    await session.send('hi', 'cGhvdG8=');
    expect(session.get()[1]).toMatchObject({ error: 'busy', streaming: false });
    state.failure = new Error('offline');
    await session.retry();
    expect(session.get()[1]).toMatchObject({ error: 'offline' });
    state.failure = undefined;
    state.events = [{ type: 'token', text: 'hello' }, { type: 'done' }];
    await session.retry();
    expect(session.get()).toMatchObject([
      { content: 'hi' },
      { content: 'hello', error: undefined },
    ]);
    expect(requests.at(-1)).toMatchObject({ image: 'cGhvdG8=', history: [] });
  });

  it('keeps what had arrived when stopped, and continues a saved chat', async () => {
    const open = async () =>
      new ReadableStream<Uint8Array>({
        start: (c) =>
          c.enqueue(
            new TextEncoder().encode(
              'data: {"type":"token","text":"half"}\n\n',
            ),
          ),
      });
    const session = new ChatSession({
      botId,
      open,
      describeError: (code) => code,
      messages: [{ id: '1', role: 'user', content: 'old' }],
    });
    const { promise, resolve } = Promise.withResolvers<void>();
    session.subscribe(() => {
      if (session.get().at(-1)?.content === 'half') resolve();
    });
    void session.send('new');
    await promise;
    expect(session.streaming).toBe(true);
    session.stop();
    expect(session.get().map((m) => m.content)).toEqual(['old', 'new', 'half']);
    expect(new Set(session.get().map((m) => m.id)).size).toBe(3);
    expect(session.streaming).toBe(false);
  });

  it('adds what was said in a call, and sends it along with the next question', async () => {
    const { session, requests } = setup();
    session.add('user', ' Peshawari Chappal কত? ');
    session.add('assistant', '2450 টাকা।');
    session.add('user', '  ');
    await session.send('সাইজ?');
    expect(requests[0]?.history).toEqual([
      { role: 'user', content: 'Peshawari Chappal কত?' },
      { role: 'assistant', content: '2450 টাকা।' },
    ]);
    expect(new Set(session.get().map((m) => m.id)).size).toBe(4);
  });

  it('keeps one conversation id until the chat is cleared', async () => {
    const { session, requests } = setup();
    await session.send('a');
    await session.send('b');
    const first = requests[0]?.conversationId;
    expect(first).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(requests[1]?.conversationId).toBe(first);
    session.clear();
    await session.send('c');
    expect(requests[2]?.conversationId).not.toBe(first);
  });

  it('keeps forms and the saved id with the answer, and rates it', async () => {
    const rated: [string, number, number][] = [];
    let failing = false;
    const session = new ChatSession({
      botId,
      open: async () =>
        new Blob([
          [
            { type: 'token', text: 'ফর্মটা পূরণ করুন।' },
            { type: 'action', action: { kind: 'order', product: 'Boot' } },
            { type: 'saved', id: 7 },
            { type: 'done' },
          ]
            .map((e) => `data: ${JSON.stringify(e)}\n\n`)
            .join(''),
        ]).stream(),
      describeError: (code) => code,
      conversationId: '11111111-1111-4111-8111-111111111111',
      rate: async (conversationId, messageId, value) => {
        if (failing) throw new Error('offline');
        rated.push([conversationId, messageId, value]);
      },
    });
    await session.send('নেব');
    const answer = session.get()[1]!;
    expect(answer).toMatchObject({
      content: 'ফর্মটা পূরণ করুন।',
      actions: [{ kind: 'order', product: 'Boot' }],
      savedId: 7,
    });

    await session.rate(answer.id, 1);
    expect(session.get()[1]?.feedback).toBe(1);
    await session.rate(answer.id, 1);
    expect(session.get()[1]?.feedback).toBeUndefined();
    failing = true;
    await session.rate(answer.id, -1);
    expect(session.get()[1]?.feedback).toBeUndefined();
    expect(rated).toEqual([
      ['11111111-1111-4111-8111-111111111111', 7, 1],
      ['11111111-1111-4111-8111-111111111111', 7, 0],
    ]);

    session.markActionDone(answer.id, 'BK-1001');
    expect(session.get()[1]).toMatchObject({
      actionDone: true,
      actionCode: 'BK-1001',
    });
  });

  it('lets a changed order replace the form that was not sent yet', () => {
    const { session } = setup();
    session.showAction({ kind: 'order', product: 'Boot', details: '42' });
    session.showAction({ kind: 'contact' });
    session.showAction({ kind: 'order', product: 'Boot', quantity: 2 });
    const [first, contact, second] = session.get();
    expect(first?.actionReplaced).toBe(true);
    expect(contact?.actionReplaced).toBeUndefined();
    expect(second?.actionReplaced).toBeUndefined();

    session.markActionDone(second!.id, 'OR-1001');
    session.showAction({ kind: 'order', product: 'Sandal' });
    expect(session.get()[2]?.actionReplaced).toBeUndefined();
  });

  it('shows a form on its own, which is not sent as history', async () => {
    const { session, requests } = setup();
    session.showAction({ kind: 'contact' });
    expect(session.get()).toMatchObject([
      { role: 'assistant', content: '', actions: [{ kind: 'contact' }] },
    ]);
    await session.send('হ্যালো');
    expect(requests[0]?.history).toEqual([]);
  });
});
