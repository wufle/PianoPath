/**
 * Backing music: work out a song's key, choose a chord for each bar that fits
 * the tune, and turn the chords into a gentle accompaniment with a soft beat.
 */
import { bars } from './practice';
import type { Song } from './song';

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10, 11]; // harmonic and natural sevenths both count
const pcOf = (m: number) => ((m % 12) + 12) % 12;

export interface Key {
  tonic: number;
  minor: boolean;
}

export function keyName(k: Key): string {
  return `${NAMES[k.tonic]} ${k.minor ? 'minor' : 'major'}`;
}

/** Score every key by how well the notes sit in it; the last note is a strong hint. */
export function detectKey(song: Pick<Song, 'notes'>): Key {
  const weight = new Array<number>(12).fill(0);
  for (const n of song.notes) weight[pcOf(n.midi)]! += n.dur;
  const lastStart = Math.max(...song.notes.map((n) => n.start));
  const lastPcs = new Set(song.notes.filter((n) => n.start === lastStart).map((n) => pcOf(n.midi)));
  const lowestLast = pcOf(Math.min(...song.notes.filter((n) => n.start === lastStart).map((n) => n.midi)));

  let best: Key = { tonic: 0, minor: false };
  let bestScore = -Infinity;
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const minor of [false, true]) {
      const scale = (minor ? MINOR : MAJOR).map((d) => (tonic + d) % 12);
      const third = (tonic + (minor ? 3 : 4)) % 12;
      const fifth = (tonic + 7) % 12;
      let score = 0;
      for (let pc = 0; pc < 12; pc++) {
        const w = weight[pc]!;
        if (pc === tonic) score += w * 2;
        else if (pc === fifth) score += w * 1.6;
        else if (pc === third) score += w * 1.5;
        else if (scale.includes(pc)) score += w;
        else score -= w * 1.5;
      }
      if (lowestLast === tonic) score += 6;
      else if (lastPcs.has(tonic)) score += 3;
      if (score > bestScore + 1e-9) {
        bestScore = score;
        best = { tonic, minor };
      }
    }
  }
  return best;
}

export interface Chord {
  /** Beat where the chord starts. */
  start: number;
  dur: number;
  root: number;
  minor: boolean;
  name: string;
}

interface Candidate {
  degree: number;
  minor: boolean;
  prior: number;
}

const MAJOR_CHORDS: Candidate[] = [
  { degree: 0, minor: false, prior: 0.35 }, // I
  { degree: 7, minor: false, prior: 0.25 }, // V
  { degree: 5, minor: false, prior: 0.2 }, // IV
  { degree: 9, minor: true, prior: 0.05 }, // vi
  { degree: 2, minor: true, prior: 0 }, // ii
];
const MINOR_CHORDS: Candidate[] = [
  { degree: 0, minor: true, prior: 0.35 }, // i
  { degree: 7, minor: false, prior: 0.25 }, // V
  { degree: 5, minor: true, prior: 0.2 }, // iv
  { degree: 8, minor: false, prior: 0.05 }, // VI
  { degree: 3, minor: false, prior: 0 }, // III
];

function triad(root: number, minor: boolean): number[] {
  return [root, (root + (minor ? 3 : 4)) % 12, (root + 7) % 12];
}

/** One chord per bar: simple and steady, which suits beginner tunes. */
export function harmonize(song: Song, key: Key = detectKey(song)): Chord[] {
  const options = key.minor ? MINOR_CHORDS : MAJOR_CHORDS;
  const list = bars(song);
  const chords: Chord[] = [];

  const best = (start: number, end: number, isLast: boolean): Candidate | null => {
    const notes = song.notes.filter((n) => n.start < end - 1e-9 && n.start + n.dur > start + 1e-9);
    if (notes.length === 0) return null;
    let top: Candidate | null = null;
    let topScore = -Infinity;
    for (const c of options) {
      const tones = triad((key.tonic + c.degree) % 12, c.minor);
      let score = c.prior;
      for (const n of notes) {
        const overlap = Math.min(end, n.start + n.dur) - Math.max(start, n.start);
        const strong = Math.abs(n.start - start) < 1e-9 ? 1.6 : 1;
        // Left-hand notes are usually the bass: weigh them more.
        const bass = n.hand === 'L' ? 1.5 : 1;
        score += overlap * strong * bass * (tones.includes(pcOf(n.midi)) ? 1 : -0.7);
      }
      if (isLast && c.degree === 0) score += 2;
      if (score > topScore) {
        topScore = score;
        top = c;
      }
    }
    return top;
  };

  const push = (c: Candidate | null, start: number, dur: number) => {
    const prev = chords[chords.length - 1];
    const pick = c ?? (prev ? { degree: (prev.root - key.tonic + 12) % 12, minor: prev.minor, prior: 0 } : options[0]!);
    const root = (key.tonic + pick.degree) % 12;
    if (prev && prev.root === root && prev.minor === pick.minor && Math.abs(prev.start + prev.dur - start) < 1e-9) {
      prev.dur += dur; // same chord continues
      return;
    }
    chords.push({ start, dur, root, minor: pick.minor, name: NAMES[root]! + (pick.minor ? 'm' : '') });
  };

  list.forEach((b, i) => push(best(b.start, b.end, i === list.length - 1), b.start, b.end - b.start));
  return chords;
}

export type BackingKind = 'chord' | 'bass' | 'kick' | 'snare' | 'clap' | 'hat';

/** Accompaniment styles. Modern styles only change 4-beat songs; others use Classic. */
export type BackingStyle = 'classic' | 'pop' | 'hiphop' | 'dance';

