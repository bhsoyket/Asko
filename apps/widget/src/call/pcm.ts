/** What Gemini Live listens to best. It answers at 24 kHz. */
export const INPUT_RATE = 16_000;
export const OUTPUT_RATE = 24_000;

/**
 * Turns the microphone's samples (often 48 kHz) into 16-bit samples at 16 kHz.
 * Each output sample is the average of the input it stands for, which also keeps out
 * the hiss that dropping samples would make. Keeps its place between pieces.
 */
export class Downsampler {
  private readonly step: number;
  private filled = 0;
  private sum = 0;
  private count = 0;

  constructor(readonly inputRate: number) {
    // A microphone slower than 16 kHz is sent as it is.
    this.step = Math.max(inputRate / INPUT_RATE, 1);
  }

  get outputRate(): number {
    return Math.round(this.inputRate / this.step);
  }

  push(input: Float32Array): Int16Array {
    const out = new Int16Array(Math.ceil(input.length / this.step) + 1);
    let n = 0;
    for (const sample of input) {
      this.sum += sample;
      this.count++;
      this.filled++;
      if (this.filled >= this.step) {
        out[n++] = toInt16(this.sum / this.count);
        this.filled -= this.step;
        this.sum = 0;
        this.count = 0;
      }
    }
    return out.subarray(0, n);
  }
}

function toInt16(sample: number): number {
  const clamped = Math.max(-1, Math.min(1, sample));
  return Math.round(clamped * (clamped < 0 ? 0x8000 : 0x7fff));
}

export function toBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(
    samples.buffer,
    samples.byteOffset,
    samples.byteLength,
  );
  let binary = '';
  // In pieces, because a long argument list overflows the stack.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** Gemini's 16-bit little-endian samples, as the Web Audio API wants them. */
export function fromBase64(data: string): Float32Array<ArrayBuffer> {
  const binary = atob(data);
  const view = new DataView(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++)
    view.setUint8(i, binary.charCodeAt(i));
  const out = new Float32Array(Math.floor(binary.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return out;
}
