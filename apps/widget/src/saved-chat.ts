import type { SessionMessage } from '@asko/shared/browser';

// Kept until the tab is closed, so the chat goes on when a visitor opens
// another page of the shop. Storage can be full or blocked: then it is not kept.

const keyFor = (botId: string) => `asko-chat-${botId}`;

export interface SavedChat {
  conversationId?: string | undefined;
  messages: SessionMessage[];
}

export function saveChat(
  botId: string,
  messages: readonly SessionMessage[],
  conversationId: string,
): void {
  try {
    const key = keyFor(botId);
    // Cleared first, so that a full storage does not bring an old chat back.
    sessionStorage.removeItem(key);
    if (messages.length === 0) return;
    try {
      sessionStorage.setItem(key, JSON.stringify({ conversationId, messages }));
    } catch {
      const withoutPhotos = messages.map((m) => ({
        ...m,
        image: undefined,
        content: m.content || (m.image ? '📷' : ''),
      }));
      sessionStorage.setItem(
        key,
        JSON.stringify({ conversationId, messages: withoutPhotos }),
      );
    }
  } catch {
    // The chat still works on this page.
  }
}

export function loadChat(botId: string): SavedChat {
  try {
    const saved: unknown = JSON.parse(
      sessionStorage.getItem(keyFor(botId)) ?? '[]',
    );
    // Before conversations were kept, only the messages were saved.
    if (Array.isArray(saved)) {
      return { messages: saved.every(isMessage) ? saved : [] };
    }
    if (
      typeof saved === 'object' &&
      saved !== null &&
      'messages' in saved &&
      Array.isArray(saved.messages) &&
      saved.messages.every(isMessage)
    ) {
      const id =
        'conversationId' in saved && typeof saved.conversationId === 'string'
          ? saved.conversationId
          : undefined;
      return { conversationId: id, messages: saved.messages };
    }
  } catch {
    // Starts a new chat.
  }
  return { messages: [] };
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
