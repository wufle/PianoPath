/**
 * Note Invaders: notes march along a staff towards your base, and you zap
 * each one by playing its key. Any octave counts (so the microphone, the
 * computer keys and small on-screen keyboards all work); the closest invader
 * with that letter is zapped.
 *
 * A level is a few waves, each faster than the last and each ending with a
 * formation: a short beamed tune that has to be played left to right. A wrong
 * key shows the closest invader's name, breaks the streak and jams the cannon
 * for a moment; three of those (strikes) break a shield, and so does an
 * invader that gets through. Lose all three shields and it's over.
 *
 * The invaders march to a beat that speeds up as they get closer, and on each
 * beat the one in front sings its note. Zaps in a row build a multiplier.
 * Now and then a special one turns up: gold (triple points), repair (a shield
 * back) or ice (everything slows down for a bit). The endless level just keeps
 * sending waves.
 *
 * Pure logic: the screen calls `update(dt)` every frame and `press(midi)` for
 * each key, and draws `invaders`.
 */
import { isBlack, pitchClass, whiteIndex } from './notes';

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
  /** Invaders in each wave (before its formation). */
  count: number;
  /** Waves in the level; Infinity for the endless one. */
  waves: number;
  /** Notes in the last wave's formation (earlier waves have fewer). */
  boss: number;
  /** Seconds an invader takes to cross the staff at the start of wave 1. */
  cross: number;
  /** Seconds between invaders at the start of a wave (it gets shorter). */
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
    blurb: 'C, D and E. Middle C sits on its own little line under the staff.',
    clef: 'treble',
    notes: [60, 62, 64],
    count: 5,
    waves: 3,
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
    count: 6,
    waves: 3,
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
    count: 7,
    waves: 3,
    boss: 4,
    cross: 9,
    gap: 2.5,
    keys: { low: 60, high: 72 },
  },
  {
    id: 'bass',
    title: 'Bass land',
    blurb: 'Low notes in the bass clef. Different clef, different lines.',
    clef: 'bass',
    notes: WHITE(48, 60),
    count: 7,
    waves: 3,
    boss: 4,
    cross: 9,
    gap: 2.5,
    keys: { low: 48, high: 60 },
  },
  {
    id: 'grand',
    title: 'Both staves',
    blurb: 'Top staff and bottom staff at once. Keep your eyes moving.',
    clef: 'grand',
    notes: WHITE(48, 72),
    count: 8,
    waves: 3,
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
    count: 8,
    waves: 3,
    boss: 4,
    cross: 9,
    gap: 2.5,
    keys: { low: 60, high: 72 },
  },
  {
    id: 'endless',
    title: 'No end',
    blurb: 'Both staves, wave after wave, faster every time. How long can you last?',
    clef: 'grand',
    notes: WHITE(48, 72),
    count: 6,
    waves: Infinity,
    boss: 3,
    cross: 10,
    gap: 2.6,
    keys: { low: 48, high: 72 },
  },
];

export const isEndless = (level: Pick<InvaderLevel, 'waves'>): boolean => !Number.isFinite(level.waves);

export type InvaderState = 'marching' | 'zapped' | 'landed';
/** Gold: triple points. Repair: a shield back. Ice: everything slows down for a while. */
export type InvaderKind = 'normal' | 'gold' | 'repair' | 'ice';

export interface Invader {
  id: number;
  midi: number;
  /** Written as a flat (B♭) rather than a sharp (A♯). */
  flat: boolean;
  /** 1 = just arrived on the right, 0 = at the base (formation notes start further right). */
  x: number;
  state: InvaderState;
  kind: InvaderKind;
  /** Game time it was zapped or landed. */
  since: number;
  /** Show its name until this game time (after a wrong key). */
  hintUntil: number;
  /** Part of a formation: these march together and must be zapped in order. */
  boss: boolean;
  /** Game time it last sang (for the picture). */
  sangAt: number;
  /** Points it was worth when zapped (for the picture). */
  points: number;
}

