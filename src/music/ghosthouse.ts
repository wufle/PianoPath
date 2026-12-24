/**
 * Ghost House: creep through a haunted house by playing softly and loudly.
 * Sleeping ghosts need soft notes, ghosts in the way need a loud "boo", doors
 * need a knock in between, a row of lamps lights up as you play louder and
 * louder, and a crying ghost falls asleep as you play softer and softer. A
 * wrong touch can blow out one of your candles; with none left the house wins.
 *
 * Any key counts in most rooms. Tune rooms ask for the notes of a real tune
 * too (any octave), so loud and soft become part of playing music.
 *
 * Pure logic: the screen calls `update(dt)` every frame and `play(level, midi)`
 * for each key, with the loudness from music/touch.ts (0 soft – 1 loud).
 */
import { parseNote, pitchClass } from './notes';

export type Ask = 'soft' | 'medium' | 'loud' | 'grow' | 'fade';
export type RoomId = 'hall' | 'library' | 'kitchen' | 'gallery' | 'nursery' | 'music' | 'attic' | 'ballroom';
export type Hat = 'none' | 'bow' | 'cap' | 'chef' | 'candle' | 'bonnet' | 'wig' | 'witch' | 'crown';

/** One thing to get past. */
export interface Encounter {
  ask: Ask;
  /** Notes to play well before moving on. */
  count: number;
  /** The tune's notes for this encounter (same length as `count`). */
  notes?: readonly number[];
  /** How each note is written ("D#", "Bb"), and which ones are held twice as long. */
  names?: readonly string[];
  long?: readonly boolean[];
  /** Low notes that answer each tune note (0 = none). */
  bass?: readonly number[];
  /** The big one at the end. */
  boss?: boolean;
}

export interface GhostLevel {
  id: string;
  title: string;
  blurb: string;
  room: RoomId;
  /** What this room teaches, shown before it starts. */
  teach: Ask;
  /** The little ghost waiting at the end, who joins your collection. */
  friend: { name: string; hat: Hat };
  encounters: readonly Encounter[];
  /** Seconds a ghost in the way takes to reach you. Tune rooms wait for you instead. */
  reach?: number;
  /** A tune: notes have to be the right ones, and nothing pauses between encounters. */
  tune?: string;
  keys: { low: number; high: number };
}

export const CANDLES = 4;

/** Level limits. They overlap a little, so a note near the edge is forgiven. */
export const SOFT_MAX = 0.42;
export const WAKE_AT = 0.68;
export const LOUD_MIN = 0.6;
export const MEDIUM = { min: 0.24, max: 0.76 } as const;
/** Each lamp must be at least this much louder than the last (and softer, for the lullaby). */
export const STEP_UP = 0.05;
/** Lamps start from here or softer; the lullaby starts from the mirror of it. */
const GROW_START = 0.45;
/** Keys pressed this close together are one chord. */
const CHORD_TIME = 0.07;
/** Pause after getting past something, so the next thing can be seen before it counts. */
export const WALK_TIME = 1.1;
/** After a fright nothing counts for a moment. */
export const FRIGHT_TIME = 1.2;
/** Mistakes that blow out a candle, where one alone doesn't. */
const STIRS: Record<Ask, number> = { soft: 2, medium: 3, loud: 4, grow: 4, fade: 4 };

const any = (ask: Ask, count: number, boss = false): Encounter => ({ ask, count, ...(boss && { boss }) });

function tune(ask: Ask, notes: string, bass = '', boss = false): Encounter {
  const read = (s: string) => {
    const m = parseNote(s);
    if (m === null) throw new Error(`Bad note ${s}`);
    return m;
  };
  // "E4-" is a long note.
  const words = notes.split(' ');
  const plain = words.map((n) => n.replace('-', ''));
  const list = plain.map(read);
  const low = bass ? bass.split(' ').map((b) => (b === '-' ? 0 : read(b))) : undefined;
  return {
    ask,
    count: list.length,
    notes: list,
    names: plain.map((n) => n.replace(/\d/, '')),
    long: words.map((n) => n.endsWith('-')),
    ...(low && { bass: low }),
    ...(boss && { boss }),
  };
}

