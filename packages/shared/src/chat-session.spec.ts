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
});
