/**
 * Note Invaders: notes march along a staff towards your base, and you zap
 * each one by playing its key. Any octave counts (so the microphone, the
 * computer keys and small on-screen keyboards all work); the closest invader
 * with that letter is zapped. A wrong key costs your combo and shows the
 * closest invader's name as a hint. It is also a strike and jams the cannon
 * for a moment, so it pays to think before pressing: three strikes break a
 * shield, and so does an invader that reaches the base. Lose all three
 * shields and the invaders win. Each invader sings its note, louder and more
 * often as it gets closer. The wave ends with a boss: a short tune marching
 * in a tight row, to be played in order.
 *
 * Pure logic: the screen calls `update(dt)` every frame and `press(midi)` for
 * each key, and draws `invaders`.
 */
import { isBlack, pitchClass } from './notes';

export type InvaderClef = 'treble' | 'bass' | 'grand';

export interface InvaderLevel {
  id: string;
  title: string;
  blurb: string;
  clef: InvaderClef;
  /** The notes that can come (MIDI). */
  notes: readonly number[];
  /** Write black keys as flats half of the time (otherwise as sharps). */
  mixFlats?: boolean;
  /** Invaders in the wave (before the boss). */
  count: number;
  /** Notes in the boss tune at the end of the wave. */
  boss: number;
  /** Seconds an invader takes to cross the staff at the start (it gets faster). */
  cross: number;
  /** Seconds between invaders at the start (it gets shorter). */
  gap: number;
  /** On-screen keyboard. */
  keys: { low: number; high: number };
}

const WHITE = (low: number, high: number) => {
  const out: number[] = [];
  for (let m = low; m <= high; m++) if (!isBlack(m)) out.push(m);
  return out;
};

export const INVADER_LEVELS: readonly InvaderLevel[] = [
  {
    id: 'cde',
    title: 'Middle C and friends',
    blurb: 'C, D and E. Middle C sits on its own little line.',
    clef: 'treble',
    notes: [60, 62, 64],
    count: 10,
    boss: 3,
    cross: 11,
    gap: 3.2,
    keys: { low: 60, high: 72 },
  },
  {
    id: 'five',
    title: 'Five-finger C',
    blurb: 'C D E F G, the notes under your right hand.',
    clef: 'treble',
    notes: WHITE(60, 67),
    count: 14,
    boss: 3,
    cross: 10,
    gap: 2.8,
    keys: { low: 60, high: 72 },
  },
  {
    id: 'treble',
    title: 'Up the treble',
    blurb: 'Every white note from middle C up to the next C.',
    clef: 'treble',
    notes: WHITE(60, 72),
    count: 16,
    boss: 4,
    cross: 9,
    gap: 2.5,
    keys: { low: 60, high: 72 },
  },
  {
    id: 'bass',
    title: 'Bass land',
    blurb: 'Low notes in the bass clef, for your left hand.',
    clef: 'bass',
    notes: WHITE(48, 60),
    count: 16,
    boss: 4,
    cross: 9,
    gap: 2.5,
    keys: { low: 48, high: 60 },
  },
  {
    id: 'grand',
    title: 'Both staves',
    blurb: 'Notes come on the top staff and the bottom staff.',
    clef: 'grand',
    notes: WHITE(48, 72),
    count: 18,
    boss: 4,
    cross: 8.5,
    gap: 2.3,
    keys: { low: 48, high: 72 },
  },
  {
    id: 'sharps',
    title: 'Sharps and flats',
    blurb: 'Black keys too. A sharp is the key just above, a flat the key just below.',
    clef: 'treble',
    notes: Array.from({ length: 13 }, (_, i) => 60 + i),
    mixFlats: true,
    count: 18,
    boss: 4,
    cross: 9,
    gap: 2.5,
    keys: { low: 60, high: 72 },
  },
];

export type InvaderState = 'marching' | 'zapped' | 'landed';