export type InvaderEvent =
  | { type: 'spawn'; invader: Invader }
  /** A new wave starts (counting from 1). */
  | { type: 'wave'; wave: number }
  | { type: 'boss'; tune: Invader[] }
  /** A beat of the march; the front invader sings on it (`singer`, with `loudness` 0.25–1). */
  | { type: 'march'; beat: number; singer: Invader | null; loudness: number }
  | { type: 'hit'; invader: Invader; points: number; combo: number; multiplier: number; levelUp: boolean }
  /** A wrong key: a strike, and the cannon jams for a moment. `shieldLost` when it was the third strike. */
  | { type: 'wrong'; midi: number; hint: Invader | null; strikes: number; shieldLost: boolean }
  /** A key while the cannon is still jammed: nothing happens. */
  | { type: 'jammed' }
  | { type: 'land'; invader: Invader }
  /** A wave was cleared; `perfect` if no shield or strike was lost in it. */
  | { type: 'cleared'; wave: number; perfect: boolean; bonus: number }
  | { type: 'end'; won: boolean };

/** Shields at the start. */
export const SHIELDS = 3;
/** Wrong keys that break a shield. */
export const STRIKES = 3;
/** Seconds the cannon jams after a wrong key. */
export const JAM_TIME = 0.6;
/** How long a zapped or landed invader stays on screen (seconds). */
export const AFTERGLOW = 0.9;
/** How long a hint name shows (seconds). */
export const HINT_TIME = 2;
/** Seconds of ice. */
export const ICE_TIME = 4;
/** Speed while iced, as a fraction. */
const ICE_SPEED = 0.35;
/** Zaps in a row for each step of the multiplier, and the top step. */
export const STREAK_STEP = 5;
export const MAX_MULTIPLIER = 4;
/** Points for clearing a wave without losing a shield or a strike (times the wave number). */
export const PERFECT_BONUS = 500;
/** Never more than this many marching at once. */
const MAX_MARCHING = 5;
/** Pause after the last ordinary invader before the formation comes. */
const BOSS_DELAY = 1.2;
/** Breather between waves. */
export const WAVE_BREAK = 2.6;

const LETTERS = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'];

/** The note's letter name as written: C, F♯, B♭. */
export function invaderName(midi: number, flat: boolean): string {
  const pc = pitchClass(midi);
  if (!isBlack(midi)) return LETTERS[pc]!;
  return flat ? `${LETTERS[(pc + 1) % 12]}♭` : `${LETTERS[pc]}♯`;
}

/** How loud the front invader sings: quiet far away, full volume at the base. */
export function singLoudness(x: number): number {
  const near = 1 - Math.max(0, Math.min(1, x));
  return 0.25 + 0.75 * near * near;
}

/** Seconds between march beats: slow while the front one is far away, frantic close to the base. */
export function marchGap(x: number, wave: number): number {
  const far = Math.max(0, Math.min(1, x));
  const slow = Math.max(0.55, 0.95 - 0.06 * (wave - 1));
  return 0.26 + (slow - 0.26) * far;
}

