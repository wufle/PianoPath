/**
 * Jam mode: a backing band that listens to the player.
 *
 * Everything here is plain logic (no audio), so it can be tested:
 *  - chords, Roman-numeral progressions and the song form (genres.ts has the styles)
 *  - KeyTracker / KeyFollower: work out the key from notes as they are played
 *  - recognizeChord: turn left-hand notes into a chord ("lead with your left hand")
 *  - the player's jam settings
 *
 * arranger.ts turns all this into notes, one 16th-note step at a time, and
 * the audio side (src/audio/band.ts) plays them just ahead of time.
 */
import { getGenre, type Genre, type GenreId, INSTRUMENTS, type Instrument, isGenreId } from './genres';
import { isVenueId, type VenueId } from './ambience';
import type { Key } from './harmony';

// ---------------------------------------------------------------- chords

export type Quality = 'maj' | 'min' | '7' | 'm7' | 'maj7' | 'm7b5' | '5';

export interface JamChord {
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
  '5': [0, 7],
};

const SUFFIX: Record<Quality, string> = { maj: '', min: 'm', '7': '7', m7: 'm7', maj7: 'maj7', m7b5: 'm7♭5', '5': '5' };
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

export function chordName(c: JamChord, key: Key | null = null): string {
  return pcName(c.root, key) + SUFFIX[c.quality];
}

export function jamKeyName(key: Key): string {
  return `${pcName(key.tonic, key)} ${key.minor ? 'minor' : 'major'}`;
}

export function sameChord(a: JamChord | null, b: JamChord | null): boolean {
  return a === b || (!!a && !!b && a.root === b.root && a.quality === b.quality);
}

export function chordPcs(c: JamChord): number[] {
  return INTERVALS[c.quality].map((i) => pc(c.root + i));
}

const DEGREES: Record<string, number> = { i: 0, ii: 2, iii: 4, iv: 5, v: 7, vi: 9, vii: 11 };

/**
 * One Roman-numeral chord in a key: upper case is major, lower case minor.
 * "V7" dominant seventh, "ii7" minor seventh, "Imaj7", "iiø" half-diminished,
 * "I5" power chord, "bVII" flat seven.
 */
