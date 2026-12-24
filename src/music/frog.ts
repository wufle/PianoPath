/**
 * Frog Leap: cross a swamp by hopping an interval at a time, with a gator
 * right behind you. Every row of lily pads lines up with the piano's keys, so
 * a step (the key next door) looks, feels and sounds like a small hop, a skip
 * like a bigger one. The game asks for a hop in words, as two notes on a staff,
 * or by ear, and the player plays the note to land on. A wrong note is a dunk:
 * the gator gains, and the game says which hop that was and counts out the
 * right one. Clean, quick hops shake the gator off and build a multiplier. If
 * it catches up, that's the run over.
 *
 * Direction matters here (a skip up is not a sixth down), so notes count in
 * their own octave. A MIDI player may start in any octave and the swamp moves
 * there; the microphone can mix octaves up, so for it any octave counts.
 *
 * Pure logic: the screen calls `press` for each key and `update(dt)` each
 * frame, and draws the swamp.
 */
import { isBlack, pitchClass, whiteIndex } from './notes';

/** How a hop is asked for. */
export type FrogCue = 'words' | 'staff' | 'ear';
/** Count white keys (step, skip, jumps) or every key (half and whole steps). */
export type FrogUnit = 'white' | 'half';

export interface FrogLevel {
  id: string;
  title: string;
  blurb: string;
  /** Said and shown before the level starts. */
  teach: string;
  unit: FrogUnit;
  /** Hop sizes: counted in white keys including both ends (2 = step), or in half steps for 'half'. */
  sizes: readonly number[];
  low: number;
  high: number;
  /** The first lily pad, which is also where the tune comes home to. */
  start: number;
  clef: 'treble' | 'bass';
  cues: readonly FrogCue[];
  /** Ordinary hops before the golden run. */
  hops: number;
  /** Hops in the golden run at the end, all shown at once (0 = none). */
  run: number;
  /** Seconds the gator needs to catch a frog that never moves. */
  hunt: number;
  /** No far bank: keep going until the gator wins. It gets faster. */
  endless?: boolean;
  /** Light up the pad to land on (the first level: just see and feel the distance). */
  show?: boolean;
  sky: 'dusk' | 'toxic' | 'night' | 'blackout';
}