/** Haydn, Symphony No. 94, second movement: tiptoe, tiptoe, tiptoe… bang. */
const SURPRISE_1 = ['C4 C4 E4 E4 G4 G4 E4-', 'C3 - G3 - C3 - G2'] as const;
const SURPRISE_2 = ['F4 F4 D4 D4 B3 B3 G3-', 'D3 - G2 - G2 - G2'] as const;
const SURPRISE_3 = ['C5 C5 F#4 F#4', 'A2 - D3 -'] as const;
/** Grieg, In the Hall of the Mountain King (moved to A minor, so it's mostly white keys). */
const KING_1 = ['A3 B3 C4 D4 E4 C4 E4-', 'A2 - E3 - A2 - E3'] as const;
const KING_2 = ['D#4 B3 D#4- D4 Bb3 D4-', 'B2 - F#3 Bb2 - F3'] as const;
const KING_3 = ['A3 B3 C4 D4 E4 C4 E4 A4 G4 E4 C4 E4 G4-', 'A2 - E3 - A2 - E3 C3 - G3 - C3 -'] as const;

export const GHOST_LEVELS: readonly GhostLevel[] = [
  {
    id: 'hall',
    title: 'The sleepy hall',
    blurb: 'Tiptoe past sleeping ghosts, then boo the ones in your way.',
    room: 'hall',
    teach: 'soft',
    friend: { name: 'Pip', hat: 'bow' },
    encounters: [any('soft', 5), any('loud', 1), any('soft', 5), any('loud', 1), any('soft', 6), any('loud', 2, true)],
    reach: 14,
    keys: { low: 60, high: 72 },
  },
  {
    id: 'library',
    title: 'Hush in the library',
    blurb: 'Soft, loud, soft, loud. Can your hand change quickly?',
    room: 'library',
    teach: 'loud',
    friend: { name: 'Professor Boo', hat: 'cap' },
    encounters: [
      any('soft', 3),
      any('loud', 1),
      any('soft', 2),
      any('loud', 1),
      any('soft', 1),
      any('loud', 1),
      any('soft', 4),
      any('loud', 2),
      any('soft', 1),
      any('loud', 1),
      any('soft', 2),
      any('loud', 3, true),
    ],
    reach: 10,
    keys: { low: 60, high: 72 },
  },
  {
    id: 'kitchen',
    title: 'Knock, knock',
    blurb: 'Not too soft, not too loud: doors like a knock in the middle.',
    room: 'kitchen',
    teach: 'medium',
    friend: { name: 'Crumble', hat: 'chef' },
    encounters: [
      any('medium', 3),
      any('soft', 4),
      any('medium', 3),
      any('loud', 1),
      any('soft', 3),
      any('medium', 4),
      any('loud', 2, true),
    ],
    reach: 11,
    keys: { low: 60, high: 72 },
  },
  {
    id: 'gallery',
    title: 'Light the lamps',
    blurb: 'Start softly, then make each note louder than the last.',
    room: 'gallery',
    teach: 'grow',
    friend: { name: 'Wick', hat: 'candle' },
    encounters: [
      any('grow', 4),
      any('soft', 3),
      any('grow', 4),
      any('medium', 3),
      any('grow', 5),
      any('loud', 2, true),
    ],
    reach: 12,
    keys: { low: 60, high: 72 },
  },
  {
    id: 'nursery',
    title: 'Ghost lullaby',
    blurb: 'Start loudly, then play softer and softer until they sleep.',
    room: 'nursery',
    teach: 'fade',
    friend: { name: 'Dot', hat: 'bonnet' },
    encounters: [any('fade', 4), any('soft', 3), any('fade', 4), any('loud', 1), any('grow', 4), any('fade', 5, true)],
    reach: 12,
    keys: { low: 60, high: 72 },
  },
  {
    id: 'surprise',
    title: 'The big surprise',
    blurb: 'Haydn’s famous joke: a tiptoe tune with one enormous bang.',
    room: 'music',
    teach: 'soft',
    friend: { name: 'Papa Joe', hat: 'wig' },
    tune: 'Surprise Symphony, Joseph Haydn',
    encounters: [
      tune('soft', ...SURPRISE_1),
      tune('soft', ...SURPRISE_2),
      tune('soft', ...SURPRISE_1),
      tune('soft', `${SURPRISE_3[0]} G4-`, `${SURPRISE_3[1]} G2`),
      tune('soft', ...SURPRISE_1),
      tune('soft', ...SURPRISE_2),
      tune('soft', ...SURPRISE_1),
      tune('soft', ...SURPRISE_3),
      tune('loud', 'G4-', 'G2', true),
    ],
    keys: { low: 55, high: 72 },
  },
  {
    id: 'attic',
    title: 'Midnight in the attic',
    blurb: 'Everything at once. Look at the sign before you play.',
    room: 'attic',
    teach: 'medium',
    friend: { name: 'Hazel', hat: 'witch' },
    encounters: [
      any('soft', 2),
      any('medium', 2),
      any('loud', 1),
      any('grow', 5),
      any('soft', 2),
      any('loud', 2),
      any('medium', 3),
      any('fade', 5),
      any('soft', 1),
      any('loud', 1),
      any('soft', 1),
      any('grow', 5),
      any('loud', 3, true),
    ],
    reach: 7,
    keys: { low: 60, high: 72 },
  },
  {
    id: 'king',
    title: 'The Ghost King',
    blurb: 'Creep into the Hall of the Mountain King, then wake the whole house.',
    room: 'ballroom',
    teach: 'grow',
    friend: { name: 'King Moan', hat: 'crown' },
    tune: 'In the Hall of the Mountain King, Edvard Grieg',
    encounters: [
      tune('soft', ...KING_1),
      tune('soft', ...KING_2),
      tune('soft', ...KING_3),
      tune('grow', 'A3 B3 C4 D4', 'A2 - E3 -'),
      tune('loud', 'E4 C4 E4-', 'A2 - E3'),
      tune('loud', ...KING_2),
      tune('grow', 'A3 B3 C4 D4', 'A2 - E3 -'),
      tune('loud', 'E4 C4 E4 A4 G4 E4 C4 E4 A4-', 'A2 - E3 A2 - E3 - E2 A2', true),
    ],
    keys: { low: 57, high: 72 },
  },
];

