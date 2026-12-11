import type { ChatEvent } from './chat.js';

/**
 * Reads the events of POST /api/chat-stream. EventSource cannot be used for that,
 * because it only sends GET requests. Always ends with `done` or `error`.
 */
export async function* readChatEvents(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<ChatEvent> {
  const reader = body.getReader();
  // One Bangla letter is three bytes, and they can arrive in different pieces.
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';
      for (const block of blocks) {
        const data = /^data: (.*)$/m.exec(block)?.[1];
        if (!data) continue;
        const event = toChatEvent(JSON.parse(data));
        yield event;
        if (event.type !== 'token') return;
      }
      if (done) break;
    }
    // The connection was cut off in the middle of an answer.
    yield { type: 'error', code: 'failed' };
  } finally {
    await reader.cancel().catch(() => {});
  }
}

/** Checks by hand what chatEventSchema describes, so that zod is not needed here. */
function toChatEvent(data: unknown): ChatEvent {
  if (data && typeof data === 'object' && 'type' in data) {
    if (data.type === 'done') return { type: 'done' };
    if (data.type === 'token' && 'text' in data) {
      return { type: 'token', text: String(data.text) };
    }
    if (data.type === 'error' && 'code' in data) {
      return { type: 'error', code: data.code === 'busy' ? 'busy' : 'failed' };
    }
  }
  throw new Error('Unknown chat event');
}
