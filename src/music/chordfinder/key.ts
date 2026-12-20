import { Key, Note } from '@tonaljs/tonal';
import { pitchClass } from '../notes';

export type Mode = 'major' | 'minor';

export interface MusicalKey {
  /** Tonic spelled as a note name, e.g. "C", "F#", "Bb". */
  tonic: string;
  mode: Mode;
}

export const DEFAULT_KEY: MusicalKey = { tonic: 'C', mode: 'major' };

/** Tonics offered in the key picker, using the conventional spelling for each. */
export const MAJOR_TONICS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'] as const;
export const MINOR_TONICS = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'Eb', 'Bb', 'F', 'C', 'G', 'D'] as const;

export function keyLabel(key: MusicalKey): string {
  return `${prettyAccidentals(key.tonic)} ${key.mode}`;
}

export function sameKey(a: MusicalKey, b: MusicalKey): boolean {
  return a.mode === b.mode && Note.chroma(a.tonic) === Note.chroma(b.tonic);
}

/** Diatonic scale of the key (natural minor for minor keys). */
export function keyScale(key: MusicalKey): string[] {
  return key.mode === 'major' ? [...Key.majorKey(key.tonic).scale] : [...Key.minorKey(key.tonic).natural.scale];
}

/** Interval above the tonic used to spell each chromatic note: ♭2 ♭3 ♯4 ♭6 ♭7 (the usual borrowed degrees). */
const CHROMATIC_INTERVALS = ['1P', '2m', '2M', '3m', '3M', '4P', '4A', '5P', '6m', '6M', '7m', '7M'];

const spellerCache = new Map<string, string[]>();

/**
 * Spelling of each pitch class (0–11) in a key: diatonic notes use the key's
 * own names (F# in D major, Gb in Db major). In minor keys the raised 6th and
 * 7th are treated as diatonic too. Other notes are spelled by their degree
 * above the tonic (♭3, ♭6, ♭7, ♯4), so B♭ in G major, not A♯.
 */
export function pitchClassNames(key: MusicalKey): string[] {
  const id = `${key.tonic}:${key.mode}`;
  const cached = spellerCache.get(id);
  if (cached) return cached;

  const tonic = Note.chroma(key.tonic) ?? 0;
  const names = Array.from({ length: 12 }, (_, pc) => {
    let name = Note.pitchClass(Note.transpose(key.tonic, CHROMATIC_INTERVALS[pitchClass(pc - tonic)]!));
    if (/##|bb/.test(name)) name = Note.pitchClass(Note.simplify(name));
    return name;
  });

  const diatonic = keyScale(key);
  if (key.mode === 'minor') {
    const m = Key.minorKey(key.tonic);
    diatonic.push(m.melodic.scale[5]!, m.harmonic.scale[6]!);
  }
  for (const n of diatonic) {
    const pc = Note.chroma(n);
    if (pc !== undefined) names[pc] = n;
  }
  spellerCache.set(id, names);
  return names;
}

export function spellPitchClass(pc: number, key: MusicalKey): string {
  return pitchClassNames(key)[pitchClass(pc)]!;
}

/** Display form with real accidentals: "Bb" → "B♭", "F##" → "F𝄪". */
export function prettyAccidentals(name: string): string {
  return name
    .replace(/##/g, '𝄪')
    .replace(/#/g, '♯')
    .replace(/b/g, (m, i: number) => (i === 0 ? m : '♭'));
}
