/**
 * Echo Parrot: a sound battle against a rival bird, turn about.
 *
 * They sing a tune over the beat and the player copies it by ear; a wrong note
 * costs a feather. After a couple of rounds the player leads: they make up a
 * tune and the rival has to copy that. Tunes are given points for being tricky
 * (`trickOf`), and one that gets past the rival's `line` makes it slip and lose
 * a feather. Copying in time builds a streak, and rattles the rival, which
 * lowers the line. Whoever runs out of feathers first is plucked.
 *
 * All times here are in beats of the drum loop, which never stops.
 */
import type { Rng } from './ear';

export type RivalId = 'crumbs' | 'gary' | 'hoot' | 'magda' | 'valentina' | 'mortimer' | 'echo' | 'mirror';

export interface Rival {
  id: RivalId;
  name: string;
  /** Where the battle is. */
  place: string;
  blurb: string;
  /** What to know before the battle. */
  teach: string;
  /** Notes it sings, low to high. */
  pool: readonly number[];
  /** Biggest jump between two notes, counted in steps along the pool. */
  maxLeap: number;
  /** Beats from one note to the next, and how likely each is. */
  gaps: readonly (readonly [beats: number, weight: number])[];
  bpm: number;
  /** Notes in the first tune. */
  start: number;
  /** Tunes it sings before the player leads. */
  rounds: number;
  /** Longest tune it sings. */
  longest: number;
  feathers: number;
  /** How tricky a tune must be to trip it up, 0–100. */
  nerve: number;
  /** The keyboard on screen. */
  low: number;
  high: number;
  /** No turns and no end: the tune just keeps growing. */
  endless?: boolean;
}

