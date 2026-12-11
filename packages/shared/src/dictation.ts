import {
  type LiveSpeech,
  LiveSpeechUnsupportedError,
  listenLive,
  type SpeechLanguage,
} from './live-speech.js';
import { MicrophoneError, recordSpeech } from './speech-recorder.js';
import { Store } from './store.js';

export interface DictationState {
  phase: 'idle' | 'recording' | 'writing';
  /** The text appears during speaking. Otherwise it comes after stop. */
  live: boolean;
  /** What was said so far. Only when `live`. */
  heard: string;
  language: SpeechLanguage;
  error?: string | undefined;
}

export type DictationProblem = 'denied' | 'unavailable' | 'failed' | 'silent';

export interface DictationOptions {
  /** Used until the visitor has chosen a language. */
  language: SpeechLanguage;
  /** For browsers that cannot write during speaking. */
  transcribe: (audio: string, signal: AbortSignal) => Promise<string>;
  /** Gets everything that was said, at the end. */
  onText: (text: string) => void;
  describeError: (problem: DictationProblem, cause?: unknown) => string;
  listen?: typeof listenLive;
  record?: typeof recordSpeech;
}

const LANGUAGE_KEY = 'asko-speech-language';

/** Speech to text for a message box. */
export class Dictation extends Store<DictationState> {
  private request: AbortController | undefined;
  private current: Pick<LiveSpeech, 'stop' | 'cancel'> | undefined;
  private liveFails = false;

  constructor(private readonly options: DictationOptions) {
    super({
      phase: 'idle',
      live: false,
      heard: '',
      language: savedLanguage() ?? options.language,
    });
  }

  async start(): Promise<void> {
    if (this.request) return;
    const request = new AbortController();
    const { signal } = request;
    this.request = request;
    this.change({ phase: 'idle', error: undefined });
    let error: string | undefined;
    try {
      const text = (await this.listen(signal)) ?? (await this.record(signal));
      if (signal.aborted) return;
      if (text) this.options.onText(text);
      else error = this.options.describeError('silent');
    } catch (cause) {
      const problem =
        cause instanceof MicrophoneError ? cause.reason : 'failed';
      error = this.options.describeError(problem, cause);
    } finally {
      // After cancel another one can be running already.
      if (this.request === request) {
        this.reset();
        this.change({ error });
      }
    }
  }

  /** Ends listening and keeps what was said. */
  stop(): void {
    if (this.get().phase !== 'recording') return;
    this.change({ phase: 'writing' });
    this.current?.stop();
  }

  cancel(): void {
    if (!this.request) return;
    this.request.abort();
    this.current?.cancel();
    this.reset();
  }

  /** Starts again, because what was heard in the wrong language is no use. */
  setLanguage(language: SpeechLanguage): void {
    if (language === this.get().language) return;
    try {
      localStorage.setItem(LANGUAGE_KEY, language);
    } catch {
      // Storage is blocked. The choice then lasts until the page is left.
    }
    const running = this.request !== undefined;
    this.cancel();
    this.change({ language });
    if (running) void this.start();
  }

  dismissError(): void {
    this.change({ error: undefined });
  }

  /** Undefined when this browser cannot do it. */
  private async listen(signal: AbortSignal): Promise<string | undefined> {
    if (this.liveFails) return undefined;
    const { listen = listenLive } = this.options;
    try {
      const speech = listen({
        language: this.get().language,
        onStart: () => {
          if (!signal.aborted) this.change({ phase: 'recording', live: true });
        },
        onHeard: (heard) => {
          if (!signal.aborted) this.change({ heard });
        },
      });
      this.current = speech;
      return await speech.text;
    } catch (cause) {
      if (!(cause instanceof LiveSpeechUnsupportedError)) throw cause;
      this.liveFails = true;
      return undefined;
    }
  }

  private async record(signal: AbortSignal): Promise<string> {
    if (signal.aborted) return '';
    this.change({ phase: 'idle', live: false });
    const { record = recordSpeech, transcribe } = this.options;
    const recording = await record();
    // Cancelled while the browser was asking for permission.
    if (signal.aborted) {
      recording.cancel();
      return '';
    }
    this.current = recording;
    this.change({ phase: 'recording' });
    const audio = await recording.audio;
    if (audio === undefined || signal.aborted) return '';
    this.change({ phase: 'writing' });
    return transcribe(audio, signal);
  }

  private reset(): void {
    this.request = undefined;
    this.current = undefined;
    this.change({ phase: 'idle', live: false, heard: '' });
  }

  private change(changes: Partial<DictationState>): void {
    this.set({ ...this.get(), ...changes });
  }
}

function savedLanguage(): SpeechLanguage | undefined {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    return saved === 'bn-BD' || saved === 'en-US' ? saved : undefined;
  } catch {
    return undefined;
  }
}

/** The draft with the spoken words after it. */
export function addSpoken(draft: string, spoken: string, max: number): string {
  if (!spoken) return draft;
  return (draft.trim() ? `${draft.trimEnd()} ${spoken}` : spoken).slice(0, max);
}