export const FROG_LEVELS: readonly FrogLevel[] = [
  {
    id: 'steps',
    title: 'Warm-up',
    blurb: 'Steps only. The gator is still half asleep.',
    teach: 'A step is the very next key. Up is right, down is left. Miss and the gator gets closer.',
    unit: 'white',
    sizes: [2],
    low: 60,
    high: 67,
    start: 60,
    clef: 'treble',
    cues: ['words'],
    hops: 10,
    run: 4,
    hunt: 34,
    sky: 'dusk',
    show: true,
  },
  {
    id: 'skips',
    title: 'Skip town',
    blurb: 'Skips. Jump one key, land on the next.',
    teach: 'A skip jumps over one white key and lands on the one after it.',
    unit: 'white',
    sizes: [3],
    low: 60,
    high: 76,
    start: 60,
    clef: 'treble',
    cues: ['words'],
    hops: 10,
    run: 4,
    hunt: 28,
    sky: 'dusk',
  },
  {
    id: 'mix',
    title: 'Mind games',
    blurb: 'Steps and skips, shuffled. It is trying to trip you up.',
    teach: 'Steps and skips, mixed. Next door, or over one. Read before you leap.',
    unit: 'white',
    sizes: [2, 3],
    low: 60,
    high: 72,
    start: 60,
    clef: 'treble',
    cues: ['words'],
    hops: 12,
    run: 4,
    hunt: 24,
    sky: 'dusk',
  },
  {
    id: 'read',
    title: 'Read it and leap',
    blurb: 'No words now. The staff tells you how far.',
    teach:
      'Line to the space beside it is a step. Line to the next line is a skip. Green is you, white is where you land.',
    unit: 'white',
    sizes: [2, 3],
    low: 60,
    high: 72,
    start: 64,
    clef: 'treble',
    cues: ['staff'],
    hops: 12,
    run: 4,
    hunt: 24,
    sky: 'toxic',
  },
  {
    id: 'jumps',
    title: 'Big air',
    blurb: 'Jumps of 4 and 5. Count both ends.',
    teach: 'Your own pad counts as 1. So a jump of 5 is thumb to little finger.',
    unit: 'white',
    sizes: [4, 5],
    low: 60,
    high: 72,
    start: 60,
    clef: 'treble',
    cues: ['words'],
    hops: 12,
    run: 4,
    hunt: 24,
    sky: 'toxic',
  },
  {
    id: 'bass',
    title: 'The deep end',
    blurb: 'Bass clef, left hand, and a faster gator.',
    teach: 'Low notes for your left hand. Lines and spaces work exactly the same down here.',
    unit: 'white',
    sizes: [2, 3, 4, 5],
    low: 48,
    high: 60,
    start: 48,
    clef: 'bass',
    cues: ['staff'],
    hops: 14,
    run: 4,
    hunt: 20,
    sky: 'toxic',
  },
  {
    id: 'ears',
    title: 'Blackout',
    blurb: 'Lights out. All you get is the sound.',
    teach: 'Two notes play. The first one is you. The second is where to land. Trust your ears.',
    unit: 'white',
    sizes: [2, 3, 5],
    low: 60,
    high: 72,
    start: 60,
    clef: 'treble',
    cues: ['ear'],
    hops: 12,
    run: 0,
    hunt: 26,
    sky: 'blackout',
  },
  {
    id: 'tiny',
    title: 'Tight squeeze',
    blurb: 'Half steps and whole steps, black keys included.',
    teach: 'A half step is the very next key, black or white. A whole step skips exactly one key.',
    unit: 'half',
    sizes: [1, 2],
    low: 60,
    high: 72,
    start: 60,
    clef: 'treble',
    cues: ['words'],
    hops: 14,
    run: 4,
    hunt: 20,
    sky: 'night',
  },
  {
    id: 'wide',
    title: 'Gator alley',
    blurb: 'Everything up to an octave. Words, staff and sound.',
    teach: 'Every hop in the game. An octave is a jump of 8: same letter, next one along.',
    unit: 'white',
    sizes: [2, 3, 4, 5, 6, 8],
    low: 60,
    high: 79,
    start: 60,
    clef: 'treble',
    cues: ['words', 'staff', 'ear'],
    hops: 16,
    run: 5,
    hunt: 18,
    sky: 'night',
  },
  {
    id: 'endless',
    title: 'No way out',
    blurb: 'Endless. It only gets faster. How far can you go?',
    teach: 'There is no far bank. The gator speeds up until it wins. Get as far as you can.',
    unit: 'white',
    sizes: [2, 3, 4, 5],
    low: 60,
    high: 72,
    start: 60,
    clef: 'treble',
    cues: ['words', 'staff'],
    hops: 600,
    run: 0,
    hunt: 20,
    sky: 'blackout',
    endless: true,
  },
];

/** Every pad in a row: the keys the frog can land on, left to right. */
export function padsFor(level: Pick<FrogLevel, 'unit' | 'low' | 'high'>): number[] {
  const out: number[] = [];
  for (let m = level.low; m <= level.high; m++) if (level.unit === 'half' || !isBlack(m)) out.push(m);
  return out;
}

export interface Hop {
  from: number;
  to: number;
  size: number;
  up: boolean;
  cue: FrogCue;
  /** Part of the golden run at the end. */
  golden: boolean;
}

/** How far it is from one key to another, counted the way the level counts. */
export function hopSize(from: number, to: number, unit: FrogUnit): number {
  return unit === 'half' ? Math.abs(to - from) : Math.abs(whiteIndex(to) - whiteIndex(from)) + 1;
}