export const RIVALS: readonly Rival[] = [
  {
    id: 'crumbs',
    name: 'Crumbs',
    place: 'The Underpass',
    blurb: 'C, D and E. Lives under a bridge and thinks he owns it.',
    teach: 'He only knows three notes: C, D and E. Copy him, then make up something he can’t.',
    pool: [60, 62, 64],
    maxLeap: 2,
    gaps: [[1, 1]],
    bpm: 86,
    start: 2,
    rounds: 2,
    longest: 6,
    feathers: 3,
    nerve: 20,
    low: 60,
    high: 72,
  },
  {
    id: 'gary',
    name: 'Gary',
    place: 'The Pier',
    blurb: 'C to G, with quick notes. Wanted for chip theft.',
    teach: 'Five notes now, C to G, and some come in quick pairs. Listen for the rhythm too.',
    pool: [60, 62, 64, 65, 67],
    maxLeap: 2,
    gaps: [
      [1, 3],
      [0.5, 2],
    ],
    bpm: 80,
    start: 3,
    rounds: 2,
    longest: 7,
    feathers: 3,
    nerve: 28,
    low: 60,
    high: 72,
  },
  {
    id: 'hoot',
    name: 'DJ Hoot',
    place: 'The Rooftop',
    blurb: 'C to G, fast. Hasn’t slept since 2019.',
    teach: 'Same five notes, faster beat. Some notes hang on, so don’t rush them.',
    pool: [60, 62, 64, 65, 67],
    maxLeap: 3,
    gaps: [
      [1, 4],
      [2, 1],
    ],
    bpm: 116,
    start: 3,
    rounds: 2,
    longest: 7,
    feathers: 4,
    nerve: 35,
    low: 60,
    high: 72,
  },
  {
    id: 'magda',
    name: 'Magda',
    place: 'The Lock-Up',
    blurb: 'C to A, funky. Everything she owns used to be yours.',
    teach: 'C up to A, with notes between the beats. She will steal your tune if it’s an easy one.',
    pool: [60, 62, 64, 65, 67, 69],
    maxLeap: 3,
    gaps: [
      [1, 2],
      [0.5, 3],
    ],
    bpm: 92,
    start: 3,
    rounds: 2,
    longest: 8,
    feathers: 4,
    nerve: 42,
    low: 60,
    high: 72,
  },
  {
    id: 'valentina',
    name: 'Valentina',
    place: 'The Pool Party',
    blurb: 'C to high C, big jumps. Has never apologised.',
    teach: 'The whole octave, C to C, and she likes a big dramatic jump.',
    pool: [60, 62, 64, 65, 67, 69, 71, 72],
    maxLeap: 4,
    gaps: [
      [1, 3],
      [0.5, 2],
    ],
    bpm: 104,
    start: 3,
    rounds: 2,
    longest: 8,
    feathers: 4,
    nerve: 49,
    low: 60,
    high: 72,
  },
  {
    id: 'mortimer',
    name: 'Mortimer',
    place: 'The Graveyard',
    blurb: 'Low A to A, slow and sneaky. He’s waiting for you to stop moving.',
    teach: 'A minor: white keys from A to A. It’s slow, but the notes land where you don’t expect.',
    pool: [57, 59, 60, 62, 64, 65, 67, 69],
    maxLeap: 4,
    gaps: [
      [1, 3],
      [0.5, 2],
      [1.5, 2],
    ],
    bpm: 76,
    start: 4,
    rounds: 2,
    longest: 8,
    feathers: 5,
    nerve: 55,
    low: 57,
    high: 72,
  },
  {
    id: 'echo',
    name: 'Echo',
    place: 'The Arena',
    blurb: 'The blues, black keys and all. Undefeated. Won’t shut up about it.',
    teach: 'The blues: C, E flat, F, F sharp, G, B flat, C. The original. Copy that.',
    pool: [60, 63, 65, 66, 67, 70, 72],
    maxLeap: 3,
    gaps: [
      [1, 3],
      [0.5, 3],
    ],
    bpm: 88,
    start: 4,
    rounds: 2,
    longest: 9,
    feathers: 5,
    nerve: 62,
    low: 60,
    high: 72,
  },
  {
    id: 'mirror',
    name: 'The Mirror',
    place: 'Nowhere',
    blurb: 'Endless. One tune that grows until you drop a note. Then two more chances.',
    teach: 'It’s you, but backwards. One tune, one note longer every time, no way to win. How far can you get?',
    pool: [60, 62, 64, 65, 67, 69, 71, 72],
    maxLeap: 2,
    gaps: [
      [1, 4],
      [0.5, 1],
    ],
    bpm: 96,
    start: 3,
    rounds: Infinity,
    longest: Infinity,
    feathers: 1,
    nerve: 0,
    low: 60,
    high: 72,
    endless: true,
  },
];

export function rivalOf(id: RivalId): Rival {
  return RIVALS.find((r) => r.id === id) ?? RIVALS[0]!;
}

/** The rivals to beat, in order (the mirror can't be beaten, and is always open). */
export const LADDER: readonly Rival[] = RIVALS.filter((r) => !r.endless);

export const START_FEATHERS = 4;
/** The mirror is meant to end. */
const ENDLESS_FEATHERS = 3;

/** One note of a tune; `at` and `gap` (to the next note) in beats from its start. */
export interface TuneNote {
  midi: number;
  at: number;
  gap: number;
}

/** Two notes match if they have the same name, in any octave (a real piano may be played higher or lower). */
export const sameNote = (a: number, b: number): boolean => (((a - b) % 12) + 12) % 12 === 0;

function weighted<T>(rng: Rng, options: readonly { value: T; weight: number }[]): T {
  let r = rng() * options.reduce((s, o) => s + o.weight, 0);
  for (const o of options) {
    r -= o.weight;
    if (r < 0) return o.value;
  }
  return options[options.length - 1]!.value;
}

/**
 * The next note of a tune. Tunes mostly move by step, like real songs; bigger
 * jumps are rarer. Never the same note three times running.
 */
