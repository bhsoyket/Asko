import { messageLanguage } from './language.js';
import {
  MAX_SPEECH_SECONDS,
  MicrophoneError,
  openMicrophone,
} from './speech-recorder.js';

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
  start(track?: MediaStreamTrack): void;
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
const LAST_WORDS_MS = 2_000;

export interface Heard {
  text: string;
  /** 0 to 1. Only for words that are final, 0 before that. */
  confidence: number;
}

/**
 * Writes while the visitor speaks, with the speech recognition of the browser.
 * `onHeard` gets everything said so far, again and again. Earlier words in it
 * can change, because the browser corrects them.
 *
 * A recogniser writes one language only and does not say when it hears another.
 * So where the browser allows it, two listen to the same microphone.
 */
export function listenLive({
  language,
  onStart,
  onHeard,
}: {
  /** The one to expect. The only one where two cannot listen together. */
  language: SpeechLanguage;
  onStart: () => void;
  onHeard: (text: string) => void;
}): LiveSpeech {
  const Recogniser =
    globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
  if (!Recogniser) throw new LiveSpeechUnsupportedError();
  // Browsers with this property can also be given the microphone, so that two can share it.
  const canShare = 'processLocally' in Recogniser.prototype && !isAndroid();

  const report = () => onHeard(best());
  const main = recognise(new Recogniser(), language, report);
  const other = canShare
    ? recognise(
        new Recogniser(),
        language === 'bn-BD' ? 'en-US' : 'bn-BD',
        report,
      )
    : undefined;
  const best = () => {
    if (!other) return main.heard.text;
    return language === 'bn-BD'
      ? spokenText(main.heard, other.heard, language)
      : spokenText(other.heard, main.heard, language);
  };

  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const abort = () => {
    main.recognition.abort();
    other?.recognition.abort();
  };
  const stop = () => {
    clearTimeout(timer);
    timer = setTimeout(abort, LAST_WORDS_MS);
    main.recognition.stop();
    other?.recognition.stop();
  };

  async function run(): Promise<string> {
    const microphone = other && (await openMicrophone());
    try {
      if (cancelled) return '';
      const track = microphone?.getAudioTracks()[0];
      main.recognition.addEventListener('start', () => {
        timer = setTimeout(stop, MAX_SPEECH_SECONDS * 1000);
        onStart();
      });
      other?.recognition.start(track);
      main.recognition.start(track);
      const problem = await main.ended;
      other?.recognition.stop();
      await other?.ended;

      const text = best();
      // Whatever was heard is worth more to the visitor than the error.
      if (text || !problem || /^(no-speech|aborted)$/.test(problem)) {
        return text;
      }
      if (problem === 'not-allowed') throw new MicrophoneError('denied');
      if (problem === 'audio-capture') throw new MicrophoneError('unavailable');
      // Some browsers have the recogniser but not the service behind it.
      throw new LiveSpeechUnsupportedError(problem);
    } finally {
      clearTimeout(timer);
      for (const track of microphone?.getTracks() ?? []) track.stop();
    }
  }

  return {
    text: run(),
    stop,
    cancel() {
      cancelled = true;
      abort();
    },
  };
}

function recognise(
  recognition: Recognition,
  language: SpeechLanguage,
  onChange: () => void,
) {
  recognition.lang = language;
  recognition.interimResults = true;
  // Chrome on Android repeats words when it listens on after a pause.
  recognition.continuous = !isAndroid();
  const heard: Heard = { text: '', confidence: 0 };
  let problem: string | undefined;

  recognition.addEventListener('result', ({ results }) => {
    const parts = Array.from(results);
    heard.text = parts
      .map((part) => part[0]?.transcript.trim())
      .filter(Boolean)
      .join(' ');
    const sure = parts
      .filter((part) => part.isFinal)
      .map((part) => part[0]?.confidence ?? 0);
    heard.confidence = sure.reduce((a, b) => a + b, 0) / (sure.length || 1);
    onChange();
  });
  recognition.addEventListener('error', ({ error }) => {
    problem = error;
  });
  // Always comes last, also after an error.
  const ended = new Promise<string | undefined>((resolve) => {
    recognition.addEventListener('end', () => resolve(problem));
  });
  return { recognition, heard, ended };
}

const isAndroid = () => /Android/i.test(navigator.userAgent);

/**
 * The text of the recogniser that heard its own language. The other one drops most
 * words, or writes ones that only sound alike: "Lal Sarita Dam Koto". Found with 24
 * recorded sentences, see docs/decisions.md.
 */
export function spokenText(
  bangla: Heard,
  english: Heard,
  expected: SpeechLanguage,
): string {
  if (!english.text) return bangla.text;
  // The Bangla one writes clear English sentences in English, only with more mistakes.
  if (messageLanguage(bangla.text) === 'English') return english.text;

  const language = messageLanguage(english.text);
  if (language === 'Bangla') return bangla.text;
  if (countWords(english.text) < countWords(bangla.text)) return bangla.text;
  const lead = language === 'English' || expected === 'en-US' ? 0 : 0.1;
  return english.confidence - bangla.confidence >= lead
    ? english.text
    : bangla.text;
}

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;