export interface Invader {
  id: number;
  midi: number;
  /** Written as a flat (B♭) rather than a sharp (A♯). */
  flat: boolean;
  /** 1 = just arrived on the right, 0 = at the base (boss notes start further right). */
  x: number;
  state: InvaderState;
  /** Game time it was zapped or landed. */
  since: number;
  /** Show its name until this game time (after a wrong key). */
  hintUntil: number;
  /** Part of the boss tune: these march together and must be zapped in order. */
  boss: boolean;
  /** Game time it next sings its note. */
  nextSing: number;
  /** Game time it last sang (for the picture). */
  sangAt: number;
}

export type InvaderEvent =
  | { type: 'spawn'; invader: Invader }
  | { type: 'boss'; tune: Invader[] }
  /** An invader sings its note; `loudness` grows from about 0.25 to 1 as it gets closer. */
  | { type: 'sing'; invader: Invader; loudness: number }
  | { type: 'hit'; invader: Invader; points: number; combo: number }
  /** A wrong key: a strike, and the cannon jams for a moment. `shieldLost` when it was the third strike. */
  | { type: 'wrong'; midi: number; hint: Invader | null; strikes: number; shieldLost: boolean }
  /** A key while the cannon is still jammed: nothing happens. */
  | { type: 'jammed' }
  | { type: 'land'; invader: Invader }
  | { type: 'end'; won: boolean };

/** Shields at the start. */
export const SHIELDS = 3;
/** Wrong keys that break a shield. */
export const STRIKES = 3;
/** Seconds the cannon jams after a wrong key. */
export const JAM_TIME = 0.6;
/** How long a zapped or landed invader stays on screen (seconds). */
export const AFTERGLOW = 0.7;
/** How long a hint name shows (seconds). */
export const HINT_TIME = 2;
/** Never more than this many marching at once. */
const MAX_MARCHING = 5;
/** Pause after the last ordinary invader before the boss comes. */
const BOSS_DELAY = 1.2;

const LETTERS = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'];

/** The note's letter name as written: C, F♯, B♭. */
export function invaderName(midi: number, flat: boolean): string {
  const pc = pitchClass(midi);
  if (!isBlack(midi)) return LETTERS[pc]!;
  return flat ? `${LETTERS[(pc + 1) % 12]}♭` : `${LETTERS[pc]}♯`;
}

/** Seconds between songs: slow far away, quick (like a heartbeat) close to the base. */
export function singGap(x: number): number {
  return 0.45 + 1.0 * Math.max(0, Math.min(1, x));
}

/** How loud an invader sings: quiet far away, full volume at the base. */
export function singLoudness(x: number): number {
  const near = 1 - Math.max(0, Math.min(1, x));
  return 0.25 + 0.75 * near * near;
}