export function nextNote(rng: Rng, rival: Pick<Rival, 'pool' | 'maxLeap'>, tune: readonly number[]): number {
  const pool = rival.pool;
  const prev = tune[tune.length - 1];
  if (prev === undefined) return pool[Math.floor(rng() * pool.length)]!;
  const at = Math.max(0, pool.indexOf(prev));
  const twice = tune.length >= 2 && tune[tune.length - 2] === prev;
  const options: { value: number; weight: number }[] = [];
  for (let d = -rival.maxLeap; d <= rival.maxLeap; d++) {
    const i = at + d;
    if (i < 0 || i >= pool.length) continue;
    if (d === 0 && twice) continue;
    // Steps are most likely, repeats and small skips next, big jumps least.
    const weight = d === 0 ? 1.5 : Math.abs(d) === 1 ? 4 : Math.abs(d) === 2 ? 1.5 : 0.6;
    options.push({ value: pool[i]!, weight });
  }
  return weighted(rng, options);
}

/** The tune with one more note on the end; the old notes stay as they were. */
export function growTune(rng: Rng, rival: Rival, tune: readonly TuneNote[]): TuneNote[] {
  const last = tune[tune.length - 1];
  const midi = nextNote(
    rng,
    rival,
    tune.map((n) => n.midi),
  );
  const at = last ? last.at + last.gap : 0;
  // Two quick notes in a row, or one and a half and a half: back on the beat either way.
  const offBeat = at % 1 !== 0;
  const gap = offBeat
    ? 0.5
    : weighted(
        rng,
        rival.gaps.map(([value, weight]) => ({ value, weight })),
      );
  return [...tune, { midi, at, gap }];
}

export function makeTune(rng: Rng, rival: Rival, length: number): TuneNote[] {
  let tune: TuneNote[] = [];
  while (tune.length < length) tune = growTune(rng, rival, tune);
  return tune;
}

// ---------------------------------------------------------------- how tricky

const WHITE = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6];
/** Counts white keys, with black keys half-way between. */
const height = (midi: number) => Math.floor(midi / 12) * 7 + WHITE[((midi % 12) + 12) % 12]!;
const isBlackKey = (midi: number) => WHITE[((midi % 12) + 12) % 12]! % 1 !== 0;

export interface Trick {
  /** 0–100. */
  total: number;
  /** What each note added. */
  parts: number[];
  /** The rival has heard (most of) this one before. */
  known: boolean;
}

/** Share of a tune's moves that appear, in a row, in one played before. */
function overlap(a: readonly number[], b: readonly number[]): number {
  const moves = (t: readonly number[]) => t.slice(1).map((m, i) => m - t[i]!);
  const x = moves(a);
  const y = moves(b);
  let best = 0;
  for (let i = 0; i < x.length; i++)
    for (let j = 0; j < y.length; j++) {
      let n = 0;
      while (i + n < x.length && j + n < y.length && x[i + n] === y[j + n]) n++;
      best = Math.max(best, n);
    }
  return x.length ? best / x.length : 0;
}

/**
 * How hard a tune is to copy: big jumps, changes of direction, black keys, new
 * notes and changes of speed all count, note by note. A tune that was used
 * before is worth a third.
 */
export function trickOf(tune: readonly TuneNote[], before: readonly (readonly TuneNote[])[] = []): Trick {
  const seen = new Set<number>();
  let way = 0;
  const parts = tune.map((n, i) => {
    const fresh = !seen.has(n.midi);
    seen.add(n.midi);
    const prev = tune[i - 1];
    if (!prev) return 0;
    const jump = height(n.midi) - height(prev.midi);
    const size = Math.abs(jump);
    let p = size === 0 ? 0 : size <= 1 ? 3 : size <= 2 ? 6 : size <= 3 ? 9 : 12;
    const dir = Math.sign(jump);
    if (dir && way && dir !== way) p += 2;
    if (dir) way = dir;
    if (isBlackKey(n.midi)) p += 3;
    if (fresh) p += 1;
    if (i > 1 && prev.gap !== tune[i - 2]!.gap) p += 3;
    return p;
  });
  const midis = tune.map((n) => n.midi);
  const known = before.some(
    (b) =>
      overlap(
        midis,
        b.map((n) => n.midi),
      ) >= 0.7,
  );
  const scale = known ? 1 / 3 : 1;
  const sum = parts.reduce((a, b) => a + b, 0) * scale;
  return { total: Math.min(100, Math.round(sum)), parts, known };
}