/** Where a note should land right now, from 0 (soft) to 1 (loud), to show on the loudness picture. */
export function targetZone(e: Encounter, done: number, last: number | null): { from: number; to: number } {
  switch (e.ask) {
    case 'soft':
      return { from: 0, to: SOFT_MAX };
    case 'loud':
      return { from: LOUD_MIN, to: 1 };
    case 'medium':
      return { from: MEDIUM.min, to: MEDIUM.max };
    case 'grow':
    case 'fade': {
      const v = last === null ? null : e.ask === 'grow' ? last : 1 - last;
      const from = v === null ? 0 : Math.min(0.94, Math.max(v + STEP_UP, done === e.count - 1 ? LOUD_MIN : 0));
      const to = v === null ? GROW_START : 1;
      return e.ask === 'grow' ? { from, to } : { from: 1 - to, to: 1 - from };
    }
  }
}

/** A short example of a level's touch: what to play, how loudly, and when (seconds). */
export function example(level: GhostLevel): { midi: number; level: number; at: number; length: number }[] {
  if (!level.tune) {
    const plays: Record<string, [number, number][]> = {
      hall: [
        [60, 0.1],
        [62, 0.1],
        [64, 0.1],
        [65, 0.1],
        [67, 1],
      ],
      library: [
        [60, 0.1],
        [67, 1],
        [60, 0.1],
        [67, 1],
      ],
      kitchen: [
        [60, 0.5],
        [60, 0.5],
        [60, 0.5],
      ],
      gallery: [
        [60, 0.05],
        [62, 0.35],
        [64, 0.65],
        [67, 1],
      ],
      nursery: [
        [67, 1],
        [64, 0.65],
        [62, 0.35],
        [60, 0.05],
      ],
      attic: [
        [60, 0.1],
        [64, 0.5],
        [67, 1],
      ],
    };
    return (plays[level.id] ?? []).map(([midi, v], i) => ({ midi, level: v, at: i * 0.7, length: 0.65 }));
  }
  // Tunes: the second half, which is where the loudness changes.
  const from = Math.floor(level.encounters.length / 2);
  const out: { midi: number; level: number; at: number; length: number }[] = [];
  let at = 0;
  for (const e of level.encounters.slice(from))
    e.notes?.forEach((midi, i) => {
      const along = i / Math.max(1, e.count - 1);
      const length = e.long?.[i] ? 0.6 : 0.3;
      out.push({
        midi,
        level: { soft: 0.1, medium: 0.5, loud: 0.95, grow: 0.15 + 0.6 * along, fade: 0.9 - 0.8 * along }[e.ask],
        at,
        length,
      });
      at += length;
    });
  return out;
}