const WHITE_NAMES: Record<number, string> = {
  2: 'Step',
  3: 'Skip',
  4: 'Jump of 4',
  5: 'Jump of 5',
  6: 'Jump of 6',
  7: 'Jump of 7',
  8: 'Octave',
};
const HALF_NAMES: Record<number, string> = { 1: 'Half step', 2: 'Whole step' };

/** "Step", "Jump of 4", "Half step"… Null when it has no name a beginner needs. */
export function hopName(size: number, unit: FrogUnit): string | null {
  return (unit === 'half' ? HALF_NAMES : WHITE_NAMES)[size] ?? null;
}

/** "Skip up" */
export function hopWords(hop: Pick<Hop, 'size' | 'up'>, unit: FrogUnit): string {
  return `${hopName(hop.size, unit)} ${hop.up ? 'up' : 'down'}`;
}

/** How to find this hop, said after a splash. */
export function hopRule(size: number, unit: FrogUnit): string {
  if (unit === 'half') {
    return size === 1 ? 'A half step is the very next key.' : 'A whole step has one key in between.';
  }
  if (size === 2) return 'A step is the key next door.';
  if (size === 3) return 'A skip jumps over one key.';
  if (size === 8) return 'An octave lands on the same letter.';
  return `Count ${size} keys, and start on your own.`;
}

/** Small seeded random numbers, so a test can replay a pond exactly. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/**
 * A path across the pond: random hops of the level's sizes that stay on the
 * pads and finish on the note they started from, so the whole path makes a
 * little tune. Sizes that haven't come up lately are more likely, and it
 * avoids rocking between the same two pads.
 */
export function makePath(level: FrogLevel, random: () => number): Hop[] {
  const pads = padsFor(level);
  const total = level.hops + level.run;
  const moves = level.sizes.flatMap((size) => {
    const d = level.unit === 'half' ? size : size - 1;
    return [
      { size, d },
      { size, d: -d },
    ];
  });
  const home = pads.indexOf(level.start);
  // canFinish[k]: pads from which home is exactly k hops away.
  const canFinish: Set<number>[] = [new Set([home])];
  for (let k = 1; k <= total; k++) {
    const set = new Set<number>();
    for (const p of canFinish[k - 1]!) {
      for (const { d } of moves) if (pads[p + d] !== undefined) set.add(p + d);
    }
    canFinish.push(set);
  }
  // Skips alone can't get home in an odd number of hops: finish as near as we can.
  const mustFinish = canFinish[total]!.has(home);

  const used = new Map<number, number>();
  const hops: Hop[] = [];
  const visited = [home];
  let at = home;
  let lastCue: FrogCue | null = null;
  const runCue: FrogCue = level.cues.includes('staff') ? 'staff' : 'words';
  for (let i = 0; i < total; i++) {
    const left = total - i - 1;
    const options = moves.filter(
      ({ d }) => pads[at + d] !== undefined && (!mustFinish || canFinish[left]!.has(at + d)),
    );
    const weights = options.map(({ size, d }) => {
      let w = 1 / (1 + (used.get(size) ?? 0));
      const to = at + d;
      if (to === visited[visited.length - 2]) w *= 0.3; // straight back again
      if (to === visited[visited.length - 2] && at === visited[visited.length - 3]) w *= 0.05; // rocking
      return w * (1 / (1 + visited.filter((v) => v === to).length * 0.4));
    });
    let r = random() * weights.reduce((a, b) => a + b, 0);
    let pick = options.length - 1;
    for (let k = 0; k < options.length; k++) {
      r -= weights[k]!;
      if (r <= 0) {
        pick = k;
        break;
      }
    }
    const { size, d } = options[pick]!;
    used.set(size, (used.get(size) ?? 0) + 1);
    // Endless swamps throw in a golden run every so often.
    const golden = level.endless ? i % 16 >= 12 : i >= level.hops;
    let cue: FrogCue;
    if (golden) cue = runCue;
    else {
      const cues = level.cues.length > 1 ? level.cues.filter((c) => c !== lastCue) : level.cues;
      cue = cues[Math.floor(random() * cues.length)]!;
    }
    lastCue = cue;
    hops.push({ from: pads[at]!, to: pads[at + d]!, size, up: d > 0, cue, golden });
    at += d;
    visited.push(at);
  }
  return hops;
}