/** Shortest and longest tune the player can lead with. */
export const LEAD_MIN = 3;
export const LEAD_MAX = 8;
/** Beats of silence that end a tune. */
export const LEAD_END = 2.5;
/** This far past the line is a burn: the rival demands to hear it again, for a second feather. */
export const BURN = 18;
/** The line never drops below this. */
const LOWEST_LINE = 10;

// ---------------------------------------------------------------- in time

export type Rating = 'tight' | 'ok' | 'off';
/** How far from the beat still counts, in seconds. */
const TIGHT = 0.08;
const OK = 0.17;
const POINTS: Record<Rating, number> = { tight: 20, ok: 10, off: 5 };
/** Notes in time for each step of the multiplier. */
export const STREAK_STEP = 8;
export const MAX_MULTIPLIER = 4;

export type Phase =
  /** A breather; the next thing starts at `next`. */
  | 'break'
  /** The rival is singing. */
  | 'listen'
  /** The player copies it. */
  | 'copy'
  /** The player makes one up. */
  | 'lead'
  /** The rival tries to copy it. */
  | 'answer'
  /** "Do it again": the player repeats their own tune. */
  | 'prove'
  | 'over';

export type Side = 'you' | 'them';

export type BattleEvent =
  /** The rival will sing these at `from` (beats); it goes wrong on note `slip`. */
  | { type: 'sing'; notes: readonly TuneNote[]; from: number; slip: number | null; answer: boolean }
  /** The player's turn to do something. */
  | { type: 'turn'; phase: 'copy' | 'lead' | 'prove' }
  | { type: 'note'; rating: Rating; points: number; levelUp: boolean }
  | { type: 'wrong'; midi: number; want: number }
  | { type: 'copied'; clean: boolean }
  | { type: 'regrow' }
  | { type: 'leadNote'; midi: number; trick: Trick }
  /** Stopped after a note or two: start again. */
  | { type: 'short' }
  | { type: 'sent'; trick: Trick; line: number }
  /** The rival fluffed it, on the way from one note to the next. */
  | { type: 'slip'; from: number; to: number; burn: boolean }
  | { type: 'survived'; known: boolean }
  | { type: 'proved' }
  | { type: 'fluke' }
  | { type: 'over'; won: boolean };

export interface BattleResult {
  won: boolean;
  /** Won without losing a feather. */
  flawless: boolean;
  score: number;
  /** Longest tune copied. */
  longest: number;
  /** Feathers to keep. */
  loot: number;
}

/** The next even beat at least `wait` beats away. */
const soon = (beat: number, wait: number) => Math.ceil((beat + wait) / 2) * 2;

export class BattleGame {
  phase: Phase = 'break';
  /** The tune to copy, or the one the player made up. */
  tune: TuneNote[];
  /** How each note of the copy went. */
  copied: Rating[] = [];
  you: number;
  them: number;
  readonly most: number;
  score = 0;
  combo = 0;
  bestCombo = 0;
  longest = 0;
  verse = 0;
  round = 0;
  /** The keys light up while the rival sings (after a mistake). */
  showKeys = false;
  /** Mistakes on this tune. */
  tries = 0;
  wrongNote: number | null = null;
  won = false;
  /** Beat the rival's turn starts, while it's coming or going on. */
  singsAt = 0;
  /** The note the rival will slip on. */
  slip: number | null = null;
  /** The player's tunes so far. */
  readonly leads: TuneNote[][] = [];
  trick: Trick = { total: 0, parts: [], known: false };
  /** How late this player's notes arrive, in seconds: learned as they play. */
  lag = 0;

  private rattle = 0;
  private lost = 0;
  private burning = false;
  /** What happens at `next`. */
  private then: 'listen' | 'answer' | 'lead' | 'prove' = 'listen';
  private next = 0;
  /** Beat the copy's first note was on. */
  private anchor = 0;
  private lastLead = 0;
  private readonly spb: number;

