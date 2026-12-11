import { MAX_SPEECH_SECONDS, MicrophoneError } from './speech-recorder.js';

/** The recogniser of the browser writes one language at a time. */
export type SpeechLanguage = 'bn-BD' | 'en-US';

/** This browser cannot do it, or not in this language. Recording still can. */
export class LiveSpeechUnsupportedError extends Error {}

export interface LiveSpeech {
  /** Ends listening. The last words can still change for a moment. */
  stop(): void;
  cancel(): void;
  /** Everything that was said, once listening has ended. */
  readonly text: Promise<string>;
}

// Not in the DOM types of TypeScript. Only what is used here.
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  addEventListener(type: 'start' | 'end', listener: () => void): void;
  addEventListener(
    type: 'result',
    listener: (event: { results: SpeechRecognitionResultList }) => void,
  ): void;
  addEventListener(
    type: 'error',
    listener: (event: { error: string }) => void,
  ): void;
}

declare global {
  var SpeechRecognition: (new () => Recognition) | undefined;
  var webkitSpeechRecognition: (new () => Recognition) | undefined;
}

/** How long the last words may take after stop. */
const LAST_WORDS_MS = 3_000;

/**
 * Writes while the visitor speaks, with the speech recognition of the browser.
 * `onHeard` gets everything said so far, again and again. Earlier words in it
 * can change, because the browser corrects them.
 */
export function listenLive({
  language,
  onStart,
  onHeard,
}: {
  language: SpeechLanguage;
  onStart: () => void;
  onHeard: (text: string) => void;
}): LiveSpeech {
  const Recogniser =
    globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
  if (!Recogniser) throw new LiveSpeechUnsupportedError();

  const recognition = new Recogniser();
  recognition.lang = language;
  recognition.interimResults = true;
  // Chrome on Android repeats words when it listens on after a pause.
  recognition.continuous = !/Android/i.test(navigator.userAgent);

  let heard = '';
  let problem: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const stop = () => {
    clearTimeout(timer);
    timer = setTimeout(() => recognition.abort(), LAST_WORDS_MS);
    recognition.stop();
  };

  const text = new Promise<string>((resolve, reject) => {
    recognition.addEventListener('start', () => {
      timer = setTimeout(stop, MAX_SPEECH_SECONDS * 1000);
      onStart();
    });
    recognition.addEventListener('result', ({ results }) => {
      heard = Array.from(results, (r) => r[0]?.transcript.trim())
        .filter(Boolean)
        .join(' ');
      onHeard(heard);
    });
    recognition.addEventListener('error', ({ error }) => {
      problem = error;
    });
    // Always comes last, also after an error.
    recognition.addEventListener('end', () => {
      clearTimeout(timer);
      // Whatever was heard is worth more to the visitor than the error.
      if (heard || !problem || /^(no-speech|aborted)$/.test(problem)) {
        resolve(heard);
      } else if (problem === 'not-allowed') {
        reject(new MicrophoneError('denied'));
      } else if (problem === 'audio-capture') {
        reject(new MicrophoneError('unavailable'));
      } else {
        // Some browsers have the recogniser but not the service behind it.
        reject(new LiveSpeechUnsupportedError(problem));
      }
    });
    recognition.start();
  });

  return { text, stop, cancel: () => recognition.abort() };
}