export type FrogResult =
  /** The first note: the frog hops from the bank onto its first pad. */
  | { type: 'start' }
  | {
      type: 'hop';
      hop: Hop;
      clean: boolean;
      combo: number;
      points: number;
      multiplier: number;
      /** The multiplier just went up. */
      levelUp: boolean;
      finished: boolean;
    }
  /** Dunked. `played` names the hop that was played, if it has a name. */
  | { type: 'wrong'; midi: number; hop: Hop | null; played: string | null; tries: number; caught: boolean }
  /** The right letter in another octave: no harm done, but look closer to home. */
  | { type: 'far'; midi: number }
  /** The frog's own pad again: it just croaks (handy for hearing where you are). */
  | { type: 'croak' };

export type FrogEvent =
  /** The player has been thinking for a while: count out the pads. */
  | { type: 'help' }
  /** The gator is right behind. */
  | { type: 'close' }
  /** The gator got the frog. */
  | { type: 'caught' };

/** Seconds of thinking before help comes. */
export const HELP_AFTER = 9;
/** Keys pressed this soon after a dunk don't count, so a slip isn't punished twice. */
export const SPLASH_LOCK = 0.3;
/** How close the gator starts (0 = lost you, 1 = lunch). */
export const HEAD_START = 0.12;
/** How much a wrong note lets it gain. */
export const WRONG_GAIN = 0.27;
/** Closer than this and it's breathing down your neck. */
export const TOO_CLOSE = 0.68;

/** Clean hops in a row turn into a multiplier: x2 at 5, x3 at 10, x4 at 18. */
export function multiplierFor(combo: number): number {
  return combo >= 18 ? 4 : combo >= 10 ? 3 : combo >= 5 ? 2 : 1;
}

export class FrogGame {
  readonly level: FrogLevel;
  readonly path: Hop[];
  readonly pads: number[];
  /** Hops done. The frog sits on `path[done].from`. */
  done = 0;
  started = false;
  /** Made it to the far bank. */
  finished = false;
  /** Eaten. */
  caught = false;
  time = 0;
  score = 0;
  /** Fireflies caught (golden ones count double). They unlock frogs. */
  flies = 0;
  /** Hops done at the first try. */
  clean = 0;
  splashes = 0;
  combo = 0;
  bestCombo = 0;
  /** Dunks on the hop being tried now. */
  tries = 0;
  /** Show the way: pads counted out, and the key lit up. */
  help = false;
  /** Where the gator is: 0 = far behind, 1 = it has you. */
  danger = HEAD_START;
  /** Semitones between the swamp and where the player's hands are (whole octaves). */
  shift = 0;
  private waited = 0;
  private lockedUntil = 0;

  constructor(level: FrogLevel, seed = Date.now()) {
    this.level = level;
    this.path = makePath(level, rng(seed));
    this.pads = padsFor(level);
  }

  get total(): number {
    return this.path.length;
  }

  get over(): boolean {
    return this.finished || this.caught;
  }

  /** The hop to play now (null before the start and after the end). */
  get hop(): Hop | null {
    return this.started && !this.over ? this.path[this.done]! : null;
  }

  /** Where the frog is sitting. */
  get at(): number {
    return this.done === 0 ? this.level.start : this.path[this.done - 1]!.to;
  }

  /** The note to play next. */
  get target(): number {
    return this.started ? (this.path[this.done] ?? this.path[this.total - 1]!).to : this.level.start;
  }

  get multiplier(): number {
    return multiplierFor(this.combo);
  }