  constructor(
    readonly rival: Rival,
    private readonly rng: Rng,
  ) {
    this.spb = 60 / rival.bpm;
    this.most = rival.endless ? ENDLESS_FEATHERS : START_FEATHERS;
    this.you = this.most;
    this.them = rival.feathers;
    this.tune = makeTune(rng, rival, rival.start);
  }

  /** How tricky a tune has to be right now. Copying well brings it down. */
  get line(): number {
    return Math.max(LOWEST_LINE, this.rival.nerve - this.rattle);
  }

  /** 0 cocky – 1 falling apart. */
  get nerves(): number {
    const plucked = this.rival.endless ? 0 : 1 - this.them / this.rival.feathers;
    return Math.min(1, plucked * 0.75 + this.rattle / 60);
  }

  get multiplier(): number {
    return Math.min(MAX_MULTIPLIER, 1 + Math.floor(this.combo / STREAK_STEP));
  }

  get result(): BattleResult {
    const flawless = this.won && this.lost === 0;
    const loot = this.rival.endless
      ? Math.floor(Math.max(0, this.longest - this.rival.start + 1) / 2)
      : this.rival.feathers - this.them + (flawless ? 1 : 0);
    return { won: this.won, flawless, score: this.score, longest: this.longest, loot };
  }

  /** What's going on, or about to. */
  get now(): Exclude<Phase, 'break'> {
    return this.phase === 'break' ? this.then : this.phase;
  }

  /** Begin: the first tune starts `wait` beats from now. */
  begin(beat: number, wait = 4): BattleEvent[] {
    return this.planSong(beat, wait, null, false);
  }

  private planSong(beat: number, wait: number, slip: number | null, answer: boolean): BattleEvent[] {
    this.phase = 'break';
    this.then = answer ? 'answer' : 'listen';
    this.singsAt = this.next = soon(beat, wait);
    this.slip = slip;
    return [{ type: 'sing', notes: this.tune, from: this.next, slip, answer }];
  }

  private plan(then: 'lead' | 'prove', beat: number, wait: number): void {
    this.phase = 'break';
    this.then = then;
    this.next = beat + wait;
  }

  /** Move on to `beat`. */
  update(beat: number): BattleEvent[] {
    const out: BattleEvent[] = [];
    switch (this.phase) {
      case 'break':
        if (beat < this.next) break;
        this.phase = this.then;
        this.copied = [];
        this.wrongNote = null;
        if (this.then === 'lead') {
          this.tune = [];
          this.trick = trickOf([]);
        }
        if (this.then === 'lead' || this.then === 'prove') out.push({ type: 'turn', phase: this.then });
        break;
      case 'listen':
        // The turn opens a moment after the last note, so an eager start on the next beat counts.
        if (beat >= this.singsAt + this.tune.at(-1)!.at + 0.55) {
          this.phase = 'copy';
          out.push({ type: 'turn', phase: 'copy' });
        }
        break;
      case 'lead': {
        const n = this.tune.length;
        const quiet = beat - this.lastLead;
        if (n >= LEAD_MAX ? quiet > 0.75 : n >= LEAD_MIN && quiet > LEAD_END) out.push(...this.send(beat));
        else if (n && n < LEAD_MIN && quiet > LEAD_END + 1.5) {
          this.tune = [];
          this.trick = trickOf([]);
          out.push({ type: 'short' });
        }
        break;
      }
      case 'answer':
        out.push(...this.answer(beat));
        break;
    }
    return out;
  }

  /** The player's tune is finished: the rival has a go. */
  send(beat: number): BattleEvent[] {
    if (this.phase !== 'lead' || this.tune.length < LEAD_MIN) return [];
    const trick = (this.trick = trickOf(this.tune, this.leads));
    const line = this.line;
    this.leads.push(this.tune);
    this.score += trick.total;
    let slip: number | null = null;
    // It goes wrong on the hardest note.
    if (trick.total >= line) slip = trick.parts.indexOf(Math.max(...trick.parts));
    this.burning = trick.total >= line + BURN && this.them > 1;
    return [{ type: 'sent', trick, line }, ...this.planSong(beat, 1, slip, true)];
  }

