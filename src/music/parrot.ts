/**
 * Echo Parrot: the parrot sings a short tune and the player copies it by ear.
 * Every time they get it right the tune grows by one note (the old notes stay
 * the same, so they only have to remember one new note). A wrong note costs a
 * feather and the parrot sings it again, this time lighting up the keys.
 * Out of feathers = game over. The score is the longest tune copied.
 */
import type { Rng } from './ear';

export type ParrotLevelId = 'chick' | 'parrot' | 'eagle';

export interface ParrotLevel {
  id: ParrotLevelId;
  name: string;
  blurb: string;
  /** Notes the parrot can sing, low to high. */
  pool: readonly number[];
  /** Biggest jump between two notes, counted in steps along the pool. */
  maxLeap: number;
  /** Notes in the first tune. */
  startLength: number;
}

export const PARROT_LEVELS: readonly ParrotLevel[] = [
  { id: 'chick', name: 'Chick', blurb: 'C, D and E', pool: [60, 62, 64], maxLeap: 2, startLength: 2 },
  { id: 'parrot', name: 'Parrot', blurb: 'C to G', pool: [60, 62, 64, 65, 67], maxLeap: 2, startLength: 2 },
  { id: 'eagle', name: 'Eagle', blurb: 'C up to high C', pool: [60, 62, 64, 65, 67, 69, 71, 72], maxLeap: 4, startLength: 3 },
];

export const START_FEATHERS = 3;

export function parrotLevel(id: ParrotLevelId): ParrotLevel {
  return PARROT_LEVELS.find((l) => l.id === id) ?? PARROT_LEVELS[0]!;
}

/**
 * The next note of a tune. Tunes mostly move by step, like real songs; bigger
 * jumps are rarer. Never the same note three times running.
 */
export function nextNote(rng: Rng, level: ParrotLevel, tune: readonly number[]): number {
  const pool = level.pool;
  const prev = tune[tune.length - 1];
  if (prev === undefined) return pool[Math.floor(rng() * pool.length)]!;
  const at = Math.max(0, pool.indexOf(prev));
  const twice = tune.length >= 2 && tune[tune.length - 2] === prev;
  const options: { note: number; weight: number }[] = [];
  for (let d = -level.maxLeap; d <= level.maxLeap; d++) {
    const i = at + d;
    if (i < 0 || i >= pool.length) continue;
    if (d === 0 && twice) continue;
    // Steps are most likely, repeats and small skips next, big jumps least.
    const weight = d === 0 ? 1.5 : Math.abs(d) === 1 ? 4 : Math.abs(d) === 2 ? 1.5 : 0.6;
    options.push({ note: pool[i]!, weight });
  }
  const total = options.reduce((s, o) => s + o.weight, 0);
  let r = rng() * total;
  for (const o of options) {
    r -= o.weight;
    if (r < 0) return o.note;
  }
  return options[options.length - 1]!.note;
}

/** Seconds between the parrot's notes: a little quicker as tunes grow. */
export function noteGap(length: number): number {
  return Math.max(0.42, 0.7 - Math.max(0, length - 3) * 0.03);
}

/** Two notes match if they have the same name, in any octave (a real piano may be played higher or lower). */
export const sameNote = (a: number, b: number): boolean => (((a - b) % 12) + 12) % 12 === 0;

export type ParrotPhase =
  /** The parrot is singing. */
  | 'listen'
  /** The player's turn. */
  | 'copy'
  /** Copied it all; the next round comes after a short cheer. */
  | 'right'
  /** Wrong note; lost a feather. */
  | 'wrong'
  /** No feathers left. */
  | 'over';

export interface ParrotGame {
  level: ParrotLevelId;
  tune: number[];
  played: number[];
  feathers: number;
  /** Longest tune copied so far. */
  score: number;
  phase: ParrotPhase;
  /** The parrot lights the keys while it sings (after a mistake). */
  showKeys: boolean;
  /** The note played by mistake, if any. */
  wrongNote: number | null;
}

export function startParrot(levelId: ParrotLevelId, rng: Rng): ParrotGame {
  const level = parrotLevel(levelId);
  const tune: number[] = [];
  while (tune.length < level.startLength) tune.push(nextNote(rng, level, tune));
  return { level: levelId, tune, played: [], feathers: START_FEATHERS, score: 0, phase: 'listen', showKeys: false, wrongNote: null };
}

/** The parrot finished singing: the player's turn. */
export function parrotSang(g: ParrotGame): ParrotGame {
  return g.phase === 'listen' ? { ...g, phase: 'copy', played: [] } : g;
}

/** The player pressed a key. Ignored unless it's their turn. */
export function parrotHear(g: ParrotGame, midi: number): ParrotGame {
  if (g.phase !== 'copy') return g;
  const i = g.played.length;
  const want = g.tune[i]!;
  if (!sameNote(midi, want)) {
    const feathers = g.feathers - 1;
    return { ...g, played: [...g.played, midi], feathers, wrongNote: midi, phase: feathers <= 0 ? 'over' : 'wrong' };
  }
  const played = [...g.played, want];
  if (played.length < g.tune.length) return { ...g, played };
  return { ...g, played, phase: 'right', score: Math.max(g.score, g.tune.length) };
}

/** After a right answer: one more note, and the parrot sings again (keys hidden). */
export function parrotNextRound(g: ParrotGame, rng: Rng): ParrotGame {
  if (g.phase !== 'right') return g;
  const tune = [...g.tune, nextNote(rng, parrotLevel(g.level), g.tune)];
  return { ...g, tune, played: [], phase: 'listen', showKeys: false, wrongNote: null };
}

/** After a mistake: the same tune again, with the keys lit to help. */
export function parrotRetry(g: ParrotGame): ParrotGame {
  if (g.phase !== 'wrong') return g;
  return { ...g, played: [], phase: 'listen', showKeys: true, wrongNote: null };
}

/** Best scores per level, saved for each player. */
export type ParrotBest = Partial<Record<ParrotLevelId, number>>;

export function isParrotBest(v: unknown): v is ParrotBest {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Object.entries(v).every(([k, n]) => PARROT_LEVELS.some((l) => l.id === k) && typeof n === 'number' && n >= 0);
}