export function parseRoman(token: string, key: Key): JamChord {
  const m = /^([b#♭♯]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(maj7|ø|7|5)?$/.exec(token);
  if (!m) throw new Error(`Bad chord "${token}"`);
  const shift = m[1] === 'b' || m[1] === '♭' ? -1 : m[1] ? 1 : 0;
  const upper = m[2] === m[2]!.toUpperCase();
  const suffix = m[3];
  let quality: Quality;
  if (suffix === 'maj7') quality = 'maj7';
  else if (suffix === 'ø') quality = 'm7b5';
  else if (suffix === '5') quality = '5';
  else if (suffix === '7') quality = upper ? '7' : 'm7';
  else quality = upper ? 'maj' : 'min';
  return { root: pc(key.tonic + DEGREES[m[2]!.toLowerCase()]! + shift), quality };
}

/** "I | V | vi IV" → bars of chord tokens (two tokens share a bar). */
export function parseProgression(text: string): string[][] {
  return text.split('|').map((bar) => bar.trim().split(/\s+/).filter(Boolean));
}

// ---------------------------------------------------------------- genres

export * from './genres';

// ---------------------------------------------------------------- song form

/** Sections are at least 8 bars, made of whole progressions. */
export function progressionFor(genre: Genre, key: Key, section: number): string[][] {
  const list = key.minor ? genre.minor : genre.major;
  return parseProgression(list[section % list.length]!);
}

export function sectionLength(genre: Genre, key: Key, section: number): number {
  const len = progressionFor(genre, key, section).length;
  return len >= 8 ? len : len * Math.ceil(8 / len);
}

/** The chord at a step (0–15) of a bar of a section. */
export function progressionChord(genre: Genre, key: Key, section: number, bar: number, step: number): JamChord {
  const prog = progressionFor(genre, key, section);
  const tokens = prog[bar % prog.length]!;
  const i = Math.min(tokens.length - 1, Math.floor((step * tokens.length) / 16));
  return parseRoman(tokens[i]!, key);
}

// ---------------------------------------------------------------- listening for the key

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
export const sameKey = (a: Key | null, b: Key | null) => !!a && !!b && a.tonic === b.tonic && a.minor === b.minor;

/**
 * Collects the notes the player plays, with recent and long notes counting
 * most, and guesses the key from them.
 */
export class KeyTracker {
  private weights = new Array<number>(12).fill(0);
  private onsets = 0;
  private starts = new Map<number, number>();
  private last = 0;
  private first = true;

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
    // Children often start on the home note.
    if (this.first) this.weights[pc(midi)]! += 0.5;
    this.first = false;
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
    this.first = true;
  }

  /**
   * Best guess at the key, or null until a few notes have been played.
   * `preferMinor` tips close calls (a song using only white keys could be
   * C major or A minor) towards minor, for genres that usually are.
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
        scores.push(correlation(w, rotated) + (minor && preferMinor ? 0.03 : 0));
      }
    }
    let best = 0;
    if (distinct < 3) {
      // Only one or two different notes: the loudest one is home.
      const top = w.indexOf(max);
      best = top;
      if (preferMinor) best += 12;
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

// ---------------------------------------------------------------- left-hand chords

/** Notes below this are the left hand when the player leads the band. */
export const LEFT_HAND_BELOW = 60;

/** The chord built on a step of the key, using only notes from the key. */
export function diatonicChord(root: number, key: Key | null): JamChord {
  const r = pc(root);
  if (!key) return { root: r, quality: 'maj' };
  const d = pc(r - key.tonic);
  const minorSteps = key.minor ? [0, 5] : [2, 4, 9];
  const majorSteps = key.minor ? [3, 7, 8, 10] : [0, 5, 7];
  if (minorSteps.includes(d)) return { root: r, quality: 'min' };
  if (majorSteps.includes(d)) return { root: r, quality: 'maj' };
  // The 7th step's chord (diminished) sounds odd on its own; keep it simple.
  return { root: r, quality: d === (key.minor ? 2 : 11) ? 'min' : 'maj' };
}

const QUALITY_PRIOR: Record<Quality, number> = { maj: 0.2, min: 0.2, '7': 0.1, m7: 0.1, maj7: 0.05, m7b5: 0, '5': 0 };

/**
 * What chord are these notes? One note gives the key's chord on that note;
 * two notes a fifth apart likewise; otherwise the chord that contains every
 * note, preferring the lowest note as the root.
 */
export function recognizeChord(midis: readonly number[], key: Key | null): JamChord | null {
  if (midis.length === 0) return null;
  const bass = pc(Math.min(...midis));
  const pcs = [...new Set(midis.map(pc))];
  if (pcs.length === 1) return diatonicChord(bass, key);

  let best: JamChord | null = null;
  let bestScore = -Infinity;
  for (let root = 0; root < 12; root++) {
    for (const quality of Object.keys(INTERVALS) as Quality[]) {
      const tones = chordPcs({ root, quality });
      if (!pcs.every((p) => tones.includes(p))) continue;
      const score = -(tones.length - pcs.length) + (root === bass ? 1 : 0) + QUALITY_PRIOR[quality];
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

/**
 * When a step sounds, in beats from the start of its bar's beat grid,
 * pushing off-beats later for swing.
 */
export function swungOffset(genre: Genre, abs: number): number {
  if (genre.swing === 0) return 0;
  const pos = ((abs % 16) + 16) % 16;
  // Full swing moves the off-beat from half-way to two-thirds of the way.
  if (genre.swingUnit === 8) return pos % 4 === 2 ? (genre.swing / 6) * 1 : 0;
  return pos % 2 === 1 ? (genre.swing / 6) * 0.5 : 0;
}

/** Notes that always sound good in a key: the five-note (pentatonic) scale, plus the blue note for blues. */
export function safeNotes(key: Key, genre: GenreId): number[] {
  const steps = key.minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
  if (genre === 'blues') steps.push(key.minor ? 6 : 3);
  return steps.map((s) => pc(key.tonic + s));
}

// ---------------------------------------------------------------- the chord chart

/** Where the bouncing ball is in a chord chart. */
export interface ChartPosition {
  /** Chord box the music is on (counted across the whole chart). */
  cell: number;
  /** The box the ball heads for next, or -1 when the pattern is about to change (it bounces off the end). */
  next: number;
  /** Step in the bar (0–15) where this chord started, and how many steps it lasts. */
  start: number;
  len: number;
}

/**
 * The ball's position for a chart of bars with one or two chords each
 * (`cellsPerBar`), on step `pos` of chart bar `bar`. After the last chord it
 * goes back to the first, unless `leaving` (a new pattern starts next bar).
 */
export function chartPosition(cellsPerBar: readonly number[], bar: number, pos: number, leaving = false): ChartPosition {
  const bars = cellsPerBar.length;
  const b = ((bar % bars) + bars) % bars;
  const n = Math.max(1, cellsPerBar[b]!);
  const before = cellsPerBar.slice(0, b).reduce((s, x) => s + x, 0);
  const total = cellsPerBar.reduce((s, x) => s + x, 0);
  const inBar = Math.min(n - 1, Math.floor((pos * n) / 16));
  const cell = before + inBar;
  const lastOfBar = inBar === n - 1;
  const next = lastOfBar && b === bars - 1 && leaving ? -1 : (cell + 1) % total;
  return { cell, next, start: (inBar * 16) / n, len: 16 / n };
}

// ---------------------------------------------------------------- the band coming in

/** Bars after the bass comes in that the rest of the band joins. */
export const REST_JOIN_AFTER = 2;

/**
 * Who plays in a bar, like a band finding its feet: the drums straight away,
 * the bass once the band knows the chords (the bar it `joined`), and the
 * others a couple of bars after that.
 */
export function playingParts(on: Iterable<Instrument>, joined: number | null, bar: number): Set<Instrument> {
  const out = new Set<Instrument>();
  for (const i of on) {
    if (i === 'drums') out.add(i);
    else if (joined !== null && bar >= joined && (i === 'bass' || bar >= joined + REST_JOIN_AFTER)) out.add(i);
  }
  return out;
}

// ---------------------------------------------------------------- settings

/**
 * Who picks the chords: the band (the genre's progressions), the player's
 * chord pattern (the band learns it: chordLearner.ts), or the player's left
 * hand, chord by chord.
 */
export type Leader = 'band' | 'learn' | 'left';
export const LEADERS: readonly Leader[] = ['band', 'learn', 'left'];

/** How many extras a band member adds: 0 simple, 1 normal, 2 fancy. */
export type Flair = 0 | 1 | 2;

export interface PartSetting {
  on: boolean;
  /** 0–1. */
  volume: number;
  /** Missing = 1 (normal). */
  flair?: Flair;
}

export const flairOf = (p: PartSetting): Flair => p.flair ?? 1;

export interface JamSettings {
  genre: GenreId;
  /** Tempo the player picked for each genre (missing = the genre's own tempo). */
  tempos: Partial<Record<GenreId, number>>;
  leader: Leader;
  parts: Record<Instrument, PartSetting>;
  /** The band plays gentler or bigger with the player (missing = on). */
  follow?: boolean;
  /** Loudness of the player's own piano in the jam, 0–1 (missing = DEFAULT_ME). */
  me?: number;
  /** The chord instruments play a little softer while the player plays (missing = on). */
  duck?: boolean;
  /** Background place: a restaurant, a stadium… (missing or null = none). */
  venue?: VenueId | null;
  /** Loudness of the background, 0–1 (missing = DEFAULT_VENUE_VOLUME). */
  venueVolume?: number;
}

export const DEFAULT_VENUE_VOLUME = 0.5;

export const DEFAULT_ME = 0.8;

export const MIN_TEMPO = 50;
export const MAX_TEMPO = 180;

export const DEFAULT_JAM: JamSettings = {
  genre: 'pop',
  tempos: {},
  leader: 'band',
  parts: {
    drums: { on: true, volume: 0.8 },
    bass: { on: true, volume: 0.8 },
    guitar: { on: true, volume: 0.7 },
    keys: { on: false, volume: 0.6 },
    strings: { on: false, volume: 0.6 },
  },
};

/** Taps more than this many seconds apart start a new count. */
const TAP_GAP = 2;

/**
 * Tap tempo: the speed of the last few taps (times in seconds), or null until
 * there are two taps close enough together. Kept between MIN_TEMPO and MAX_TEMPO.
 */
export function tapTempo(times: readonly number[]): number | null {
  // Only the taps since the last long pause.
  let first = times.length - 1;
  while (first > 0 && times[first]! - times[first - 1]! <= TAP_GAP) first--;
  const recent = times.slice(Math.max(first, times.length - 5));
  if (recent.length < 2) return null;
  const gap = (recent.at(-1)! - recent[0]!) / (recent.length - 1);
  return Math.max(MIN_TEMPO, Math.min(MAX_TEMPO, Math.round(60 / gap)));
}

export function tempoFor(s: JamSettings): number {
  return s.tempos[s.genre] ?? getGenre(s.genre).tempo;
}

const isUnit = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1;
const isTempo = (v: unknown): v is number => typeof v === 'number' && v >= MIN_TEMPO && v <= MAX_TEMPO;

export function isJamSettings(v: unknown): v is JamSettings {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as JamSettings;
  return (
    isGenreId(s.genre) &&
    LEADERS.includes(s.leader) &&
    typeof s.tempos === 'object' &&
    s.tempos !== null &&
    Object.entries(s.tempos).every(([g, t]) => isGenreId(g) && isTempo(t)) &&
    (s.follow === undefined || typeof s.follow === 'boolean') &&
    (s.me === undefined || isUnit(s.me)) &&
    (s.duck === undefined || typeof s.duck === 'boolean') &&
    (s.venue === undefined || s.venue === null || isVenueId(s.venue)) &&
    (s.venueVolume === undefined || isUnit(s.venueVolume)) &&
    typeof s.parts === 'object' &&
    s.parts !== null &&
    INSTRUMENTS.every(
      (i) =>
        typeof s.parts[i]?.on === 'boolean' &&
        isUnit(s.parts[i]?.volume) &&
        (s.parts[i]?.flair === undefined || [0, 1, 2].includes(s.parts[i]!.flair!)),
    )
  );
}
