import { type ChatMessage, readChatEvents } from '@asko/shared';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api';

export interface UiMessage extends ChatMessage {
  id: string;
  /** Base64, as a chat request takes it. */
  image?: string | undefined;
  streaming?: boolean;
  error?: string;
}

const HISTORY_SENT = 10;
const ERRORS = {
  busy: 'The AI is busy right now. Please try again in a minute.',
  failed: 'The answer could not be completed. Please try again.',
};

export const chatImageUrl = (base64: string) =>
  `data:image/jpeg;base64,${base64}`;

export function useChat(botId: string) {
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const running = useRef<AbortController>(null);

  useEffect(() => () => running.current?.abort(), []);

  const streaming = messages.at(-1)?.streaming === true;

  async function run(earlier: UiMessage[], text: string, image?: string) {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;

    const question: UiMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      image,
    };
    const answer: UiMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
      streaming: true,
    };
    setMessages([...earlier, question, answer]);
    const update = (change: (message: UiMessage) => UiMessage) =>
      setMessages((all) =>
        all.map((m) => (m.id === answer.id ? change(m) : m)),
      );
    const finish = (error?: string) =>
      update((m) => ({ ...m, streaming: false, error }));

    try {
      const body = await api.chat(
        { botId, message: text, image, history: toHistory(earlier) },
        controller.signal,
      );
      for await (const event of readChatEvents(body)) {
        if (event.type === 'token') {
          update((m) => ({ ...m, content: m.content + event.text }));
        } else finish(event.type === 'error' ? ERRORS[event.code] : undefined);
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      finish(error instanceof ApiError ? error.message : ERRORS.failed);
    }
  }

  return {
    messages,
    streaming,
    send: (text: string, image?: string) => void run(messages, text, image),
    /** Asks the last question again in place of the failed answer. */
    retry: () => {
      const question = messages.findLast((m) => m.role === 'user');
      if (!question) return;
      void run(
        messages.slice(0, messages.indexOf(question)),
        question.content,
        question.image,
      );
    },
    /** Keeps what has arrived so far. */
    stop: () => {
      running.current?.abort();
      setMessages((all) =>
        all
          .filter((m) => !m.streaming || m.content)
          .map((m) => ({ ...m, streaming: false })),
      );
    },
    clear: () => {
      running.current?.abort();
      setMessages([]);
    },
  };
}

function toHistory(messages: UiMessage[]): ChatMessage[] {
  return messages
    .filter((m) => (m.content.trim() || m.image) && !m.error)
    .slice(-HISTORY_SENT)
    .map(({ role, content, image }) => ({
      role,
      // The photo itself is not sent again. The answer to it says what it showed.
      content: `${image ? '[Photo] ' : ''}${content}`.slice(0, 10_000).trim(),
    }));
}
