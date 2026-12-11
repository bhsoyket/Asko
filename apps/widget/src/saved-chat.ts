import type { SessionMessage } from '@asko/shared/browser';

// Kept until the tab is closed, so the chat goes on when a visitor opens
// another page of the shop. Storage can be full or blocked: then it is not kept.

const keyFor = (botId: string) => `asko-chat-${botId}`;

export function saveChat(
  botId: string,
  messages: readonly SessionMessage[],
): void {
  try {
    const key = keyFor(botId);
    // Cleared first, so that a full storage does not bring an old chat back.
    sessionStorage.removeItem(key);
    if (messages.length === 0) return;
    try {
      sessionStorage.setItem(key, JSON.stringify(messages));
    } catch {
      const withoutPhotos = messages.map((m) => ({
        ...m,
        image: undefined,
        content: m.content || '📷',
      }));
      sessionStorage.setItem(key, JSON.stringify(withoutPhotos));
    }
  } catch {
    // The chat still works on this page.
  }
}

export function loadChat(botId: string): SessionMessage[] {
  try {
    const saved: unknown = JSON.parse(
      sessionStorage.getItem(keyFor(botId)) ?? '[]',
    );
    return Array.isArray(saved) && saved.every(isMessage) ? saved : [];
  } catch {
    return [];
  }
}

function isMessage(value: unknown): value is SessionMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'content' in value &&
    typeof value.content === 'string' &&
    'role' in value &&
    (value.role === 'user' || value.role === 'assistant')
  );
}