export const BACKING_STYLES: { id: BackingStyle; name: string }[] = [
  { id: 'classic', name: 'Classic' },
  { id: 'pop', name: 'Pop' },
  { id: 'hiphop', name: 'Hip-hop' },
  { id: 'dance', name: 'Dance' },
];

export const isBackingStyle = (v: unknown): v is BackingStyle => BACKING_STYLES.some((b) => b.id === v);

export interface BackingEvent {
  start: number;
  dur: number;
  kind: BackingKind;
  midis: number[];
  /** 0–127. */
  velocity: number;
}

/** Chord tones in the octave below middle C (C3–B3), under the tune. */
function voicing(c: Chord): number[] {
  return triad(c.root, c.minor)
    .map((pc) => 48 + pc)
    .sort((a, b) => a - b);
}

/** One bar of a style. Beats are counted from 0 within the bar. */
interface Pattern {
  /** [beat, length, octave up?] */
  bass: [number, number, boolean?][];
  /** [beat, length, velocity] */
  chord: [number, number, number][];
  kick: number[];
  snare: number[];
  clap: number[];
  /** [beat, velocity] */
  hat: [number, number][];
}

const eighths = (on: number, off: number): [number, number][] =>
  [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((b) => [b, b % 1 === 0 ? on : off]);

const FOUR_FOUR: Record<BackingStyle, Pattern> = {
  classic: {
    bass: [[0, 4]],
    chord: [
      [0, 2, 42],
      [2, 2, 34],
    ],
    kick: [0, 2],
    snare: [],
    clap: [],
    hat: [
      [0, 70],
      [1, 50],
      [2, 50],
      [3, 50],
    ],
  },
  // Bouncy bass, backbeat snare, steady eighth-note hats.
  pop: {
    bass: [
      [0, 1],
      [1.5, 0.5],
      [2, 1],
      [3.5, 0.5, true],
    ],
    chord: [
      [0, 2, 40],
      [2, 2, 32],
    ],
    kick: [0, 2, 2.5],
    snare: [1, 3],
    clap: [],
    hat: eighths(50, 32),
  },
  // Laid-back boom-bap: syncopated kick, heavy snare, a little hat roll.
  hiphop: {
    bass: [
      [0, 1.5],
      [2.5, 1],
    ],
    chord: [[0, 4, 30]],
    kick: [0, 0.75, 2.5],
    snare: [1, 3],
    clap: [],
    hat: [...eighths(55, 30), [3.75, 40]],
  },
  // Four on the floor, claps on 2 and 4, off-beat bass and hats.
  dance: {
    bass: [
      [0.5, 0.5],
      [1.5, 0.5, true],
      [2.5, 0.5],
      [3.5, 0.5, true],
    ],
    chord: [[0, 4, 30]],
    kick: [0, 1, 2, 3],
    snare: [],
    clap: [1, 3],
    hat: [
      [0.5, 65],
      [1.5, 65],
      [2.5, 65],
      [3.5, 65],
    ],
  },
};

function classicPattern(bpb: number): Pattern {
  if (bpb === 4) return FOUR_FOUR.classic;
  const beats = [...Array(bpb).keys()];
  const chord: [number, number, number][] =
    bpb === 3
      ? [
          [1, 1, 36],
          [2, 1, 32],
        ]
      : bpb === 6
        ? [[3, 3, 36]]
        : [[0, bpb, 38]];
  return {
    bass: [[0, bpb]],
    chord,
    kick: [0],
    snare: [],
    clap: [],
    hat: (bpb === 6 ? [0, 3] : beats).map((b) => [b, b === 0 ? 70 : 50]),
  };
}

/** Accompaniment for a song in the given style. */
export function backing(song: Song, chords: readonly Chord[], style: BackingStyle = 'classic'): BackingEvent[] {
  const events: BackingEvent[] = [];
  const bpb = song.beatsPerBar;
  const hasLeftHand = song.hands.includes('L');
  const pattern = bpb === 4 ? FOUR_FOUR[style] : classicPattern(bpb);

  for (const b of bars(song)) {
    if (b.number === 0) continue; // no accompaniment under the upbeat
    const chordAt = (beat: number) => chords.find((c) => c.start <= beat + 1e-9 && c.start + c.dur > beat + 1e-9);
    if (!chordAt(b.start)) continue;
    const inBar = (x: number) => b.start + x < b.end - 1e-9;
    const push = (x: number, dur: number, kind: BackingKind, midis: number[], velocity: number) => {
      if (inBar(x)) events.push({ start: b.start + x, dur: Math.min(dur, b.end - b.start - x), kind, midis, velocity });
    };

    // Songs with a left-hand part already have a bass line.
    if (!hasLeftHand)
      for (const [x, dur, up] of pattern.bass) {
        const c = chordAt(b.start + x);
        if (c) push(x, dur, 'bass', [36 + c.root + (up ? 12 : 0)], x === 0 ? 54 : 46);
      }
    for (const [x, dur, vel] of pattern.chord) {
      const c = chordAt(b.start + x);
      if (c) push(x, dur, 'chord', voicing(c), vel);
    }
    for (const x of pattern.kick) push(x, 0.5, 'kick', [], x === 0 ? 92 : 74);
    for (const x of pattern.snare) push(x, 0.5, 'snare', [], 80);
    for (const x of pattern.clap) push(x, 0.5, 'clap', [], 80);
    for (const [x, vel] of pattern.hat) push(x, 0.25, 'hat', [], vel);
  }
  return events.sort((a, b) => a.start - b.start);
}

export function buildBacking(
  song: Song,
  style: BackingStyle = 'classic',
): { key: Key; chords: Chord[]; events: BackingEvent[] } {
  const key = song.key ?? detectKey(song);
  const chords = harmonize(song, key);
  return { key, chords, events: backing(song, chords, style) };
}