/** Small seeded random numbers, so a test can replay a wave exactly. */
function rng(seed: number): () => number {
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

export class InvaderGame {
  readonly level: InvaderLevel;
  /** Every invader still on screen (marching, or fading after a zap or landing). */
  invaders: Invader[] = [];
  time = 0;
  spawned = 0;
  shields = SHIELDS;
  /** Wrong keys since the last broken shield. */
  strikes = 0;
  /** The cannon can't fire until this game time (after a wrong key). */
  jammedUntil = 0;
  score = 0;
  combo = 0;
  bestCombo = 0;
  hits = 0;
  wrong = 0;
  landed = 0;
  over = false;
  won = false;
  bossSent = false;
  /** Smallest gap between invaders, as a fraction of the staff (narrow screens need more). */
  minSpacing = 0;
  private nextSpawn = 0.6;
  private bossAt = Infinity;
  private nextId = 1;
  private recent: number[] = [];
  private random: () => number;

  constructor(level: InvaderLevel, seed = Date.now()) {
    this.level = level;
    this.random = rng(seed);
  }

  /** Every invader in the wave, boss tune included. */
  get total(): number {
    return this.level.count + this.level.boss;
  }

  /** 0 at the start of the wave, 1 at the last invader: speeds things up. */
  private get progress(): number {
    return this.level.count <= 1 ? 1 : Math.min(1, this.spawned / (this.level.count - 1));
  }

  /** Fraction of the staff an invader crosses per second right now. */
  get speed(): number {
    return (1 / this.level.cross) * (1 + 0.45 * this.progress);
  }

  get jammed(): boolean {
    return this.time < this.jammedUntil;
  }

  private get marching(): Invader[] {
    return this.invaders.filter((i) => i.state === 'marching');
  }

  /** The boss note that has to be zapped next (the front of the tune). */
  private get bossFront(): Invader | undefined {
    return this.marching.filter((i) => i.boss).sort((a, b) => a.x - b.x)[0];
  }

  /** Move everything on by `dt` seconds. */
  update(dt: number): InvaderEvent[] {
    if (this.over) return [];
    const events: InvaderEvent[] = [];
    // Big jumps (a hidden tab) shouldn't land everything at once.
    dt = Math.min(dt, 0.1);
    this.time += dt;

    for (const inv of this.invaders) {
      if (inv.state !== 'marching') continue;
      inv.x -= this.speed * dt;
      if (inv.x <= 0) {
        inv.x = 0;
        inv.state = 'landed';
        inv.since = this.time;
        this.landed++;
        this.shields--;
        this.combo = 0;
        events.push({ type: 'land', invader: inv });
      }
    }
    this.invaders = this.invaders.filter((i) => i.state === 'marching' || this.time - i.since < AFTERGLOW);

    if (this.shields <= 0) {
      this.over = true;
      events.push({ type: 'end', won: false });
      return events;
    }

    // Singing: each invader on screen sings its note, louder and more often as it gets closer.
    // In the boss tune only the front note sings, so the tune isn't a jumble.
    const front = this.bossFront;
    for (const inv of this.marching) {
      if (inv.x > 1 || this.time < inv.nextSing || (inv.boss && inv !== front)) continue;
      events.push({ type: 'sing', invader: inv, loudness: singLoudness(inv.x) });
      inv.nextSing = this.time + singGap(inv.x);
      inv.sangAt = this.time;
    }

    const marching = this.marching;
    if (this.spawned < this.level.count) {
      const newest = marching.reduce((m, i) => Math.max(m, i.x), 0);
      const roomy = newest <= 1 - this.minSpacing;
      if (this.time >= this.nextSpawn && marching.length < MAX_MARCHING && roomy) {
        const inv = this.spawn();
        events.push({ type: 'spawn', invader: inv });
        const gap = this.level.gap * (1 - 0.35 * this.progress);
        // If nothing is left to zap, bring the next one sooner.
        this.nextSpawn = this.time + (marching.length === 0 ? Math.min(gap, 1.2) : gap);
      } else if (marching.length === 0 && this.time < this.nextSpawn - 1.2) {
        this.nextSpawn = this.time + 1.2;
      }
    } else if (!this.bossSent && this.level.boss > 0) {
      // The boss comes once the ordinary invaders are gone.
      if (marching.length > 0) this.bossAt = Infinity;
      else if (this.bossAt === Infinity) this.bossAt = this.time + BOSS_DELAY;
      else if (this.time >= this.bossAt) events.push({ type: 'boss', tune: this.spawnBoss() });
    }

    const allSent = this.spawned >= this.level.count && (this.bossSent || this.level.boss === 0);
    if (allSent && this.marching.length === 0) {
      this.over = true;
      this.won = true;
      events.push({ type: 'end', won: true });
    }
    return events;
  }

  private pick(): number {
    const notes = this.level.notes;
    let midi = notes[Math.floor(this.random() * notes.length)]!;
    // Never the same note three times running, and not the one right behind.
    for (let tries = 0; tries < 8; tries++) {
      const twice = this.recent.length >= 2 && this.recent.every((m) => m === midi);
      const last = this.recent[this.recent.length - 1];
      if (!twice && !(notes.length > 2 && midi === last)) break;
      midi = notes[Math.floor(this.random() * notes.length)]!;
    }
    this.recent = [...this.recent, midi].slice(-2);
    return midi;
  }

  private make(midi: number, x: number, boss: boolean): Invader {
    const inv: Invader = {
      id: this.nextId++,
      midi,
      flat: !!this.level.mixFlats && isBlack(midi) && this.random() < 0.5,
      x,
      state: 'marching',
      since: this.time,
      hintUntil: 0,
      boss,
      nextSing: this.time,
      sangAt: -10,
    };
    this.invaders.push(inv);
    return inv;
  }

  private spawn(): Invader {
    this.spawned++;
    return this.make(this.pick(), 1, false);
  }

  /** The boss: a short tune marching in a tight row, to be played left to right. */
  private spawnBoss(): Invader[] {
    this.bossSent = true;
    const gap = Math.max(0.09, this.minSpacing * 0.7);
    return Array.from({ length: this.level.boss }, (_, k) => this.make(this.pick(), 1 + k * gap, true));
  }

  /** The player pressed a key. */
  press(midi: number): InvaderEvent | null {
    if (this.over) return null;
    const marching = this.marching.sort((a, b) => a.x - b.x);
    if (marching.length === 0) return null; // nothing to aim at: no penalty
    if (this.jammed) return { type: 'jammed' };
    // Boss notes only count in order: the one in front first.
    const front = this.bossFront;
    const target = marching.find((i) => pitchClass(i.midi) === pitchClass(midi) && (!i.boss || i === front));
    if (!target) {
      this.wrong++;
      this.combo = 0;
      this.strikes++;
      this.jammedUntil = this.time + JAM_TIME;
      const shieldLost = this.strikes >= STRIKES;
      if (shieldLost) {
        this.strikes = 0;
        this.shields--;
      }
      const hint = marching.find((i) => !i.boss || i === front) ?? marching[0]!;
      hint.hintUntil = this.time + HINT_TIME;
      return { type: 'wrong', midi, hint, strikes: this.strikes, shieldLost };
    }
    target.state = 'zapped';
    target.since = this.time;
    this.hits++;
    this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    // Zapping early (far from the base) and long combos score more; boss notes are worth double.
    const points =
      (100 + Math.round(Math.min(1, target.x) * 50) + 10 * Math.min(this.combo - 1, 10)) * (target.boss ? 2 : 1);
    this.score += points;
    return { type: 'hit', invader: target, points, combo: this.combo };
  }

  /** Hits out of every key pressed while invaders were on screen. */
  get accuracy(): number {
    const tries = this.hits + this.wrong;
    return tries === 0 ? 0 : this.hits / tries;
  }

  /** 0 if the invaders won; otherwise 1 to 3 stars from shields kept and accuracy. */
  get stars(): number {
    return starsFor(this.won, SHIELDS - this.shields, this.accuracy);
  }
}

export function starsFor(won: boolean, shieldsLost: number, accuracy: number): number {
  if (!won) return 0;
  if (shieldsLost === 0 && accuracy >= 0.85) return 3;
  if (shieldsLost <= 1 && accuracy >= 0.6) return 2;
  return 1;
}

export interface InvaderBest {
  stars: number;
  score: number;
}
export type InvaderRecords = Record<string, InvaderBest>;

export function isInvaderRecords(v: unknown): v is InvaderRecords {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Object.values(v).every(
    (r) =>
      !!r &&
      typeof r === 'object' &&
      typeof (r as InvaderBest).stars === 'number' &&
      typeof (r as InvaderBest).score === 'number',
  );
}

/** Keep the better stars and the better score (they can come from different games). */
export function withBest(records: InvaderRecords, levelId: string, stars: number, score: number): InvaderRecords {
  const old = records[levelId];
  return {
    ...records,
    [levelId]: { stars: Math.max(old?.stars ?? 0, stars), score: Math.max(old?.score ?? 0, score) },
  };
}

/** Which staff an invader is drawn on in a grand staff: middle C and up on top. */
export function staffFor(clef: InvaderClef, midi: number): 'treble' | 'bass' {
  if (clef === 'grand') return midi >= 60 ? 'treble' : 'bass';
  return clef;
}