  private answer(beat: number): BattleEvent[] {
    const { slip, tune } = this;
    if (slip === null) {
      if (beat < this.singsAt + tune.at(-1)!.at + 0.6) return [];
      const known = this.trick.known;
      return [{ type: 'survived', known }, ...this.nextVerse(beat)];
    }
    if (beat < this.singsAt + tune[slip]!.at) return [];
    const out: BattleEvent[] = [
      { type: 'slip', from: tune[Math.max(0, slip - 1)]!.midi, to: tune[slip]!.midi, burn: this.burning },
    ];
    this.rattle *= 0.5;
    out.push(...this.pluckThem(150));
    if (this.won) return out;
    if (this.burning) this.plan('prove', beat, 3);
    else out.push(...this.nextVerse(beat));
    return out;
  }

  private pluckThem(points: number): BattleEvent[] {
    this.them--;
    this.score += points * this.multiplier;
    if (this.them > 0) return [];
    this.won = true;
    this.phase = 'over';
    this.score += this.you * 200;
    return [{ type: 'over', won: true }];
  }

  private nextVerse(beat: number): BattleEvent[] {
    this.verse++;
    this.round = 0;
    this.copied = [];
    this.fresh(makeTune(this.rng, this.rival, Math.min(this.rival.longest, this.rival.start + this.verse)));
    return this.planSong(beat, 3, null, false);
  }

  private fresh(tune: TuneNote[]): void {
    this.tune = tune;
    this.tries = 0;
    this.showKeys = false;
  }

  /** Hear it again (it costs the streak, not a feather). */
  again(beat: number): BattleEvent[] {
    if (this.phase !== 'copy') return [];
    this.combo = 0;
    this.copied = [];
    return this.planSong(beat, 1, null, false);
  }

  /** A key was pressed at `beat`. Ignored unless it's the player's turn. */
  press(midi: number, beat: number): BattleEvent[] {
    if (this.phase === 'lead') return this.leadNote(midi, beat);
    if (this.phase !== 'copy' && this.phase !== 'prove') return [];
    const i = this.copied.length;
    const want = this.tune[i]!;
    if (!sameNote(midi, want.midi)) return this.wrong(midi, want.midi, beat);

    const rating = this.rate(i, beat);
    const before = this.multiplier;
    this.combo = rating === 'off' ? Math.floor(this.combo / 2) : this.combo + 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const points = POINTS[rating] * this.multiplier;
    this.score += points;
    this.copied.push(rating);
    const out: BattleEvent[] = [{ type: 'note', rating, points, levelUp: this.multiplier > before }];
    if (this.copied.length < this.tune.length) return out;

    if (this.phase === 'prove') {
      out.push({ type: 'proved' }, ...this.pluckThem(250));
      return this.won ? out : [...out, ...this.nextVerse(beat)];
    }
    return [...out, ...this.copiedAll(beat)];
  }

  private copiedAll(beat: number): BattleEvent[] {
    const clean = this.tries === 0 && !this.copied.includes('off');
    const out: BattleEvent[] = [{ type: 'copied', clean }];
    this.longest = Math.max(this.longest, this.tune.length);
    this.score += this.tune.length * 10;
    if (this.tries === 0) this.rattle += clean ? 7 : 4;
    this.round++;
    // Copied in time: a lost feather grows back when a verse ends that way.
    const verseOver = this.round >= this.rival.rounds;
    if (verseOver && clean && this.you < this.most) {
      this.you++;
      out.push({ type: 'regrow' });
    }
    if (verseOver) this.plan('lead', beat, 2.5);
    else {
      // A new tune starts with nothing copied; a longer one keeps what has been.
      if (this.tune.length >= this.rival.longest) this.copied = [];
      const grown = this.tune.length < this.rival.longest ? growTune(this.rng, this.rival, this.tune) : null;
      this.fresh(grown ?? makeTune(this.rng, this.rival, this.rival.longest));
      out.push(...this.planSong(beat, 2, null, false));
    }
    return out;
  }

