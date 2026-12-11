import { ChatSession } from '@asko/shared';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { api, ApiError } from './api';

const ERRORS = {
  busy: 'The AI is busy right now. Please try again later.',
  failed: 'The answer could not be completed. Please try again.',
};

export const chatImageUrl = (base64: string) =>
  `data:image/jpeg;base64,${base64}`;

export function useChat(botId: string) {
  const [session] = useState(
    () =>
      new ChatSession({
        botId,
        open: (request, signal) => api.chat(request, signal),
        describeError: (code, cause) =>
          cause instanceof ApiError ? cause.message : ERRORS[code],
      }),
  );
  const messages = useSyncExternalStore(
    session.subscribe,
    session.get,
    session.get,
  );
  useEffect(() => () => session.stop(), [session]);
  return { session, messages, streaming: session.streaming };
}
