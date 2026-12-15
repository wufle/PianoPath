/** MIDI note helpers. MIDI 60 is middle C (C4). */

const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;
const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);
/** Index of each pitch class among the seven white keys (black keys take the white key below). */
const WHITE_INDEX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6] as const;
const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export const MIDDLE_C = 60;

export function pitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

export function isBlack(midi: number): boolean {
  return BLACK_PITCH_CLASSES.has(pitchClass(midi));
}

export function octave(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

export function noteName(midi: number): string {
  return SHARP_NAMES[pitchClass(midi)]!;
}

export function noteNameWithOctave(midi: number): string {
  return `${noteName(midi)}${octave(midi)}`;
}

/** Number of white keys below this one, counting from MIDI 0. */
export function whiteIndex(midi: number): number {
  return Math.floor(midi / 12) * 7 + WHITE_INDEX[pitchClass(midi)]!;
}

/** Parse "C", "F#", "Bb3", "C5". Notes without an octave use `defaultOctave`. */
export function parseNote(text: string, defaultOctave = 4): number | null {
  const m = /^([A-G])([#b]?)(\d)?$/.exec(text);
  if (!m) return null;
  const base = LETTERS[m[1]!]!;
  const accidental = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const oct = m[3] !== undefined ? Number(m[3]) : defaultOctave;
  return (oct + 1) * 12 + base + accidental;
}

export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function freqToMidi(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}