  private wrong(midi: number, want: number, beat: number): BattleEvent[] {
    this.combo = 0;
    this.wrongNote = midi;
    const out: BattleEvent[] = [{ type: 'wrong', midi, want }];
    if (this.phase === 'prove') {
      // It was a fluke after all; no harm done.
      return [...out, { type: 'fluke' }, ...this.nextVerse(beat)];
    }
    this.you--;
    this.lost++;
    this.tries++;
    if (this.you <= 0) {
      this.phase = 'over';
      return [...out, { type: 'over', won: false }];
    }
    this.showKeys = true;
    return [...out, ...this.planSong(beat, 3, null, false)];
  }

  /** How close to the beat note `i` of the copy was. The player picks when to start. */
  private rate(i: number, beat: number): Rating {
    const now = beat - this.lag / this.spb;
    if (i === 0) {
      const on = Math.round(now);
      const err = (now - on) * this.spb;
      // Not with the drums? Then the first note is the beat, and the rest has to fit it.
      const with_ = Math.abs(err) <= OK;
      this.anchor = with_ ? on : now;
      if (with_) this.learn(err);
      return with_ && Math.abs(err) <= TIGHT ? 'tight' : 'ok';
    }
    const err = (now - (this.anchor + this.tune[i]!.at - this.tune[0]!.at)) * this.spb;
    const size = Math.abs(err);
    if (size > OK) {
      // Carry on from here, so one slow note doesn't spoil the rest.
      this.anchor += err / this.spb;
      return 'off';
    }
    this.learn(err);
    return size <= TIGHT ? 'tight' : 'ok';
  }

  private learn(err: number): void {
    this.lag = Math.max(-0.06, Math.min(0.22, this.lag + err * 0.15));
  }

  private leadNote(midi: number, beat: number): BattleEvent[] {
    const last = this.tune.at(-1);
    if (this.tune.length >= LEAD_MAX) return [];
    let at = 0;
    if (last) {
      const gap = beat - this.lastLead;
      // Two keys at once is a smash, not a tune.
      if (gap < 0.2) return [];
      last.gap = Math.min(2, Math.max(0.5, Math.round(gap * 2) / 2));
      at = last.at + last.gap;
    }
    this.tune = [...this.tune, { midi, at, gap: 1 }];
    this.lastLead = beat;
    this.trick = trickOf(this.tune, this.leads);
    return [{ type: 'leadNote', midi, trick: this.trick }];
  }
}

// ---------------------------------------------------------------- what's kept

export interface RivalBest {
  won: boolean;
  flawless: boolean;
  score: number;
  longest: number;
}
export type BattleRecords = Partial<Record<RivalId, RivalBest>>;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export function isBattleRecords(v: unknown): v is BattleRecords {
  if (!isObject(v)) return false;
  return Object.entries(v).every(
    ([k, b]) =>
      RIVALS.some((r) => r.id === k) &&
      isObject(b) &&
      typeof b.won === 'boolean' &&
      typeof b.flawless === 'boolean' &&
      typeof b.score === 'number' &&
      typeof b.longest === 'number',
  );
}

export function withBattleBest(records: BattleRecords, id: RivalId, run: BattleResult): BattleRecords {
  const old = records[id];
  return {
    ...records,
    [id]: {
      won: run.won || !!old?.won,
      flawless: run.flawless || !!old?.flawless,
      score: Math.max(run.score, old?.score ?? 0),
      longest: Math.max(run.longest, old?.longest ?? 0),
    },
  };
}

/** A rival can be challenged once the one before it has been beaten. */
export function isOpen(id: RivalId, records: BattleRecords, everything = false): boolean {
  const i = LADDER.findIndex((r) => r.id === id);
  return everything || i <= 0 || !!records[LADDER[i - 1]!.id]?.won || !!records[id]?.won;
}

