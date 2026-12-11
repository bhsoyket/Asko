import { type Bot, Dictation, isBangla } from '@asko/shared';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api, ApiError } from './api';

const ERRORS = {
  denied:
    'The microphone is blocked. Allow it in the address bar of your browser.',
  unavailable: 'No microphone was found.',
  failed: 'Your voice could not be turned into text. Please try again.',
  silent: 'Nothing was heard. Please try again.',
};

/** Speech to text for the message box. `onText` gets what was said. */
export function useDictation(bot: Bot, onText: (text: string) => void) {
  const latest = useRef(onText);
  useEffect(() => {
    latest.current = onText;
  });
  const [dictation] = useState(
    () =>
      new Dictation({
        language: isBangla(bot.welcomeMessage) ? 'bn-BD' : 'en-US',
        transcribe: (audio, signal) =>
          api.transcribe({ botId: bot.id, audio }, signal),
        onText: (text) => latest.current(text),
        describeError: (problem, cause) =>
          cause instanceof ApiError ? cause.message : ERRORS[problem],
      }),
  );
  const state = useSyncExternalStore(
    dictation.subscribe,
    dictation.get,
    dictation.get,
  );
  useEffect(() => () => dictation.cancel(), [dictation]);

  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (state.phase !== 'recording') return undefined;
    const started = Date.now();
    const timer = setInterval(
      () => setSeconds(Math.floor((Date.now() - started) / 1000)),
      250,
    );
    return () => {
      clearInterval(timer);
      setSeconds(0);
    };
  }, [state.phase]);

  return { dictation, ...state, seconds };
}
