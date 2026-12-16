/**
 * Chords for the jam band: what they're made of, what they're called, Roman
 * numerals in a key, and recognising a chord from notes someone plays.
 */
import type { Key } from '../harmony';

export type { Key };

export type Quality = 'maj' | 'min' | '7' | 'm7' | 'maj7' | 'm7b5' | 'dim' | 'sus2' | 'sus4' | '5';

export interface Chord {
  /** Pitch class of the root, 0 = C. */
  root: number;
  quality: Quality;
}

export const INTERVALS: Record<Quality, readonly number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  m7b5: [0, 3, 6, 10],
  dim: [0, 3, 6],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  '5': [0, 7],
};

const SUFFIX: Record<Quality, string> = {
  maj: '',
  min: 'm',
  '7': '7',
  m7: 'm7',
  maj7: 'maj7',
  m7b5: 'm7♭5',
  dim: 'dim',
  sus2: 'sus2',
  sus4: 'sus4',
  '5': '5',
};
const SHARPS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
/** Keys whose scales are written with flats (major tonic / minor tonic). */
const FLAT_MAJOR = new Set([5, 10, 3, 8, 1]);
const FLAT_MINOR = new Set([2, 7, 0, 5, 10, 3]);

export const pc = (m: number) => ((m % 12) + 12) % 12;

function usesFlats(key: Key | null): boolean {
  return !!key && (key.minor ? FLAT_MINOR : FLAT_MAJOR).has(key.tonic);
}

/** Note letter, spelled to suit the key (B♭ in F major, A♯ in B major). */
export function pcName(p: number, key: Key | null = null): string {
  return (usesFlats(key) ? FLATS : SHARPS)[pc(p)]!;
}

export function chordName(c: Chord, key: Key | null = null): string {
  return pcName(c.root, key) + SUFFIX[c.quality];
}

export function keyName(key: Key): string {
  return `${pcName(key.tonic, key)} ${key.minor ? 'minor' : 'major'}`;
}

export function sameChord(a: Chord | null, b: Chord | null): boolean {
  return a === b || (!!a && !!b && a.root === b.root && a.quality === b.quality);
}

export const sameKey = (a: Key | null, b: Key | null) => !!a && !!b && a.tonic === b.tonic && a.minor === b.minor;

export function chordPcs(c: Chord): number[] {
  return INTERVALS[c.quality].map((i) => pc(c.root + i));
}

/** Minor-sounding chords (for matching chords loosely: C and C7 are the same harmony, C and Cm aren't). */
export const isMinorish = (c: Chord) =>
  c.quality === 'min' || c.quality === 'm7' || c.quality === 'm7b5' || c.quality === 'dim';

const DEGREES: Record<string, number> = { i: 0, ii: 2, iii: 4, iv: 5, v: 7, vi: 9, vii: 11 };

/**
 * One Roman-numeral chord in a key: upper case is major, lower case minor.
 * "V7" dominant seventh, "ii7" minor seventh, "Imaj7", "iiø" half-diminished,
 * "I5" power chord, "bVII" flat seven, "vii°" diminished.
 */
export function parseRoman(token: string, key: Key): Chord {
  const m = /^([b#♭♯]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(maj7|ø|°|7|5)?$/.exec(token);
  if (!m) throw new Error(`Bad chord "${token}"`);
  const shift = m[1] === 'b' || m[1] === '♭' ? -1 : m[1] ? 1 : 0;
  const upper = m[2] === m[2]!.toUpperCase();
  const suffix = m[3];
  let quality: Quality;
  if (suffix === 'maj7') quality = 'maj7';
  else if (suffix === 'ø') quality = 'm7b5';
  else if (suffix === '°') quality = 'dim';
  else if (suffix === '5') quality = '5';
  else if (suffix === '7') quality = upper ? '7' : 'm7';
  else quality = upper ? 'maj' : 'min';
  return { root: pc(key.tonic + DEGREES[m[2]!.toLowerCase()]! + shift), quality };
}

/** The chord built on a step of the key, using only notes from the key (the 7th step kept simple). */
export function diatonicChord(root: number, key: Key | null): Chord {
  const r = pc(root);
  if (!key) return { root: r, quality: 'maj' };
  const d = pc(r - key.tonic);
  const minorSteps = key.minor ? [0, 5] : [2, 4, 9];
  const majorSteps = key.minor ? [3, 7, 8, 10] : [0, 5, 7];
  if (minorSteps.includes(d)) return { root: r, quality: 'min' };
  if (majorSteps.includes(d)) return { root: r, quality: 'maj' };
  return { root: r, quality: d === (key.minor ? 2 : 11) ? 'min' : 'maj' };
}

const QUALITY_PRIOR: Partial<Record<Quality, number>> = { maj: 0.2, min: 0.2, '7': 0.1, m7: 0.1, maj7: 0.05 };
const RECOGNISED: readonly Quality[] = ['maj', 'min', '7', 'm7', 'maj7', 'm7b5', 'dim', 'sus4', 'sus2', '5'];

/**
 * What chord are these notes? One note gives the key's chord on that note;
 * two notes a fifth apart likewise; otherwise the chord that contains every
 * note, preferring the lowest note as the root.
 */
export function recognizeChord(midis: readonly number[], key: Key | null): Chord | null {
  if (midis.length === 0) return null;
  const bass = pc(Math.min(...midis));
  const pcs = [...new Set(midis.map(pc))];
  if (pcs.length === 1) return diatonicChord(bass, key);

  let best: Chord | null = null;
  let bestScore = -Infinity;
  for (let root = 0; root < 12; root++) {
    for (const quality of RECOGNISED) {
      const tones = chordPcs({ root, quality });
      if (!pcs.every((p) => tones.includes(p))) continue;
      const score = -(tones.length - pcs.length) + (root === bass ? 1 : 0) + (QUALITY_PRIOR[quality] ?? 0);
      if (score > bestScore) {
        bestScore = score;
        best = { root, quality };
      }
    }
  }
  if (!best) return diatonicChord(bass, key);
  // A bare fifth doesn't say major or minor: let the key decide.
  return best.quality === '5' ? diatonicChord(best.root, key) : best;
}

/** Notes that always sound good in a key: its five-note (pentatonic) scale, plus the blue note in the blues. */
export function safeNotes(key: Key, blues: boolean): number[] {
  const steps = key.minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
  if (blues) steps.push(key.minor ? 6 : 3);
  return steps.map((s) => pc(key.tonic + s));
}
