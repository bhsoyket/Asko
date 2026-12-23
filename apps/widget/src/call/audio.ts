import { MicrophoneError, openMicrophone } from '@asko/shared/browser';
import { Downsampler, fromBase64, OUTPUT_RATE, toBase64 } from './pcm';

/** The microphone and the speaker of one call. */
export interface CallAudio {
  /** Base64 16-bit samples, and the mime type Gemini needs for them. */
  listen(onAudio: (data: string, mimeType: string) => void): void;
  setMuted(muted: boolean): void;
  play(data: string): void;
  /** The visitor started talking: what is still queued must not be said. */
  interrupt(): void;
  /** True while something is being said. */
  readonly speaking: boolean;
  onSpeakingChange: (speaking: boolean) => void;
  close(): void;
}

/** Sends about ten pieces a second: small enough to feel live. */
const PIECE_SAMPLES = 2048;

// Runs on the audio thread. A file of its own would need a second download.
const CAPTURE = `class Capture extends AudioWorkletProcessor {
  constructor() { super(); this.buffer = new Float32Array(${PIECE_SAMPLES}); this.length = 0; }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) {
      for (let i = 0; i < channel.length; i++) {
        this.buffer[this.length++] = channel[i];
        if (this.length === this.buffer.length) { this.port.postMessage(this.buffer.slice()); this.length = 0; }
      }
    }
    return true;
  }
}
registerProcessor('asko-capture', Capture);`;

/**
 * Call it straight from the click: browsers let a page play sound only after the
 * visitor did something. Throws MicrophoneError.
 */
export function openCallAudio(): Promise<CallAudio> {
  // Before the first await, which would end the click.
  const output = new AudioContext({ sampleRate: OUTPUT_RATE });
  const input = new AudioContext();
  return start(input, output).catch(async (error: unknown) => {
    await Promise.allSettled([input.close(), output.close()]);
    throw error;
  });
}

async function start(
  input: AudioContext,
  output: AudioContext,
): Promise<CallAudio> {
  // Browsers cancel the echo of the bot's voice, so it does not hear itself.
  const stream = await openMicrophone();
  const [track] = stream.getAudioTracks();
  try {
    const url = URL.createObjectURL(
      new Blob([CAPTURE], { type: 'text/javascript' }),
    );
    try {
      await input.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (cause) {
    // A site whose security policy forbids this cannot have calls.
    for (const t of stream.getTracks()) t.stop();
    throw new MicrophoneError('unavailable', { cause });
  }
  await Promise.all([input.resume(), output.resume()]);

  const source = input.createMediaStreamSource(stream);
  const capture = new AudioWorkletNode(input, 'asko-capture');
  source.connect(capture);
  const down = new Downsampler(input.sampleRate);
  const mimeType = `audio/pcm;rate=${down.outputRate}`;
  let muted = false;
  let onAudio: ((data: string, mimeType: string) => void) | undefined;
  capture.port.addEventListener('message', ({ data }: MessageEvent) => {
    if (muted || !onAudio || !(data instanceof Float32Array)) return;
    const samples = down.push(data);
    if (samples.length > 0) onAudio(toBase64(samples), mimeType);
  });
  // Needed when the port is listened to with addEventListener.
  capture.port.start();

  const playing = new Set<AudioBufferSourceNode>();
  let nextStart = 0;

  const audio: CallAudio = {
    listen(listener) {
      onAudio = listener;
    },
    setMuted(value) {
      muted = value;
      if (track) track.enabled = !value;
    },
    play(data) {
      const samples = fromBase64(data);
      if (samples.length === 0) return;
      const buffer = output.createBuffer(1, samples.length, OUTPUT_RATE);
      buffer.copyToChannel(samples, 0);
      const node = output.createBufferSource();
      node.buffer = buffer;
      node.connect(output.destination);
      // Each piece starts where the last one ends, so there are no gaps.
      nextStart = Math.max(nextStart, output.currentTime);
      node.start(nextStart);
      nextStart += buffer.duration;
      const wasSpeaking = playing.size > 0;
      playing.add(node);
      if (!wasSpeaking) audio.onSpeakingChange(true);
      node.addEventListener('ended', () => {
        // Not when it was stopped by interrupt, which says so itself.
        if (playing.delete(node) && playing.size === 0) {
          audio.onSpeakingChange(false);
        }
      });
    },
    interrupt() {
      const stopped = [...playing];
      playing.clear();
      for (const node of stopped) node.stop();
      const wasSpeaking = stopped.length > 0;
      nextStart = 0;
      if (wasSpeaking) audio.onSpeakingChange(false);
    },
    get speaking() {
      return playing.size > 0;
    },
    onSpeakingChange: () => {},
    close() {
      audio.interrupt();
      onAudio = undefined;
      capture.port.close();
      source.disconnect();
      for (const t of stream.getTracks()) t.stop();
      void input.close();
      void output.close();
    },
  };
  return audio;
}