  /** The run so far as a tune, first pad to last. */
  get tune(): number[] {
    return [this.level.start, ...this.path.slice(0, this.done).map((h) => h.to)];
  }

  /** Seconds the gator needs right now; endless swamps wind it up to twice the speed and more. */
  get hunt(): number {
    return this.level.endless ? this.level.hunt / (1 + this.done / 45) : this.level.hunt;
  }

  update(dt: number): FrogEvent[] {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    if (!this.started || this.over) return [];
    const events: FrogEvent[] = [];
    this.waited += dt;
    if (!this.help && this.waited >= HELP_AFTER) {
      this.help = true;
      events.push({ type: 'help' });
    }
    const before = this.danger;
    this.danger = Math.min(1, this.danger + dt / this.hunt);
    if (before < TOO_CLOSE && this.danger >= TOO_CLOSE) events.push({ type: 'close' });
    if (this.danger >= 1) {
      this.caught = true;
      this.combo = 0;
      events.push({ type: 'caught' });
    }
    return events;
  }

  /**
   * The player played a note. `anyOctave` for the microphone, which can mix
   * octaves up; `mayShift` for a real keyboard, where hands can be anywhere.
   * Null when nothing should happen.
   */
  press(played: number, opts: { anyOctave?: boolean; mayShift?: boolean } = {}): FrogResult | null {
    if (this.over || this.time < this.lockedUntil) return null;
    const sameLetter = (m: number) => pitchClass(m) === pitchClass(played);

    if (!this.started) {
      const start = this.level.start;
      if (sameLetter(start) && (played === start || opts.anyOctave || opts.mayShift)) {
        this.shift = opts.anyOctave ? 0 : played - start;
        this.started = true;
        return { type: 'start' };
      }
      return sameLetter(start)
        ? { type: 'far', midi: played }
        : { type: 'wrong', midi: played, hop: null, played: null, tries: 0, caught: false };
    }

    const midi = played - this.shift;
    const hop = this.path[this.done]!;
    if (midi === hop.to || (opts.anyOctave && sameLetter(hop.to))) return this.land(hop);
    if (midi === hop.from || (opts.anyOctave && sameLetter(hop.from))) return { type: 'croak' };
    if (pitchClass(midi) === pitchClass(hop.to)) return { type: 'far', midi };

    this.splashes++;
    this.tries++;
    this.combo = 0;
    this.help = true;
    this.waited = 0;
    this.lockedUntil = this.time + SPLASH_LOCK;
    this.danger = Math.min(1, this.danger + WRONG_GAIN);
    this.caught = this.danger >= 1;
    const black = this.level.unit === 'white' && isBlack(midi);
    const name = black || opts.anyOctave ? null : hopName(hopSize(hop.from, midi, this.level.unit), this.level.unit);
    const direction = midi > hop.from ? 'up' : 'down';
    return {
      type: 'wrong',
      midi,
      hop,
      played: name && `${name} ${direction}`,
      tries: this.tries,
      caught: this.caught,
    };
  }

  private land(hop: Hop): FrogResult {
    const clean = this.tries === 0;
    const before = this.multiplier;
    let points = 0;
    if (clean) {
      this.clean++;
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.flies += hop.golden ? 2 : 1;
      // Quick hops score up to double, and shake the gator off better.
      const quick = Math.max(0, 1 - this.waited / 5);
      points = Math.round((100 + 100 * quick) / 10) * 10 * this.multiplier * (hop.golden ? 2 : 1);
      this.danger -= 0.12 + 0.06 * quick;
    } else {
      points = 20;
      this.danger -= 0.05;
    }
    this.danger = Math.max(0.03, this.danger);
    this.score += points;
    this.done++;
    this.tries = 0;
    this.help = false;
    this.waited = 0;
    this.finished = this.done >= this.total;
    return {
      type: 'hop',
      hop,
      clean,
      combo: this.combo,
      points,
      multiplier: this.multiplier,
      levelUp: this.multiplier > before,
      finished: this.finished,
    };
  }