/** The streak's multiplier: x1, then one more for every `STREAK_STEP` zaps in a row. */
export const multiplierFor = (combo: number): number => Math.min(MAX_MULTIPLIER, 1 + Math.floor(combo / STREAK_STEP));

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
  /** The wave being played, from 1. */
  wave = 1;
  /** Ordinary invaders sent in this wave. */
  spawned = 0;
  shields = SHIELDS;
  /** Wrong keys since the last broken shield. */
  strikes = 0;
  /** The cannon can't fire until this game time (after a wrong key). */
  jammedUntil = 0;
  /** Everything is slowed until this game time. */
  icedUntil = 0;
  /** Between waves until this game time. */
  breakUntil = 0;
  score = 0;
  combo = 0;
  bestCombo = 0;
  hits = 0;
  wrong = 0;
  landed = 0;
  /** Waves cleared. */
  cleared = 0;
  over = false;
  won = false;
  bossSent = false;
  /** Mix-ups: "G>F" = played F when it was G. Ones that got through count as "G>". */
  mixups: Record<string, number> = {};
  /** Smallest gap between invaders, as a fraction of the staff (narrow screens need more). */
  minSpacing = 0;
  private nextSpawn = 0.6;
  private bossAt = Infinity;
  private nextMarch = 0.6;
  private beat = 0;
  private nextId = 1;
  private recent: number[] = [];
  private random: () => number;
  /** Shields and wrong keys at the start of the wave, to spot a perfect one. */
  private waveStart = { shields: SHIELDS, wrong: 0 };

  constructor(level: InvaderLevel, seed = Date.now()) {
    this.level = level;
    this.random = rng(seed);
  }

  /** Notes in this wave's formation: one fewer for each wave before the last (at least 2). */
  get bossLength(): number {
    const { boss, waves } = this.level;
    if (isEndless(this.level)) return Math.min(6, boss + Math.floor((this.wave - 1) / 2));
    return Math.max(2, boss - (waves - this.wave));
  }

  /** Every invader in the level, formations included (Infinity when endless). */
  get total(): number {
    const { count, waves, boss } = this.level;
    if (isEndless(this.level)) return Infinity;
    let sum = 0;
    for (let w = 1; w <= waves; w++) sum += count + Math.max(2, boss - (waves - w));
    return sum;
  }

  get multiplier(): number {
    return multiplierFor(this.combo);
  }

  /** 0 at the start of a wave, 1 at its last invader: speeds things up. */
  private get progress(): number {
    return this.level.count <= 1 ? 1 : Math.min(1, this.spawned / (this.level.count - 1));
  }

  get iced(): boolean {
    return this.time < this.icedUntil;
  }

  /** Fraction of the staff an invader crosses per second right now. */
  get speed(): number {
    const waveFactor = 1 + (isEndless(this.level) ? 0.12 : 0.15) * (this.wave - 1);
    return (1 / this.level.cross) * waveFactor * (1 + 0.3 * this.progress) * (this.iced ? ICE_SPEED : 1);
  }

  get jammed(): boolean {
    return this.time < this.jammedUntil;
  }

  /** Between waves. */
  get resting(): boolean {
    return this.time < this.breakUntil;
  }

  private get marching(): Invader[] {
    return this.invaders.filter((i) => i.state === 'marching');
  }

  /** The formation note that has to be zapped next (the front of the tune). */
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
        this.mixup(inv, null);
        events.push({ type: 'land', invader: inv });
      }
    }
    this.invaders = this.invaders.filter((i) => i.state === 'marching' || this.time - i.since < AFTERGLOW);

    if (this.shields <= 0) {
      this.over = true;
      events.push({ type: 'end', won: false });
      return events;
    }
    if (this.resting) return events;

    const marching = this.marching;

    // The march: a beat that speeds up as the front one gets closer. The front one sings on it
    // (in a formation, the note to play next).
    const front = this.frontSinger(marching);
    if (marching.length > 0 && this.time >= this.nextMarch) {
      const lead = front ?? marching.reduce((a, b) => (a.x < b.x ? a : b));
      events.push({ type: 'march', beat: this.beat++ % 4, singer: front, loudness: singLoudness(lead.x) });
      if (front) front.sangAt = this.time;
      this.nextMarch = this.time + marchGap(lead.x, this.wave) / (this.iced ? ICE_SPEED : 1);
    } else if (marching.length === 0) {
      this.nextMarch = Math.max(this.nextMarch, this.time + 0.3);
    }

    if (this.spawned < this.level.count) {
      const newest = marching.reduce((m, i) => Math.max(m, i.x), 0);
      const roomy = newest <= 1 - this.minSpacing;
      if (this.time >= this.nextSpawn && marching.length < MAX_MARCHING && roomy) {
        const inv = this.spawn();
        events.push({ type: 'spawn', invader: inv });
        const gap = this.level.gap * (1 - 0.3 * this.progress) * (1 - 0.06 * Math.min(5, this.wave - 1));
        // If nothing is left to zap, bring the next one sooner.
        this.nextSpawn = this.time + (marching.length === 0 ? Math.min(gap, 1.2) : gap);
      } else if (marching.length === 0 && this.time < this.nextSpawn - 1.2) {
        this.nextSpawn = this.time + 1.2;
      }
    } else if (!this.bossSent) {
      // The formation comes once the ordinary invaders are gone.
      if (marching.length > 0) this.bossAt = Infinity;
      else if (this.bossAt === Infinity) this.bossAt = this.time + BOSS_DELAY;
      else if (this.time >= this.bossAt) events.push({ type: 'boss', tune: this.spawnBoss() });
    } else if (marching.length === 0) {
      events.push(...this.clearWave());
    }
    return events;
  }

  /** The one that sings on the beat: the closest on screen (in a formation, its front note). */
  private frontSinger(marching: Invader[]): Invader | null {
    const bossFront = this.bossFront;
    let best: Invader | null = null;
    for (const i of marching) {
      if (i.x > 1 || (i.boss && i !== bossFront)) continue;
      if (!best || i.x < best.x) best = i;
    }
    return best;
  }

  private clearWave(): InvaderEvent[] {
    const perfect = this.shields === this.waveStart.shields && this.wrong === this.waveStart.wrong;
    const bonus = perfect ? PERFECT_BONUS * this.wave : 0;
    this.score += bonus;
    this.cleared++;
    const events: InvaderEvent[] = [{ type: 'cleared', wave: this.wave, perfect, bonus }];
    if (this.wave >= this.level.waves) {
      this.over = true;
      this.won = true;
      events.push({ type: 'end', won: true });
      return events;
    }
    this.wave++;
    this.spawned = 0;
    this.bossSent = false;
    this.bossAt = Infinity;
    this.strikes = 0;
    this.breakUntil = this.time + WAVE_BREAK;
    this.nextSpawn = this.breakUntil + 0.4;
    this.nextMarch = this.breakUntil + 0.4;
    this.waveStart = { shields: this.shields, wrong: this.wrong };
    events.push({ type: 'wave', wave: this.wave });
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

  private make(midi: number, x: number, boss: boolean, kind: InvaderKind = 'normal'): Invader {
    const inv: Invader = {
      id: this.nextId++,
      midi,
      flat: !!this.level.mixFlats && isBlack(midi) && this.random() < 0.5,
      x,
      state: 'marching',
      kind,
      since: this.time,
      hintUntil: 0,
      boss,
      sangAt: -10,
      points: 0,
    };
    this.invaders.push(inv);
    return inv;
  }

  /** Now and then a special one: gold, a repair kit while a shield is down, ice from wave 2. */
  private pickKind(): InvaderKind {
    if (this.spawned === 0) return 'normal';
    const r = this.random();
    if (r < 0.1) return 'gold';
    if (r < 0.17 && this.shields < SHIELDS) return 'repair';
    if (r < 0.23 && this.wave >= 2 && !this.marching.some((i) => i.kind === 'ice')) return 'ice';
    return 'normal';
  }

  private spawn(): Invader {
    const kind = this.pickKind();
    this.spawned++;
    return this.make(this.pick(), 1, false, kind);
  }

  /** The formation: a short tune marching in a tight row, to be played left to right. */
  private spawnBoss(): Invader[] {
    this.bossSent = true;
    const gap = Math.max(0.09, this.minSpacing * 0.7);
    return Array.from({ length: this.bossLength }, (_, k) => this.make(this.pick(), 1 + k * gap, true));
  }

  private mixup(want: Invader, played: number | null): void {
    const key = `${invaderName(want.midi, want.flat)}>${played === null ? '' : invaderName(played, want.flat)}`;
    this.mixups[key] = (this.mixups[key] ?? 0) + 1;
  }

  /** The player pressed a key. */
  press(midi: number): InvaderEvent | null {
    if (this.over) return null;
    const marching = this.marching.sort((a, b) => a.x - b.x);
    if (marching.length === 0) return null; // nothing to aim at: no penalty
    if (this.jammed) return { type: 'jammed' };
    // Formation notes only count in order: the one in front first.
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
      this.mixup(hint, midi);
      return { type: 'wrong', midi, hint, strikes: this.strikes, shieldLost };
    }
    target.state = 'zapped';
    target.since = this.time;
    this.hits++;
    const before = this.multiplier;
    this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const multiplier = this.multiplier;
    // Zapping early (far from the base) scores more; formation notes are worth double, gold triple.
    const base = 100 + Math.round(Math.min(1, target.x) * 50);
    const kindTimes = target.kind === 'gold' ? 3 : target.boss ? 2 : 1;
    const points = base * kindTimes * multiplier;
    target.points = points;
    this.score += points;
    if (target.kind === 'repair') this.shields = Math.min(SHIELDS, this.shields + 1);
    if (target.kind === 'ice') this.icedUntil = this.time + ICE_TIME;
    return { type: 'hit', invader: target, points, combo: this.combo, multiplier, levelUp: multiplier > before };
  }

  /** Hits out of every key pressed while invaders were on screen. */
  get accuracy(): number {
    const tries = this.hits + this.wrong;
    return tries === 0 ? 0 : this.hits / tries;
  }

  /** 0 if the invaders won; otherwise 1 to 3 stars from shields kept and accuracy. Endless: by waves cleared. */
  get stars(): number {
    if (isEndless(this.level)) return this.cleared >= 10 ? 3 : this.cleared >= 6 ? 2 : this.cleared >= 3 ? 1 : 0;
    return starsFor(this.won, SHIELDS - this.shields, this.accuracy);
  }

  /** The notes most often got wrong, worst first. `played` is null for one that got through. */
  topMixups(n = 3): { want: string; played: string | null; times: number }[] {
    return Object.entries(this.mixups)
      .map(([k, times]) => {
        const [want, played] = k.split('>') as [string, string];
        return { want, played: played || null, times };
      })
      .sort((a, b) => b.times - a.times)
      .slice(0, n);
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
  /** Endless: most waves cleared. */
  waves?: number;
}
export type InvaderRecords = Record<string, InvaderBest>;