/** How a note went: right, nearly (nothing lost yet) or a clear miss. */
export type Verdict = 'good' | 'close' | 'miss';

export interface PlayedNote {
  ask: Ask;
  level: number;
  verdict: Verdict;
}

export type GhostResult =
  | { type: 'wrongKey'; midi: number; want: number }
  | {
      type: 'played';
      ask: Ask;
      level: number;
      verdict: Verdict;
      /** What to change next time. */
      fix: 'softer' | 'louder' | null;
      /** The lamps went out (or the lullaby started again). */
      restarted: boolean;
      candleLost: boolean;
      /** Which note of the encounter this was (before moving on). */
      index: number;
      encounter: Encounter;
      /** Got past it. */
      passed: boolean;
    };

export type GhostEvent = { type: 'caught' } | { type: 'end'; won: boolean };

export class GhostGame {
  time = 0;
  candles = CANDLES;
  /** Which encounter, and how many of its notes are done. */
  at = 0;
  done = 0;
  /** How close the ghost in the way has floated: 0 far, 1 here. */
  near = 0;
  over = false;
  won = false;
  readonly notes: PlayedNote[] = [];
  wrongKeys = 0;
  /** Mistakes on this encounter since the last lost candle. */
  stirs = 0;
  /** Misses in a row on this encounter, to know when to help. */
  struggling = 0;
  /** Loudness of the last lamp or lullaby note. */
  last: number | null = null;
  private waitUntil = 0;
  private lastPress = -1;
  private events: GhostEvent[] = [];

  constructor(readonly level: GhostLevel) {}

  get encounter(): Encounter | null {
    return this.level.encounters[this.at] ?? null;
  }

  /** The tune note to play next, or null when any key will do. */
  get want(): number | null {
    return this.encounter?.notes?.[this.done] ?? null;
  }

  /** True while walking on or getting over a fright: keys don't count. */
  get waiting(): boolean {
    return this.time < this.waitUntil;
  }

  get total(): number {
    return this.level.encounters.reduce((a, e) => a + e.count, 0);
  }

  /** Notes done so far, for the progress line. */
  get progress(): number {
    return this.level.encounters.slice(0, this.at).reduce((a, e) => a + e.count, 0) + this.done;
  }

  update(dt: number): GhostEvent[] {
    if (!this.over) {
      this.time += Math.min(dt, 0.1);
      if (this.encounter?.ask === 'loud' && this.level.reach && !this.waiting) {
        this.near += Math.min(dt, 0.1) / this.level.reach;
        if (this.near >= 1) this.caught();
      }
    }
    const out = this.events;
    this.events = [];
    return out;
  }

  private caught(): void {
    this.near = 0;
    this.waitUntil = this.time + FRIGHT_TIME;
    this.events.push({ type: 'caught' });
    this.loseCandle();
  }

  private loseCandle(): void {
    this.stirs = 0;
    this.candles--;
    if (this.candles <= 0) this.finish(false);
  }

  private finish(won: boolean): void {
    this.over = true;
    this.won = won;
    this.events.push({ type: 'end', won });
  }

  /** The player played a note. Null when it doesn't count (between encounters, or part of a chord). */
  play(level: number, midi: number): GhostResult | null {
    const e = this.encounter;
    if (this.over || !e || this.waiting) return null;
    if (this.time - this.lastPress < CHORD_TIME) return null;

    const want = this.want;
    if (want !== null && pitchClass(want) !== pitchClass(midi)) {
      this.wrongKeys++;
      return { type: 'wrongKey', midi, want };
    }
    this.lastPress = this.time;

    const { verdict, fix, restart } = this.judge(e, level);
    this.notes.push({ ask: e.ask, level, verdict });
    const index = this.done;
    let candleLost = false;
    let passed = false;

    if (verdict === 'good') {
      this.done++;
      this.struggling = 0;
      this.last = level;
      if (this.done >= e.count) {
        passed = true;
        this.next();
      }
    } else {
      this.struggling++;
      if (restart) {
        this.done = 0;
        this.last = null;
      }
      // Waking a sleeping ghost costs a candle at once; other mistakes add up.
      const woke = e.ask === 'soft' && verdict === 'miss';
      this.stirs++;
      if (e.ask === 'loud' && this.level.reach) this.near = Math.min(0.9, this.near + 0.12);
      if (woke || this.stirs >= STIRS[e.ask]) {
        candleLost = true;
        this.near = 0;
        this.waitUntil = this.time + FRIGHT_TIME;
        this.loseCandle();
      }
    }
    return {
      type: 'played',
      ask: e.ask,
      level,
      verdict,
      fix,
      restarted: restart && index > 0,
      candleLost,
      index,
      encounter: e,
      passed,
    };
  }

