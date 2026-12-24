/**
 * Frog Leap: a frog crosses a pond by hopping an interval at a time. Every row
 * of lily pads lines up with the piano's keys, so a step (the key next door)
 * looks, feels and sounds like a small hop, a skip like a bigger one. The game
 * asks for a hop in words, as two notes on a staff, or by ear, and the player
 * plays the note the frog should land on. A wrong note lands the frog in the
 * water: it swims back, says which hop that was, and tries again. Nobody loses;
 * clean hops catch fireflies, and fireflies make the stars.
 *
 * Direction matters here (a skip up is not a sixth down), so notes count in
 * their own octave. A MIDI player may start in any octave and the pond moves
 * there; the microphone can mix octaves up, so for it any octave counts.
 *
 * Pure logic: the screen calls `press` for each key and `update(dt)` each
 * frame, and draws the pond.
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
  /** Seconds before the frog's pad sinks under it. */
  sink?: number;
  /** Light up the pad to land on (the first level: just see and feel the distance). */
  show?: boolean;
  sky: 'morning' | 'sunset' | 'night';
}

export const FROG_LEVELS: readonly FrogLevel[] = [
  {
    id: 'steps',
    title: 'Baby steps',
    blurb: 'Step to the pad next door, up or down.',
    teach: 'A step goes to the key right next door. Up is to the right. Down is to the left.',
    unit: 'white',
    sizes: [2],
    low: 60,
    high: 67,
    start: 60,
    clef: 'treble',
    cues: ['words'],
    hops: 8,
    run: 4,
    show: true,
    sky: 'morning',
  },
  {
    id: 'skips',
    title: 'Skip a pad',
    blurb: 'A skip jumps over one key.',
    teach: 'A skip jumps over one white key, and lands on the next one.',
    unit: 'white',
    sizes: [3],
    low: 60,
    high: 76,
    start: 60,
    clef: 'treble',
    cues: ['words'],
    hops: 8,
    run: 4,
    sky: 'morning',
  },
  {
    id: 'mix',
    title: 'Step or skip?',
    blurb: 'Both kinds of hop. Listen for which one.',
    teach: 'Now they are mixed. A step goes next door. A skip jumps over one.',
    unit: 'white',
    sizes: [2, 3],
    low: 60,
    high: 72,
    start: 60,
    clef: 'treble',
    cues: ['words'],
    hops: 10,
    run: 4,
    sky: 'morning',
  },
  {
    id: 'read',
    title: 'Reading hops',
    blurb: 'See the hop on the staff: how far apart are the notes?',
    teach:
      'Look at the two notes. From a line to the space beside it is a step. From a line to the next line is a skip.',
    unit: 'white',
    sizes: [2, 3],
    low: 60,
    high: 72,
    start: 64,
    clef: 'treble',
    cues: ['staff'],
    hops: 10,
    run: 4,
    sky: 'sunset',
  },
  {
    id: 'jumps',
    title: 'Big jumps',
    blurb: 'Jumps of 4 and 5. Count both ends.',
    teach: 'For a jump, count the pads. The pad you are on is number one. A jump of 5 is thumb to little finger.',
    unit: 'white',
    sizes: [4, 5],
    low: 60,
    high: 72,
    start: 60,
    clef: 'treble',
    cues: ['words'],
    hops: 10,
    run: 4,
    sky: 'sunset',
  },
  {
    id: 'bass',
    title: 'Left bank',
    blurb: 'Read steps, skips and jumps in the bass clef. Don’t let your pad sink!',
    teach:
      'These are low notes for your left hand. Lines and spaces work just the same. Your pad sinks slowly, so keep hopping.',
    unit: 'white',
    sizes: [2, 3, 4, 5],
    low: 48,
    high: 60,
    start: 48,
    clef: 'bass',
    cues: ['staff'],
    hops: 12,
    run: 4,
    sink: 14,
    sky: 'sunset',
  },
  {
    id: 'ears',
    title: 'Frog ears',
    blurb: 'No words, no staff. Listen to the hop, then play it.',
    teach: 'Listen! The first note is your pad. The second note is where to land. Is it close by, or far away?',
    unit: 'white',
    sizes: [2, 3, 5],
    low: 60,
    high: 72,
    start: 60,
    clef: 'treble',
    cues: ['ear'],
    hops: 10,
    run: 0,
    sky: 'night',
  },
  {
    id: 'tiny',
    title: 'Half and whole',
    blurb: 'The smallest hops, with the black keys too.',
    teach: 'A half step is the very next key, black or white. A whole step has one key hiding in between.',
    unit: 'half',
    sizes: [1, 2],
    low: 60,
    high: 72,
    start: 60,
    clef: 'treble',
    cues: ['words'],
    hops: 12,
    run: 4,
    sky: 'night',
  },
  {
    id: 'wide',
    title: 'The wide river',
    blurb: 'Every hop up to an octave: said, written and sung.',
    teach: 'Every kind of hop is here. An octave is a jump of 8, from one C all the way to the next C.',
    unit: 'white',
    sizes: [2, 3, 4, 5, 6, 8],
    low: 60,
    high: 79,
    start: 60,
    clef: 'treble',
    cues: ['words', 'staff', 'ear'],
    hops: 14,
    run: 5,
    sink: 14,
    sky: 'night',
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
    const golden = i >= level.hops;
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
  | { type: 'hop'; hop: Hop; clean: boolean; combo: number; flies: number; finished: boolean }
  /** Splash. `played` names the hop that was played, if it has a name. */
  | { type: 'wrong'; midi: number; hop: Hop | null; played: string | null; tries: number }
  /** The right letter in another octave: no harm done, but look closer to home. */
  | { type: 'far'; midi: number }
  /** The frog's own pad again: it just croaks (handy for hearing where you are). */
  | { type: 'croak' };

export type FrogEvent =
  /** The player has been thinking for a while: count out the pads. */
  | { type: 'help' }
  /** The pad sank under the frog. */
  | { type: 'sunk' };

/** Seconds of thinking before help comes. */
export const HELP_AFTER = 10;
/** Keys pressed this soon after a splash don't count, so a slip isn't punished twice. */
export const SPLASH_LOCK = 0.3;

export class FrogGame {
  readonly level: FrogLevel;
  readonly path: Hop[];
  readonly pads: number[];
  /** Hops done. The frog sits on `path[done].from`. */
  done = 0;
  started = false;
  finished = false;
  time = 0;
  /** Fireflies caught (golden ones count double). */
  flies = 0;
  /** Hops done at the first try. */
  clean = 0;
  splashes = 0;
  combo = 0;
  bestCombo = 0;
  /** Splashes on the hop being tried now. */
  tries = 0;
  /** Show the way: pads counted out, and the key lit up. */
  help = false;
  /** Seconds until the pad sinks (Infinity when this level's pads float). */
  sinkLeft: number;
  /** Semitones between the pond and where the player's hands are (whole octaves). */
  shift = 0;
  private waited = 0;
  private lockedUntil = 0;

  constructor(level: FrogLevel, seed = Date.now()) {
    this.level = level;
    this.path = makePath(level, rng(seed));
    this.pads = padsFor(level);
    this.sinkLeft = level.sink ?? Infinity;
  }

  get total(): number {
    return this.path.length;
  }

  /** The most fireflies this pond has. */
  get maxFlies(): number {
    return this.path.reduce((n, h) => n + (h.golden ? 2 : 1), 0);
  }

  /** The hop to play now (null before the start and after the end). */
  get hop(): Hop | null {
    return this.started && !this.finished ? this.path[this.done]! : null;
  }

  /** Where the frog is sitting. */
  get at(): number {
    return this.done === 0 ? this.level.start : this.path[this.done - 1]!.to;
  }

  /** The note to play next. */
  get target(): number {
    return this.started ? (this.path[this.done] ?? this.path[this.total - 1]!).to : this.level.start;
  }

  /** How full the time before sinking is, 1 → 0. */
  get dry(): number {
    return this.level.sink ? Math.max(0, this.sinkLeft / this.level.sink) : 1;
  }

  /** The whole path as a tune, first pad to last. */
  get tune(): number[] {
    return [this.level.start, ...this.path.map((h) => h.to)];
  }

  update(dt: number): FrogEvent[] {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    if (!this.started || this.finished) return [];
    const events: FrogEvent[] = [];
    this.waited += dt;
    if (!this.help && this.waited >= HELP_AFTER) {
      this.help = true;
      events.push({ type: 'help' });
    }
    if (this.level.sink) {
      this.sinkLeft -= dt;
      if (this.sinkLeft <= 0) {
        this.splash();
        events.push({ type: 'sunk' });
      }
    }
    return events;
  }

  private splash() {
    this.splashes++;
    this.tries++;
    this.combo = 0;
    this.help = true;
    this.waited = 0;
    this.sinkLeft = this.level.sink ?? Infinity;
  }

  /**
   * The player played a note. `anyOctave` for the microphone, which can mix
   * octaves up; `mayShift` for a real keyboard, where hands can be anywhere.
   * Null when nothing should happen.
   */
  press(played: number, opts: { anyOctave?: boolean; mayShift?: boolean } = {}): FrogResult | null {
    if (this.finished || this.time < this.lockedUntil) return null;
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
        : { type: 'wrong', midi: played, hop: null, played: null, tries: 0 };
    }

    const midi = played - this.shift;
    const hop = this.path[this.done]!;
    if (midi === hop.to || (opts.anyOctave && sameLetter(hop.to))) return this.land(hop);
    if (midi === hop.from || (opts.anyOctave && sameLetter(hop.from))) return { type: 'croak' };
    if (pitchClass(midi) === pitchClass(hop.to)) return { type: 'far', midi };

    this.splash();
    this.lockedUntil = this.time + SPLASH_LOCK;
    const black = this.level.unit === 'white' && isBlack(midi);
    const name = black || opts.anyOctave ? null : hopName(hopSize(hop.from, midi, this.level.unit), this.level.unit);
    const direction = midi > hop.from ? 'up' : 'down';
    return { type: 'wrong', midi, hop, played: name && `${name} ${direction}`, tries: this.tries };
  }

  private land(hop: Hop): FrogResult {
    const clean = this.tries === 0;
    if (clean) {
      this.clean++;
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.flies += hop.golden ? 2 : 1;
    }
    this.done++;
    this.tries = 0;
    this.help = false;
    this.waited = 0;
    this.sinkLeft = this.level.sink ?? Infinity;
    this.finished = this.done >= this.total;
    return { type: 'hop', hop, clean, combo: this.combo, flies: this.flies, finished: this.finished };
  }

  get stars(): number {
    return frogStars(this.clean, this.total);
  }
}

/** Reaching the far bank is always worth a star; clean hops earn the others. */
export function frogStars(clean: number, total: number): number {
  const part = total === 0 ? 0 : clean / total;
  return part >= 0.9 ? 3 : part >= 0.65 ? 2 : 1;
}

/** The hops to show together: the whole golden run, or just the hop in hand. */
export function hopsOnSign(game: Pick<FrogGame, 'path' | 'done'>): { hops: Hop[]; index: number } {
  const hop = game.path[game.done];
  if (!hop) return { hops: [], index: 0 };
  if (!hop.golden) return { hops: [hop], index: 0 };
  const first = game.path.findIndex((h) => h.golden);
  return { hops: game.path.slice(first), index: game.done - first };
}

export type FrogRecords = Record<string, { stars: number; flies: number }>;

export function isFrogRecords(v: unknown): v is FrogRecords {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Object.values(v).every((r) => {
    const rec = r as { stars?: unknown; flies?: unknown } | null;
    return !!rec && typeof rec === 'object' && typeof rec.stars === 'number' && typeof rec.flies === 'number';
  });
}

/** Keep the better stars and the fuller jar. */
export function withFrogBest(records: FrogRecords, id: string, stars: number, flies: number): FrogRecords {
  const old = records[id];
  return {
    ...records,
    [id]: { stars: Math.max(old?.stars ?? 0, stars), flies: Math.max(old?.flies ?? 0, flies) },
  };
}
