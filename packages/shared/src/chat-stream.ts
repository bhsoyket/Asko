import type { ChatEvent } from './chat.js';
import type { ChatAction } from './inbox.js';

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
        if (event.type === 'done' || event.type === 'error') return;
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
    if (data.type === 'saved' && 'id' in data && typeof data.id === 'number') {
      return { type: 'saved', id: data.id };
    }
    if (data.type === 'action' && 'action' in data) {
      const action = toAction(data.action);
      if (action) return { type: 'action', action };
    }
    if (data.type === 'error' && 'code' in data) {
      return { type: 'error', code: data.code === 'busy' ? 'busy' : 'failed' };
    }
  }
  throw new Error('Unknown chat event');
}

function toAction(data: unknown): ChatAction | undefined {
  if (!data || typeof data !== 'object' || !('kind' in data)) return undefined;
  if (data.kind === 'contact') return { kind: 'contact' };
  if (data.kind === 'whatsapp' && 'number' in data) {
    return { kind: 'whatsapp', number: String(data.number) };
  }
  if (data.kind === 'order' && 'product' in data) {
    const quantity =
      'quantity' in data && typeof data.quantity === 'number'
        ? data.quantity
        : undefined;
    return {
      kind: 'order',
      product: String(data.product),
      ...(quantity && { quantity }),
    };
  }
  return undefined;
}