export function isInvaderRecords(v: unknown): v is InvaderRecords {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Object.values(v).every((r) => {
    if (!r || typeof r !== 'object') return false;
    const b = r as InvaderBest;
    return typeof b.stars === 'number' && typeof b.score === 'number' && (b.waves === undefined || typeof b.waves === 'number');
  });
}

/** Keep the better stars, score and waves (they can come from different games). */
export function withBest(
  records: InvaderRecords,
  levelId: string,
  stars: number,
  score: number,
  waves?: number,
): InvaderRecords {
  const old = records[levelId];
  const best: InvaderBest = { stars: Math.max(old?.stars ?? 0, stars), score: Math.max(old?.score ?? 0, score) };
  if (waves !== undefined || old?.waves !== undefined) best.waves = Math.max(old?.waves ?? 0, waves ?? 0);
  return { ...records, [levelId]: best };
}

/** Which staff an invader is drawn on in a grand staff: middle C and up on top. */
export function staffFor(clef: InvaderClef, midi: number): 'treble' | 'bass' {
  if (clef === 'grand') return midi >= 60 ? 'treble' : 'bass';
  return clef;
}

const ORDINAL = ['', 'bottom', 'second', 'middle', 'fourth', 'top'];
const SPACE = ['', 'bottom', 'second', 'third', 'top'];