/** Birds to play as: the one you start with, and every rival you've beaten. */
export type BirdId = 'stray' | Exclude<RivalId, 'mirror'>;
export const BIRDS: readonly { id: BirdId; name: string }[] = [
  { id: 'stray', name: 'Stray' },
  ...LADDER.map((r) => ({ id: r.id as BirdId, name: r.name })),
];
export const hasBird = (id: BirdId, records: BattleRecords): boolean => id === 'stray' || !!records[id]?.won;

export type Slot = 'hat' | 'face' | 'neck';
export type OutfitId = 'shades' | 'chain' | 'beanie' | 'patch' | 'phones' | 'spikes' | 'visor' | 'horns' | 'crown';
export type LeadSoundId = 'own' | 'chip' | 'fuzz' | 'whistle' | 'wobble' | 'choir';

/** Bought with feathers pulled out of rivals. They aren't spent: the pile only grows. */
export const OUTFITS: readonly { id: OutfitId; name: string; slot: Slot; feathers: number }[] = [
  { id: 'shades', name: 'Shades', slot: 'face', feathers: 2 },
  { id: 'chain', name: 'Gold chain', slot: 'neck', feathers: 5 },
  { id: 'beanie', name: 'Beanie', slot: 'hat', feathers: 9 },
  { id: 'patch', name: 'Eye patch', slot: 'face', feathers: 13 },
  { id: 'phones', name: 'Headphones', slot: 'hat', feathers: 18 },
  { id: 'spikes', name: 'Spiked collar', slot: 'neck', feathers: 24 },
  { id: 'visor', name: 'Laser visor', slot: 'face', feathers: 31 },
  { id: 'horns', name: 'Horns', slot: 'hat', feathers: 39 },
  { id: 'crown', name: 'Crown', slot: 'hat', feathers: 50 },
];

export const LEAD_SOUNDS: readonly { id: LeadSoundId; name: string; feathers: number }[] = [
  { id: 'own', name: 'My piano', feathers: 0 },
  { id: 'chip', name: 'Game console', feathers: 3 },
  { id: 'fuzz', name: 'Fuzz', feathers: 7 },
  { id: 'whistle', name: 'Whistle', feathers: 11 },
  { id: 'wobble', name: 'Wobble', feathers: 21 },
  { id: 'choir', name: 'Creepy choir', feathers: 35 },
];

export interface BattleStash {
  feathers: number;
  bird: BirdId;
  sound: LeadSoundId;
  hat: OutfitId | null;
  face: OutfitId | null;
  neck: OutfitId | null;
}

export const EMPTY_BATTLE_STASH: BattleStash = {
  feathers: 0,
  bird: 'stray',
  sound: 'own',
  hat: null,
  face: null,
  neck: null,
};

export function isBattleStash(v: unknown): v is BattleStash {
  if (!isObject(v)) return false;
  const wears = (slot: Slot) => v[slot] === null || OUTFITS.some((o) => o.id === v[slot] && o.slot === slot);
  return (
    typeof v.feathers === 'number' &&
    v.feathers >= 0 &&
    BIRDS.some((b) => b.id === v.bird) &&
    LEAD_SOUNDS.some((s) => s.id === v.sound) &&
    wears('hat') &&
    wears('face') &&
    wears('neck')
  );
}

/** Names of the outfits and sounds that opened up on the way from one pile of feathers to a bigger one. */
export function newLoot(before: number, after: number): { kind: 'outfit' | 'sound'; id: string; name: string }[] {
  const fresh = (x: { feathers: number }) => x.feathers > before && x.feathers <= after;
  return [
    ...OUTFITS.filter(fresh).map((o) => ({ kind: 'outfit' as const, id: o.id, name: o.name })),
    ...LEAD_SOUNDS.filter(fresh).map((s) => ({ kind: 'sound' as const, id: s.id, name: s.name })),
  ];
}

/** The best from before this was a battle: the longest tune copied, on any level. */
export function oldLongest(v: unknown): number {
  if (!isObject(v)) return 0;
  return Math.max(0, ...Object.values(v).filter((n): n is number => typeof n === 'number' && Number.isFinite(n)));
}
