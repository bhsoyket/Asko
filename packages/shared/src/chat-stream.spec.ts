import { describe, expect, it } from 'vitest';
import type { ChatEvent } from './chat.js';
import { readChatEvents } from './chat-stream.js';

const encode = (events: ChatEvent[]) =>
  new TextEncoder().encode(
    events
      .map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
      .join(''),
  );

function streamOf(bytes: Uint8Array, size: number): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size) {
        controller.enqueue(bytes.slice(i, i + size));
      }
      controller.close();
    },
  });
}

describe('readChatEvents', () => {
  const events: ChatEvent[] = [
    { type: 'token', text: 'দাম ১৪৫০\n\nটাকা' },
    { type: 'done' },
  ];

  it.each([1, 2, 5, 10_000])('reads pieces of %i bytes', async (size) => {
    const read = readChatEvents(streamOf(encode(events), size));
    expect(await Array.fromAsync(read)).toEqual(events);
  });

  it('reports a connection that was cut off', async () => {
    const read = readChatEvents(streamOf(encode(events.slice(0, 1)), 7));
    expect(await Array.fromAsync(read)).toEqual([
      events[0],
      { type: 'error', code: 'failed' },
    ]);
  });
});
