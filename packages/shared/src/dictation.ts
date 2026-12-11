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
  error?: string | undefined;
}

export type DictationProblem = 'denied' | 'unavailable' | 'failed' | 'silent';

export interface DictationOptions {
  /** The one to expect. The visitor can speak the other one too. */
  language: SpeechLanguage;
  /** For browsers that cannot write during speaking. */
  transcribe: (audio: string, signal: AbortSignal) => Promise<string>;
  /** Gets everything that was said, at the end. */
  onText: (text: string) => void;
  describeError: (problem: DictationProblem, cause?: unknown) => string;
  listen?: typeof listenLive;
  record?: typeof recordSpeech;
}

/** Speech to text for a message box. */
export class Dictation extends Store<DictationState> {
  private request: AbortController | undefined;
  private current: Pick<LiveSpeech, 'stop' | 'cancel'> | undefined;
  private liveFails = false;
  private onFinished: ((text: string | undefined) => void) | undefined;

  constructor(private readonly options: DictationOptions) {
    super({
      phase: 'idle',
      live: false,
      heard: '',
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
      if (this.onFinished) this.finished(text);
      else if (text) this.options.onText(text);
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

  /**
   * Stops and gives the text to the caller instead of to `onText`, for a message that
   * is sent while the microphone is on. Undefined when it failed or was cancelled.
   */
  finish(): Promise<string | undefined> {
    if (!this.request || this.onFinished) return Promise.resolve(undefined);
    const finished = new Promise<string | undefined>((resolve) => {
      this.onFinished = resolve;
    });
    if (this.get().phase === 'idle') this.cancel();
    else this.stop();
    return finished;
  }

  cancel(): void {
    if (!this.request) return;
    this.request.abort();
    this.current?.cancel();
    this.reset();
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
        language: this.options.language,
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

  private finished(text: string | undefined): void {
    this.onFinished?.(text);
    this.onFinished = undefined;
  }

  private reset(): void {
    this.finished(undefined);
    this.request = undefined;
    this.current = undefined;
    this.change({ phase: 'idle', live: false, heard: '' });
  }

  private change(changes: Partial<DictationState>): void {
    this.set({ ...this.get(), ...changes });
  }
}

/** The draft with the spoken words after it. */
export function addSpoken(draft: string, spoken: string, max: number): string {
  if (!spoken) return draft;
  return (draft.trim() ? `${draft.trimEnd()} ${spoken}` : spoken).slice(0, max);
}
