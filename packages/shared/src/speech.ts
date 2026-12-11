import { z } from 'zod';
import { botIdSchema } from './bots.js';

/** One minute is enough for a question, and keeps the upload small. */
export const MAX_SPEECH_SECONDS = 60;

export const transcribeRequestSchema = z.strictObject({
  botId: botIdSchema,
  /** A recording of up to 1 MB as base64. See recordSpeech. */
  audio: z.base64().min(1).max(1_400_000),
});
export type TranscribeRequest = z.infer<typeof transcribeRequestSchema>;

/** The text is empty when nobody spoke. */
export const transcribeResponseSchema = z.object({ text: z.string() });

/** `denied`: the visitor or the site does not allow the microphone. */
export class MicrophoneError extends Error {
  constructor(
    readonly reason: 'denied' | 'unavailable',
    options?: ErrorOptions,
  ) {
    super(`Microphone ${reason}`, options);
  }
}

export interface SpeechRecording {
  /** Ends the recording. It also ends by itself after MAX_SPEECH_SECONDS. */
  stop(): void;
  /** Ends it and throws the recording away. */
  cancel(): void;
  /** The recording as base64, or nothing after cancel. */
  readonly audio: Promise<string | undefined>;
}

/** Asks for the microphone and starts recording. Throws MicrophoneError. */
export async function recordSpeech(): Promise<SpeechRecording> {
  const stream = await openMicrophone();
  const release = () => {
    for (const track of stream.getTracks()) track.stop();
  };
  try {
    return record(stream, release);
  } catch (cause) {
    release();
    throw new MicrophoneError('unavailable', { cause });
  }
}

async function openMicrophone(): Promise<MediaStream> {
  // Browsers leave these out on pages without HTTPS.
  if (!globalThis.navigator?.mediaDevices || !('MediaRecorder' in globalThis)) {
    throw new MicrophoneError('unavailable');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (cause) {
    const denied =
      cause instanceof DOMException &&
      (cause.name === 'NotAllowedError' || cause.name === 'SecurityError');
    throw new MicrophoneError(denied ? 'denied' : 'unavailable', { cause });
  }
}

function record(stream: MediaStream, release: () => void): SpeechRecording {
  // Plenty for speech. Safari would otherwise record at music quality.
  const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 32_000 });
  const pieces: Blob[] = [];
  let cancelled = false;

  const stop = () => {
    if (recorder.state !== 'inactive') recorder.stop();
  };
  const timer = setTimeout(stop, MAX_SPEECH_SECONDS * 1000);

  const audio = new Promise<string | undefined>((resolve, reject) => {
    recorder.addEventListener('dataavailable', ({ data }) => {
      pieces.push(data);
    });
    recorder.addEventListener('stop', () => {
      clearTimeout(timer);
      // Also turns off the recording sign of the browser.
      release();
      if (cancelled) resolve(undefined);
      else toBase64(new Blob(pieces)).then(resolve, reject);
    });
  });
  recorder.start();
  return {
    audio,
    stop,
    cancel() {
      cancelled = true;
      stop();
    },
  };
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('error', () =>
      reject(reader.error ?? new Error('Not readable')),
    );
    reader.addEventListener('load', () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      resolve(url.slice(url.indexOf(',') + 1));
    });
    reader.readAsDataURL(blob);
  });
}
