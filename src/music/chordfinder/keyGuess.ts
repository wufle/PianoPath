import { Key, Note } from '@tonaljs/tonal';
import { chordPitchClasses, type ChordId } from './chordName';
import { chordQuality, hasSeventh } from './harmony';
import { MAJOR_TONICS, MINOR_TONICS, type MusicalKey } from './key';
import { pitchClass } from '../notes';

export interface KeyGuess {
  key: MusicalKey;
  /** 0–1: how clearly this key beats the runner-up. */
  confidence: number;
}

/** How many recent chords to consider. */
export const KEY_WINDOW = 8;

function keyPcs(key: MusicalKey): Set<number> {
  const scale =
    key.mode === 'major'
      ? Key.majorKey(key.tonic).scale
      : [...Key.minorKey(key.tonic).natural.scale, Key.minorKey(key.tonic).harmonic.scale[6]!];
  return new Set(scale.map((n) => Note.chroma(n) ?? 0));
}

const ALL_KEYS: MusicalKey[] = [
  ...MAJOR_TONICS.map((tonic) => ({ tonic, mode: 'major' as const })),
  ...MINOR_TONICS.map((tonic) => ({ tonic, mode: 'minor' as const })),
];

function scoreKey(key: MusicalKey, chords: readonly ChordId[]): number {
  const pcs = keyPcs(key);
  const tonic = Note.chroma(key.tonic) ?? 0;
  const tonicQuality = key.mode === 'major' ? 'major' : 'minor';
  let score = 0;
  chords.forEach((c, i) => {
    const weight = 0.6 + (0.4 * (i + 1)) / chords.length; // recent chords count more
    const tones = chordPitchClasses(c);
    const inKey = tones.filter((pc) => pcs.has(pc)).length / tones.length;
    score += weight * (inKey === 1 ? 1.5 : inKey);
    const root = pitchClass(c.rootPc);
    const q = chordQuality(c.type);
    // The home chord itself, but only if it fits the key (G7 is not home in G major).
    if (root === tonic && q === tonicQuality && inKey === 1) score += weight * 1.2;
    if (root === pitchClass(tonic + 7) && q === 'major') score += weight * (hasSeventh(c.type) ? 0.8 : 0.4); // its dominant
    if (root === pitchClass(tonic + 5) && q === (key.mode === 'major' ? 'major' : 'minor')) score += weight * 0.3;
  });
  // Blues: dominant sevenths on both I and IV mark the key, even though neither fits it.
  const isDom = (c: ChordId, root: number) =>
    pitchClass(c.rootPc) === root &&
    chordQuality(c.type) === 'major' &&
    hasSeventh(c.type) &&
    !c.type.startsWith('maj');
  if (
    key.mode === 'major' &&
    chords.some((c) => isDom(c, tonic)) &&
    chords.some((c) => isDom(c, pitchClass(tonic + 5)))
  ) {
    score += 2;
  }
  // The first and last chords of a phrase are often the home chord.
  const last = chords.at(-1);
  const first = chords[0];
  for (const c of [first, last]) {
    const fits = c && chordPitchClasses(c).every((pc) => pcs.has(pc));
    if (c && fits && pitchClass(c.rootPc) === tonic && chordQuality(c.type) === tonicQuality) score += 0.5;
  }
  return score;
}

/**
 * Guess the key from recent chords by matching them against every major and
 * minor key. Returns null when there are no chords to go on.
 */
export function guessKey(history: readonly ChordId[]): KeyGuess | null {
  const chords = history.slice(-KEY_WINDOW);
  if (chords.length === 0) return null;
  const ranked = ALL_KEYS.map((key) => ({ key, score: scoreKey(key, chords) })).sort((a, b) => b.score - a.score);
  const [best, second] = ranked;
  if (!best || best.score <= 0) return null;
  const confidence = second ? Math.max(0, Math.min(1, (best.score - second.score) / best.score)) : 1;
  return { key: best.key, confidence };
}
