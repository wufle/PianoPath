/**
 * Working out the key from notes as they're played (no audio here, so it can
 * be tested). Times are in seconds.
 */
import { isBlack } from '../notes';
import { pc, sameKey, type Key } from './chords';

// Krumhansl–Kessler key profiles: how much each scale step "belongs" to a key.
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlation(a: readonly number[], b: readonly number[]): number {
  const n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i]! - ma) * (b[i]! - mb);
    da += (a[i]! - ma) ** 2;
    db += (b[i]! - mb) ** 2;
  }
  return da === 0 || db === 0 ? 0 : num / Math.sqrt(da * db);
}

export interface KeyGuess {
  key: Key;
  /** Score of the best key (correlation, about −1 to 1). */
  score: number;
  /** Score of every key: index tonic + (minor ? 12 : 0). */
  scores: number[];
}

export const keyIndex = (k: Key) => k.tonic + (k.minor ? 12 : 0);

/**
 * Collects the notes the player plays, with recent and long notes counting
 * most, and guesses the key from them.
 */
export class KeyTracker {
  private weights = new Array<number>(12).fill(0);
  private onsets = 0;
  private starts = new Map<number, number>();
  private last = 0;

  /** Seconds for old notes to fade to about a third of their weight. */
  constructor(private memory = 20) {}

  private decay(t: number): void {
    const dt = Math.max(0, t - this.last);
    this.last = Math.max(this.last, t);
    if (dt === 0) return;
    const k = Math.exp(-dt / this.memory);
    for (let i = 0; i < 12; i++) this.weights[i]! *= k;
    this.onsets *= k;
  }

  /** Low notes are usually the bass, which says most about the key. */
  private boost(midi: number): number {
    return midi < 55 ? 1.5 : 1;
  }

  noteOn(midi: number, t: number): void {
    this.decay(t);
    this.starts.set(midi, t);
    this.weights[pc(midi)]! += 0.35 * this.boost(midi);
    this.onsets += 1;
  }

  noteOff(midi: number, t: number): void {
    const start = this.starts.get(midi);
    if (start === undefined) return;
    this.starts.delete(midi);
    this.decay(t);
    this.weights[pc(midi)]! += Math.min(1.5, Math.max(0, t - start)) * this.boost(midi);
  }

  /** Notes heard recently (fades over time). */
  get recentNotes(): number {
    return this.onsets;
  }

  reset(): void {
    this.weights.fill(0);
    this.onsets = 0;
    this.starts.clear();
  }

  /**
   * Best guess at the key, or null until a few notes have been played.
   * `preferMinor` tips close calls (a song using only white keys could be
   * C major or A minor) towards minor, for styles that usually are.
   */
  guess(t: number, preferMinor = false): KeyGuess | null {
    this.decay(t);
    if (this.onsets < 3.5) return null;
    const w = this.weights;
    const max = Math.max(...w);
    if (max <= 0) return null;
    const distinct = w.filter((x) => x > max * 0.08).length;
    const scores: number[] = [];
    for (const minor of [false, true]) {
      const profile = minor ? MINOR_PROFILE : MAJOR_PROFILE;
      for (let tonic = 0; tonic < 12; tonic++) {
        const rotated = w.map((_, p) => profile[(p - tonic + 12) % 12]!);
        // Close calls go to major (most tunes children play are), unless the style is usually minor.
        scores.push(correlation(w, rotated) + (minor ? (preferMinor ? 0.03 : -0.03) : 0));
      }
    }
    let best = 0;
    if (distinct < 3) {
      // Only one or two different notes: the loudest one is home.
      best = w.indexOf(max) + (preferMinor ? 12 : 0);
    } else {
      for (let i = 1; i < 24; i++) if (scores[i]! > scores[best]! + 1e-9) best = i;
    }
    return { key: { tonic: best % 12, minor: best >= 12 }, score: scores[best]!, scores };
  }
}

/**
 * Holds on to a key until the player has clearly moved to another one, so
 * the band doesn't jump about on every passing note.
 */
export class KeyFollower {
  key: Key | null = null;
  private pending: Key | null = null;
  private votes = 0;

  /** How much better a new key must score, and how many checks in a row it must win. */
  constructor(
    private margin = 0.12,
    private needed = 2,
  ) {}

  /** Start from a likely key (a guess from white keys), so the tracker has to clearly beat it. */
  seed(key: Key): void {
    if (!this.key) this.key = key;
  }

  /** Returns the new key when it changes, otherwise null. */
  update(guess: KeyGuess | null): Key | null {
    if (!guess) return null;
    if (!this.key) {
      this.key = guess.key;
      return this.key;
    }
    if (sameKey(guess.key, this.key) || guess.score - guess.scores[keyIndex(this.key)]! < this.margin) {
      this.pending = null;
      this.votes = 0;
      return null;
    }
    if (sameKey(guess.key, this.pending)) this.votes++;
    else {
      this.pending = guess.key;
      this.votes = 1;
    }
    if (this.votes < this.needed) return null;
    this.key = guess.key;
    this.pending = null;
    this.votes = 0;
    return this.key;
  }

  reset(): void {
    this.key = null;
    this.pending = null;
    this.votes = 0;
  }
}

/**
 * Before the band knows the key: white keys alone are most likely C major
 * (so a lone A means A minor, like in the songs children learn first).
 */
export function fallbackKey(notes: Iterable<number>): Key | null {
  const list = [...notes];
  return list.length > 0 && list.every((m) => !isBlack(m)) ? { tonic: 0, minor: false } : null;
}