/**
 * Where a note sits on this level's staff, in words: "G sits on the second line up of the treble staff."
 * `name` is how the game writes it (C, F♯, B♭). Uses the lowest note of that name in the level.
 */
export function whereOnStaff(level: Pick<InvaderLevel, 'notes' | 'clef' | 'mixFlats'>, name: string): string | null {
  const midi = level.notes.find((m) => invaderName(m, false) === name || invaderName(m, true) === name);
  if (midi === undefined) return null;
  const flat = name.endsWith('♭');
  // The written letter's white key: B♭ is written on B, F♯ on F.
  const letter = isBlack(midi) ? (flat ? midi + 1 : midi - 1) : midi;
  const staff = staffFor(level.clef, midi);
  const bottomLine = staff === 'treble' ? 64 : 43; // E4, G2
  const step = whiteIndex(letter) - whiteIndex(bottomLine);
  const sign = isBlack(midi) ? `, with a ${flat ? 'flat' : 'sharp'} in front` : '';
  const on = level.clef === 'grand' ? ` of the ${staff} staff` : '';
  let where: string;
  if (step >= 0 && step <= 8) {
    where = step % 2 === 0 ? `on the ${ORDINAL[step / 2 + 1]} line${on}` : `in the ${SPACE[(step + 1) / 2]} space${on}`;
  } else if (step === -1) where = `just under the staff${on}`;
  else if (step === 9) where = `just over the staff${on}`;
  else if (step < 0) where = `${step % 2 === 0 ? 'on a little line' : 'under a little line'} below the staff${on}`;
  else where = `${step % 2 === 0 ? 'on a little line' : 'over a little line'} above the staff${on}`;
  return `${name} sits ${where}${sign}.`;
}
