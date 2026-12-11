import {
  MicrophoneError,
  recordSpeech,
  type SpeechRecording,
} from '@asko/shared';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api';

const ERRORS = {
  denied:
    'The microphone is blocked. Allow it in the address bar of your browser.',
  unavailable: 'No microphone was found.',
  failed: 'Your voice could not be turned into text. Please try again.',
  silent: 'Nothing was heard. Please try again.',
};

/** Speech to text for the message box. `onText` gets what was said. */
export function useDictation(botId: string, onText: (text: string) => void) {
  const [state, setState] = useState<'idle' | 'recording' | 'writing'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string>();
  const recording = useRef<SpeechRecording>(null);
  const request = useRef<AbortController>(null);

  useEffect(
    () => () => {
      request.current?.abort();
      recording.current?.cancel();
    },
    [],
  );

  useEffect(() => {
    if (state !== 'recording') return undefined;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [state]);

  async function start() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError(undefined);
    setSeconds(0);
    try {
      const current = await recordSpeech();
      recording.current = current;
      // Cancelled while the browser was asking for permission.
      if (controller.signal.aborted) current.cancel();
      else setState('recording');
      const audio = await current.audio;
      if (audio === undefined) return;

      setState('writing');
      const text = await api.transcribe({ botId, audio }, controller.signal);
      if (text) onText(text);
      else setError(ERRORS.silent);
    } catch (cause) {
      if (controller.signal.aborted) return;
      if (cause instanceof MicrophoneError) setError(ERRORS[cause.reason]);
      else setError(cause instanceof ApiError ? cause.message : ERRORS.failed);
    } finally {
      if (request.current === controller) {
        request.current = null;
        recording.current = null;
        setState('idle');
      }
    }
  }

  return {
    state,
    error,
    seconds,
    start: () => void start(),
    stop: () => recording.current?.stop(),
    cancel: () => {
      request.current?.abort();
      recording.current?.cancel();
    },
    dismissError: () => setError(undefined),
  };
}