  /** How the run went, S to D. Getting eaten is a D, except in endless, where it's how far you got. */
  get rank(): FrogRank {
    if (this.level.endless) return endlessRank(this.done);
    return this.caught ? 'D' : frogRank(this.clean, this.total);
  }
}

export type FrogRank = 'S' | 'A' | 'B' | 'C' | 'D';
const RANKS: readonly FrogRank[] = ['D', 'C', 'B', 'A', 'S'];

/** S is flawless. */
export function frogRank(clean: number, total: number): FrogRank {
  const part = total === 0 ? 0 : clean / total;
  return part >= 1 ? 'S' : part >= 0.85 ? 'A' : part >= 0.65 ? 'B' : 'C';
}

export function endlessRank(hops: number): FrogRank {
  return hops >= 60 ? 'S' : hops >= 40 ? 'A' : hops >= 24 ? 'B' : hops >= 12 ? 'C' : 'D';
}

/** Frogs to play as, unlocked by all the fireflies a player has ever caught. */
export const FROG_SKINS = [
  { id: 'volt', name: 'Volt', flies: 0 },
  { id: 'toxic', name: 'Toxic', flies: 40 },
  { id: 'ninja', name: 'Ninja', flies: 100 },
  { id: 'lava', name: 'Lava', flies: 200 },
  { id: 'phantom', name: 'Phantom', flies: 350 },
  { id: 'boss', name: 'The Boss', flies: 600 },
] as const;
export type FrogSkinId = (typeof FROG_SKINS)[number]['id'];

export interface FrogStash {
  /** Every firefly ever caught. */
  flies: number;
  skin: FrogSkinId;
}
export const EMPTY_STASH: FrogStash = { flies: 0, skin: 'volt' };

export function isFrogStash(v: unknown): v is FrogStash {
  const s = v as Partial<FrogStash> | null;
  return !!s && typeof s === 'object' && typeof s.flies === 'number' && FROG_SKINS.some((k) => k.id === s.skin);
}

/** Frogs opened by going from `before` to `after` fireflies. */
export function newSkins(before: number, after: number) {
  return FROG_SKINS.filter((k) => k.flies > before && k.flies <= after);
}

/** The hops to show together: the whole golden run, or just the hop in hand. */
export function hopsOnSign(game: Pick<FrogGame, 'path' | 'done'>): { hops: Hop[]; index: number } {
  const hop = game.path[game.done];
  if (!hop) return { hops: [], index: 0 };
  if (!hop.golden) return { hops: [hop], index: 0 };
  let first = game.done;
  let last = game.done;
  while (game.path[first - 1]?.golden) first--;
  while (game.path[last + 1]?.golden) last++;
  return { hops: game.path.slice(first, last + 1), index: game.done - first };
}

/** Best run per swamp. `hops` is how far, for the endless one. */
export interface FrogBest {
  score: number;
  rank: FrogRank;
  hops: number;
}
export type FrogRecords = Record<string, FrogBest>;

export function isFrogRecords(v: unknown): v is FrogRecords {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Object.values(v).every((r) => {
    const rec = r as Partial<FrogBest> | null;
    return (
      !!rec &&
      typeof rec === 'object' &&
      typeof rec.score === 'number' &&
      typeof rec.hops === 'number' &&
      RANKS.includes(rec.rank as FrogRank)
    );
  });
}

/** Keep the best of each. */
export function withFrogBest(records: FrogRecords, id: string, run: FrogBest): FrogRecords {
  const old = records[id];
  if (!old) return { ...records, [id]: run };
  return {
    ...records,
    [id]: {
      score: Math.max(old.score, run.score),
      hops: Math.max(old.hops, run.hops),
      rank: RANKS[Math.max(RANKS.indexOf(old.rank), RANKS.indexOf(run.rank))]!,
    },
  };
}
