import { describe, expect, it } from 'vitest';
import { NoteTracker, detectPitch, rms } from './pitch';

const SR = 44100;

/** A piano-ish tone: fundamental plus a few overtones. */
function tone(freq: number, n = 1024, amp = 0.3): Float32Array {
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    buf[i] =
      amp *
      (Math.sin(2 * Math.PI * freq * t) +
        0.6 * Math.sin(2 * Math.PI * 2 * freq * t) +
        0.3 * Math.sin(2 * Math.PI * 3 * freq * t));
  }
  return buf;
}

describe('detectPitch', () => {
  it.each([
    [130.81, 48],
    [261.63, 60],
    [329.63, 64],
    [523.25, 72],
    [880, 81],
  ])('finds %f Hz', (freq, midi) => {
    const p = detectPitch(tone(freq), SR, 80);
    expect(p).not.toBeNull();
    expect(Math.round(69 + 12 * Math.log2(p!.freq / 440))).toBe(midi);
    expect(p!.clarity).toBeGreaterThan(0.9);
  });

  it('returns nothing useful for noise', () => {
    const buf = new Float32Array(1024).map(() => Math.random() - 0.5);
    const p = detectPitch(buf, SR, 80);
    expect(p === null || p.clarity < 0.8).toBe(true);
  });
});

describe('NoteTracker', () => {
  const frame = (t: NoteTracker, freq: number | null, level: number) =>
    t.frame(freq ? { freq, clarity: 0.95 } : null, level);

  it('starts a note after it is stable and stops on silence', () => {
    const t = new NoteTracker({ threshold: 0.01, stableFrames: 2 });
    expect(frame(t, 261.63, 0.1)).toEqual([]);
    expect(frame(t, 261.63, 0.1)).toEqual([{ type: 'on', midi: 60 }]);
    expect(frame(t, 261.63, 0.08)).toEqual([]);
    expect(frame(t, null, 0.001)).toEqual([{ type: 'off', midi: 60 }]);
  });

  it('moves to a new note when the pitch changes', () => {
    const t = new NoteTracker({ stableFrames: 2 });
    frame(t, 261.63, 0.1);
    frame(t, 261.63, 0.1);
    frame(t, 293.66, 0.1);
    expect(frame(t, 293.66, 0.1)).toEqual([
      { type: 'off', midi: 60 },
      { type: 'on', midi: 62 },
    ]);
  });

  it('notices the same note struck again', () => {
    const t = new NoteTracker({ stableFrames: 2 });
    frame(t, 261.63, 0.2);
    frame(t, 261.63, 0.2);
    for (let i = 0; i < 6; i++) frame(t, 261.63, 0.2 * 0.7 ** i);
    expect(frame(t, 261.63, 0.25)).toEqual([
      { type: 'off', midi: 60 },
      { type: 'on', midi: 60 },
    ]);
  });

  it('does not mistake a note’s own attack for a re-strike', () => {
    const t = new NoteTracker({ stableFrames: 2 });
    frame(t, 261.63, 0.02);
    frame(t, 261.63, 0.02);
    expect(frame(t, 261.63, 0.1)).toEqual([]);
  });

  it('rms of a full-scale sine is about 0.707', () => {
    const buf = new Float32Array(4410).map((_, i) => Math.sin((2 * Math.PI * 100 * i) / SR));
    expect(rms(buf)).toBeCloseTo(0.707, 2);
  });
});
