/**
 * Single-note pitch detection from a microphone, for acoustic pianos with no
 * MIDI. Good enough for beginner melodies (one note at a time); chords are
 * not detected.
 */
import { freqToMidi } from '../music/notes';

export interface Pitch {
  freq: number;
  /** 0–1: how clearly periodic the sound is. */
  clarity: number;
}

/** Root-mean-square level of a buffer. */
export function rms(buf: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i]! * buf[i]!;
  return Math.sqrt(sum / buf.length);
}

/**
 * McLeod pitch method (normalised square difference). Picks the first strong
 * peak, which favours the fundamental over louder overtones.
 */
export function detectPitch(buf: Float32Array, sampleRate: number, minFreq = 60, maxFreq = 1400): Pitch | null {
  const n = buf.length;
  const maxLag = Math.min(n - 1, Math.floor(sampleRate / minFreq));
  const minLag = Math.max(1, Math.floor(sampleRate / maxFreq));
  const nsdf = new Float32Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) {
    let acf = 0;
    let energy = 0;
    for (let i = 0; i + lag < n; i++) {
      const a = buf[i]!;
      const b = buf[i + lag]!;
      acf += a * b;
      energy += a * a + b * b;
    }
    nsdf[lag] = energy > 0 ? (2 * acf) / energy : 0;
  }

  // Collect the highest point of each positive region after the first zero crossing.
  const peaks: number[] = [];
  let lag = 1;
  while (lag <= maxLag && nsdf[lag]! > 0) lag++;
  for (; lag <= maxLag; lag++) {
    if (nsdf[lag]! <= 0) continue;
    let best = lag;
    while (lag <= maxLag && nsdf[lag]! > 0) {
      if (nsdf[lag]! > nsdf[best]!) best = lag;
      lag++;
    }
    if (best >= minLag) peaks.push(best);
  }
  if (peaks.length === 0) return null;

  const highest = Math.max(...peaks.map((p) => nsdf[p]!));
  const chosen = peaks.find((p) => nsdf[p]! >= highest * 0.9)!;

  // Parabolic interpolation for a finer period.
  const y0 = nsdf[chosen - 1] ?? nsdf[chosen]!;
  const y1 = nsdf[chosen]!;
  const y2 = nsdf[chosen + 1] ?? nsdf[chosen]!;
  const denom = y0 - 2 * y1 + y2;
  const shift = denom !== 0 ? (0.5 * (y0 - y2)) / denom : 0;
  const period = chosen + shift;
  return { freq: sampleRate / period, clarity: y1 };
}

export type TrackerEvent = { type: 'on' | 'off'; midi: number };

export interface TrackerOptions {
  /** Minimum level to count as a note. */
  threshold: number;
  minClarity: number;
  /** Consecutive frames with the same note before it counts. */
  stableFrames: number;
}

/**
 * Turns a stream of (pitch, level) frames into note on/off events. A new note
 * starts when the pitch changes or the same note is struck again (a jump in level).
 */
export class NoteTracker {
  private opts: TrackerOptions;
  private current: number | null = null;
  private candidate: number | null = null;
  private count = 0;
  private quietest = 0;
  /** Frames since the current note started (ignore its own attack as a re-strike). */
  private sinceOn = 0;

  constructor(opts: Partial<TrackerOptions> = {}) {
    this.opts = { threshold: 0.01, minClarity: 0.8, stableFrames: 2, ...opts };
  }

  setThreshold(t: number): void {
    this.opts.threshold = t;
  }

  /** Multiplies the threshold for a while (Ghost House listens for softer notes). */
  scale = 1;

  frame(pitch: Pitch | null, level: number): TrackerEvent[] {
    const out: TrackerEvent[] = [];
    const { minClarity, stableFrames } = this.opts;
    const threshold = this.opts.threshold * this.scale;

    if (level < threshold * 0.6) {
      if (this.current !== null) out.push({ type: 'off', midi: this.current });
      this.current = null;
      this.candidate = null;
      this.count = 0;
      this.quietest = level;
      return out;
    }

    this.sinceOn++;
    // Same note struck again: the level jumps well above where it had decayed to.
    if (this.current !== null && this.sinceOn > 4 && level > Math.max(threshold, this.quietest * 2.2)) {
      const midi = pitch && pitch.clarity >= minClarity ? Math.round(freqToMidi(pitch.freq)) : null;
      if (midi === this.current) {
        out.push({ type: 'off', midi }, { type: 'on', midi });
        this.quietest = level;
        this.sinceOn = 0;
        return out;
      }
    }
    this.quietest = this.current === null ? level : Math.min(this.quietest, level);

    if (level < threshold || !pitch || pitch.clarity < minClarity) return out;
    const midi = Math.round(freqToMidi(pitch.freq));
    if (midi === this.current) {
      this.candidate = null;
      this.count = 0;
      return out;
    }
    if (midi === this.candidate) this.count++;
    else {
      this.candidate = midi;
      this.count = 1;
    }
    if (this.count >= stableFrames) {
      if (this.current !== null) out.push({ type: 'off', midi: this.current });
      out.push({ type: 'on', midi });
      this.current = midi;
      this.candidate = null;
      this.count = 0;
      this.quietest = level;
      this.sinceOn = 0;
    }
    return out;
  }
}
