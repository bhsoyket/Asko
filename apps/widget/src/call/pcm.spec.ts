import { describe, expect, it } from 'vitest';
import { Downsampler, fromBase64, toBase64 } from './pcm';

describe('Downsampler', () => {
  it('averages 48 kHz into 16 kHz, also across pieces', () => {
    const down = new Downsampler(48_000);
    expect(down.outputRate).toBe(16_000);
    const first = down.push(new Float32Array([0.5, 0.5, 0.5, 1, 1]));
    const second = down.push(new Float32Array([1, -1, -1, -1]));
    expect([...first, ...second]).toEqual([16_384, 32_767, -32_768]);
  });

  it('keeps the right number of samples for 44.1 kHz', () => {
    const down = new Downsampler(44_100);
    let total = 0;
    for (let i = 0; i < 100; i++)
      total += down.push(new Float32Array(441)).length;
    // The last one waits for the next piece.
    expect(16_000 - total).toBeLessThanOrEqual(1);
  });

  it('sends a slow microphone as it is', () => {
    const down = new Downsampler(8_000);
    expect(down.outputRate).toBe(8_000);
    expect(down.push(new Float32Array([0, 2])).length).toBe(2);
  });
});

describe('base64', () => {
  it('goes there and back', () => {
    const samples = new Int16Array([0, 16_384, -16_384, 32_767]);
    expect([...fromBase64(toBase64(samples))]).toEqual([
      0,
      0.5,
      -0.5,
      32_767 / 0x8000,
    ]);
  });
});