  private next(): void {
    this.at++;
    this.done = 0;
    this.near = 0;
    this.stirs = 0;
    this.last = null;
    if (this.at >= this.level.encounters.length) this.finish(true);
    else if (!this.level.tune) this.waitUntil = this.time + WALK_TIME;
  }

  private judge(e: Encounter, v: number): { verdict: Verdict; fix: 'softer' | 'louder' | null; restart: boolean } {
    const good = { verdict: 'good', fix: null, restart: false } as const;
    const no = (verdict: 'close' | 'miss', fix: 'softer' | 'louder', restart = false) => ({ verdict, fix, restart });
    switch (e.ask) {
      case 'soft':
        return v <= SOFT_MAX ? good : no(v < WAKE_AT ? 'close' : 'miss', 'softer');
      case 'loud':
        return v >= LOUD_MIN ? good : no(v >= SOFT_MAX ? 'close' : 'miss', 'louder');
      case 'medium':
        if (v < MEDIUM.min) return no('close', 'louder');
        return v > MEDIUM.max ? no('miss', 'softer') : good;
      case 'grow':
        return this.judgeSlope(e, v, 'louder', 'softer');
      case 'fade':
        // The same thing upside down.
        return this.judgeSlope(e, 1 - v, 'softer', 'louder');
    }
  }

  /** Each note further along than the last. `v` counts up towards the goal. */
  private judgeSlope(e: Encounter, v: number, on: 'softer' | 'louder', back: 'softer' | 'louder') {
    const good = { verdict: 'good' as const, fix: null, restart: false };
    if (this.done === 0 || this.last === null)
      return v <= GROW_START ? good : { verdict: 'close' as const, fix: back, restart: false };
    const last = e.ask === 'fade' ? 1 - this.last : this.last;
    const final = this.done === e.count - 1;
    if (v >= 0.97 || (v >= last + STEP_UP && (!final || v >= LOUD_MIN))) return good;
    // About the same: try that one again. Clearly the wrong way: start over.
    if (v > last - STEP_UP * 2) return { verdict: 'close' as const, fix: on, restart: false };
    return { verdict: 'miss' as const, fix: on, restart: true };
  }

  /** Share of notes played with the right touch, 0–1. */
  get touch(): number {
    return this.notes.length ? this.notes.filter((n) => n.verdict === 'good').length / this.notes.length : 0;
  }

  get stars(): number {
    return ghostStars(this.won, CANDLES - this.candles, this.touch);
  }
}

export function ghostStars(won: boolean, lost: number, touch: number): number {
  if (!won) return 0;
  if (lost === 0 && touch >= 0.85) return 3;
  if (lost <= 2 && touch >= 0.65) return 2;
  return 1;
}

export interface GhostBest {
  stars: number;
  /** Best share of notes with the right touch, 0–100. */
  touch: number;
}
export type GhostRecords = Record<string, GhostBest>;

export function isGhostRecords(v: unknown): v is GhostRecords {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Object.values(v).every(
    (r) =>
      !!r &&
      typeof r === 'object' &&
      typeof (r as GhostBest).stars === 'number' &&
      typeof (r as GhostBest).touch === 'number',
  );
}

/** Keep the better stars and the better touch (they can come from different games). */
export function withGhostBest(records: GhostRecords, id: string, stars: number, touch: number): GhostRecords {
  const old = records[id];
  return { ...records, [id]: { stars: Math.max(old?.stars ?? 0, stars), touch: Math.max(old?.touch ?? 0, touch) } };
}

/** The musical word and sign for each touch. */
export const SIGNS: Record<Ask, { sign: string; word: string; means: string }> = {
  soft: { sign: 'p', word: 'piano', means: 'soft' },
  medium: { sign: 'mf', word: 'mezzo forte', means: 'medium loud' },
  loud: { sign: 'f', word: 'forte', means: 'loud' },
  grow: { sign: '<', word: 'crescendo', means: 'louder and louder' },
  fade: { sign: '>', word: 'diminuendo', means: 'softer and softer' },
};
