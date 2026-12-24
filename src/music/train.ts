/**
 * Runaway Train: something big is chasing your train, and only a steady beat
 * keeps you ahead of it. Rings hang over the track, one for every beat to
 * play, and each key press fires the chimney: press as it passes under a ring
 * and the ring lights up. Any key works.
 *
 * Every hit opens the gap to the monster; every miss lets it closer, until it
 * catches you. A run of hits switches on another speaker on the wagon and
 * blasts the monster back.
 *
 * The help fades as you improve, which is what builds an inner pulse:
 *  - "open" track has every ring, the click and the band;
 *  - "mist" only shows (and clicks) the first beat of each bar;
 *  - a "tunnel" has nothing at all: keep going, and see whether you come out
 *    with the beat, in time for the drop.
 *
 * In a tunnel each press is compared with the player's own pulse (so one early
 * press isn't counted again and again), and how far that pulse wandered from
 * the real beat is told on the way out.
 *
 * Pure logic, in seconds from the first ring (`t`, negative in the count-in).
 * The screen calls `update(t)` every frame and `press(t)` for each key.
 */

export type TrackKind = 'open' | 'mist' | 'tunnel';

export interface TrackDef {
  kind: TrackKind;
  beats: number;
  /** Beats from one ring to the next: 1, 2 (half notes), 3 (dotted halves) or 0.5 (eighths). */
  every?: number;
}

export type TrainScene = 'graveyard' | 'forest' | 'snow' | 'bay' | 'castle' | 'ghost' | 'canyon' | 'city';

export type Monster = 'zombies' | 'wolf' | 'yeti' | 'kraken' | 'bat' | 'ghost' | 'worm' | 'robot';

export interface TrainLevel {
  id: string;
  title: string;
  blurb: string;
  /** What's new here, on the card before setting off. */
  tip: string;
  scene: TrainScene;
  /** What is chasing the train, and what to call it. */
  monster: Monster;
  chaser: string;
  /** The card at the end: caught by it (a title and a line), or got away. */
  caught: { title: string; line: string };
  escaped: string;
  /** Station names, at the start and at the end. */
  from: string;
  to: string;
  bpm: number;
  beatsPerBar: 3 | 4;
  /** How forgiving the timing is (1 = normal, more = easier). */
  ease: number;
  track: readonly TrackDef[];
}

export const TRAIN_LEVELS: readonly TrainLevel[] = [
  {
    id: 'meadow',
    title: 'Graveyard Shift',
    blurb: 'Hit every beat or get bitten',
    tip: 'Zombies. Slow, but they never stop. Press any key each time the chimney reaches a ring, right on the click.',
    scene: 'graveyard',
    monster: 'zombies',
    chaser: 'the zombies',
    caught: { title: 'Zombie snack', line: 'The zombies give you four stars. Crunchy.' },
    escaped: 'The zombies are writing you a bad review. Slowly.',
    from: 'Dead End',
    to: 'Coffin Corner',
    bpm: 76,
    beatsPerBar: 4,
    ease: 1.35,
    track: [{ kind: 'open', beats: 40 }],
  },
  {
    id: 'hills',
    title: 'Wolf Tunnel',
    blurb: 'Lights out. Hold the beat.',
    tip: "In the tunnels, the lights go out and the click stops. The werewolf doesn't. Keep hitting the beat in the dark.",
    scene: 'forest',
    monster: 'wolf',
    chaser: 'the werewolf',
    caught: { title: 'Dog food', line: 'The werewolf says thanks for the chew toy.' },
    escaped: 'The werewolf is sulking. Do not throw it a stick.',
    from: 'Coffin Corner',
    to: 'Howl Hill',
    bpm: 84,
    beatsPerBar: 4,
    ease: 1.25,
    track: [
      { kind: 'open', beats: 16 },
      { kind: 'tunnel', beats: 4 },
      { kind: 'open', beats: 12 },
      { kind: 'tunnel', beats: 4 },
      { kind: 'open', beats: 8 },
      { kind: 'tunnel', beats: 8 },
      { kind: 'open', beats: 8 },
    ],
  },
  {
    id: 'snow',
    title: 'Yeti Pass',
    blurb: 'Slow, heavy, no rushing',
    tip: 'This train is slow, and so is the yeti. Wait for each ring. Slow is harder than it looks.',
    scene: 'snow',
    monster: 'yeti',
    chaser: 'the yeti',
    caught: { title: 'Frozen dinner', line: 'The yeti is saving the last carriage for later.' },
    escaped: 'The yeti had to sit down. Turns out it is mostly hair.',
    from: 'Howl Hill',
    to: 'Frostbite',
    bpm: 60,
    beatsPerBar: 4,
    ease: 1.25,
    track: [
      { kind: 'open', beats: 12 },
      { kind: 'tunnel', beats: 4 },
      { kind: 'open', beats: 12 },
      { kind: 'tunnel', beats: 4 },
      { kind: 'open', beats: 8 },
    ],
  },
  {
    id: 'harbour',
    title: 'Kraken Bay',
    blurb: 'Long notes: one hit, two beats',
    tip: 'Some rings are far apart. Hit once, then hold on for two whole beats. The kraken loves it when you rush.',
    scene: 'bay',
    monster: 'kraken',
    chaser: 'the kraken',
    caught: { title: 'Catch of the day', line: 'Eight arms and not one bit of manners.' },
    escaped: 'The kraken let go. No high eights for you.',
    from: 'Frostbite',
    to: 'Wreck Bay',
    bpm: 88,
    beatsPerBar: 4,
    ease: 1.15,
    track: [
      { kind: 'open', beats: 8 },
      { kind: 'open', beats: 16, every: 2 },
      { kind: 'open', beats: 8 },
      { kind: 'tunnel', beats: 8, every: 2 },
      { kind: 'open', beats: 8, every: 2 },
      { kind: 'open', beats: 8 },
    ],
  },
  {
    id: 'waltz',
    title: 'Vampire Waltz',
    blurb: 'Count in threes, just like he does',
    tip: 'Vampires count in threes. One, two, three. One, two, three. So should you.',
    scene: 'castle',
    monster: 'bat',
    chaser: 'the vampire',
    caught: { title: 'A pain in the neck', line: 'The vampire wants to know if you come in other flavours.' },
    escaped: 'The vampire went home. The sun is up and he burns easily.',
    from: 'Wreck Bay',
    to: 'Castle Fang',
    bpm: 104,
    beatsPerBar: 3,
    ease: 1.1,
    track: [
      { kind: 'open', beats: 12 },
      { kind: 'open', beats: 12, every: 3 },
      { kind: 'open', beats: 12 },
      { kind: 'tunnel', beats: 6 },
      { kind: 'open', beats: 6 },
      { kind: 'tunnel', beats: 12 },
      { kind: 'open', beats: 12 },
    ],
  },
  {
    id: 'mist',
    title: 'Ghost Line',
    blurb: 'You only get beat 1',
    tip: 'You only get the first beat of each bar. The rest is up to you, and the ghost train is not going to help.',
    scene: 'ghost',
    monster: 'ghost',
    chaser: 'the ghost train',
    caught: { title: 'You got ghosted', line: 'The ghost train went straight through you. Rude.' },
    escaped: 'You ghosted a ghost. Respect.',
    from: 'Castle Fang',
    to: 'Nowhere',
    bpm: 92,
    beatsPerBar: 4,
    ease: 1.1,
    track: [
      { kind: 'open', beats: 8 },
      { kind: 'mist', beats: 16 },
      { kind: 'open', beats: 8 },
      { kind: 'mist', beats: 16 },
      { kind: 'tunnel', beats: 8 },
      { kind: 'open', beats: 8 },
    ],
  },
  {
    id: 'canyon',
    title: 'Sandworm Canyon',
    blurb: 'Two fast hits in every beat',
    tip: 'Small rings mean two fast hits in every beat. Sandworms can feel you miss.',
    scene: 'canyon',
    monster: 'worm',
    chaser: 'the sandworm',
    caught: { title: 'Down the hatch', line: 'It is dark in here, and it smells of old trains.' },
    escaped: 'The sandworm bit its own tail. Nobody laugh.',
    from: 'Nowhere',
    to: 'Bone Canyon',
    bpm: 80,
    beatsPerBar: 4,
    ease: 1.1,
    track: [
      { kind: 'open', beats: 8 },
      { kind: 'open', beats: 8, every: 0.5 },
      { kind: 'open', beats: 8 },
      { kind: 'open', beats: 8, every: 0.5 },
      { kind: 'tunnel', beats: 8 },
      { kind: 'open', beats: 8, every: 0.5 },
      { kind: 'open', beats: 8 },
    ],
  },
  {
    id: 'night',
    title: 'Last Train Out',
    blurb: 'Top speed, long blackouts',
    tip: 'Top speed. Long tunnels. No click. Just you, the beat, and a very angry robot.',
    scene: 'city',
    monster: 'robot',
    chaser: 'the robot',
    caught: { title: 'Error 404: train not found', line: 'The robot has filed you under scrap.' },
    escaped: 'The robot is restarting. It will say it was an update.',
    from: 'Bone Canyon',
    to: 'Neon City',
    bpm: 108,
    beatsPerBar: 4,
    ease: 1,
    track: [
      { kind: 'open', beats: 16 },
      { kind: 'tunnel', beats: 8 },
      { kind: 'open', beats: 8 },
      { kind: 'mist', beats: 16 },
      { kind: 'open', beats: 8 },
      { kind: 'tunnel', beats: 16 },
      { kind: 'open', beats: 16 },
    ],
  },
];

/** perfect and good light the ring; early and late miss it. */
export type Rating = 'perfect' | 'good' | 'early' | 'late';

export interface Target {
  beat: number;
  /** Beats until the next one. */
  every: number;
  kind: TrackKind;
  /** A ring can be seen (and its click heard). */
  ring: boolean;
  state: 'waiting' | 'hit' | 'missed';
  rating?: Rating;
  /** Seconds from the real beat (minus = early), once hit. */
  off?: number;
}

/** A stretch of track, in beats from the first ring. */
export interface Stretch {
  kind: TrackKind;
  every: number;
  from: number;
  to: number;
}

export function stretches(level: TrainLevel): Stretch[] {
  let at = 0;
  return level.track.map((d) => {
    const s = { kind: d.kind, every: d.every ?? 1, from: at, to: at + d.beats };
    at = s.to;
    return s;
  });
}

export function targetsOf(level: TrainLevel): Target[] {
  return stretches(level).flatMap((s) =>
    Array.from({ length: Math.round((s.to - s.from) / s.every) }, (_, i) => {
      const beat = s.from + i * s.every;
      return {
        beat,
        every: s.every,
        kind: s.kind,
        ring: s.kind === 'open' || (s.kind === 'mist' && beat % level.beatsPerBar === 0),
        state: 'waiting' as const,
      };
    }),
  );
}

/** Seconds from the beat that still light the ring (before the level's `ease`). */
const PERFECT = 0.055;
const GOOD = 0.11;
/** Furthest a press can be from its beat and still belong to it. */
const REACH = 0.3;
/** Presses this close together are one hit: a chord, or both hands. */
const TOGETHER = 0.07;

const POINTS: Record<Rating, number> = { perfect: 1, good: 0.85, early: 0.4, late: 0.4 };
/** What each press does to the gap between the train and the monster (0 = caught, 1 = far ahead). */
const GAP: Record<Rating, number> = { perfect: 0.05, good: 0.035, early: -0.02, late: -0.02 };
const MISS_GAP = 0.13;
const EXTRA_GAP = 0.06;
const START_GAP = 0.65;
/** How far a blast from the speakers throws the monster back. */
const BLAST_GAP = 0.2;

/** Hits in a row that switch on another speaker and fire a blast, and how many speakers there are. */
export const BLAST_EVERY = 6;
export const MAX_SPEAKERS = 6;

/** Coming out of a tunnel this close to the beat (in beats) is "right on time". */
const ON_TIME = 0.15;

export type TunnelResult = 'onTime' | 'early' | 'late' | 'lost';

export type TrainEvent =
  | { type: 'miss'; target: Target }
  | { type: 'tunnelIn' }
  | { type: 'tunnelOut'; result: TunnelResult; drift: number }
  | { type: 'mistIn' }
  | { type: 'sign'; every: number }
  | { type: 'caught' }
  | { type: 'arrive' };

export type PressResult =
  | { type: 'hit'; rating: Rating; off: number; target: Target; blast: boolean }
  /** A press that belongs to no beat (too many hits). */
  | { type: 'extra' }
  /** Before the first ring, after the last, or the second note of a chord. */
  | { type: 'free' };

export interface TunnelLog {
  from: number;
  to: number;
  result: TunnelResult;
  /** Beats the player's pulse had wandered (minus = ahead of the beat). */
  drift: number;
}

export class TrainGame {
  readonly spb: number;
  readonly targets: Target[];
  readonly stretches: Stretch[];
  readonly length: number;
  /** How far ahead of the monster the train is, 0–1. */
  gap = START_GAP;
  run = 0;
  bestRun = 0;
  extras = 0;
  speakers = 0;
  over = false;
  won = false;
  tunnels: TunnelLog[] = [];
  /**
   * How late presses arrive because of the keyboard, microphone or speakers.
   * Learnt slowly from the presses themselves, so a steady player on a slow
   * connection isn't told off for it.
   */
  lag: number;
  /** Seconds the player's own pulse is away from the beat inside a tunnel. */
  private drift = 0;
  private lastPress = -Infinity;
  private at = 0;
  private hitsInTunnel = 0;
  private heardPresses = 0;

  constructor(
    readonly level: TrainLevel,
    lag = 0,
  ) {
    this.spb = 60 / level.bpm;
    this.targets = targetsOf(level);
    this.stretches = stretches(level);
    this.length = this.stretches[this.stretches.length - 1]!.to;
    this.lag = lag;
  }

  /** The stretch of track under the chimney (half a beat before its first ring counts as in it). */
  stretchAt(beat: number): Stretch {
    return this.stretches.find((s) => beat < s.to - Math.min(0.5, s.every / 2)) ?? this.stretches.at(-1)!;
  }

  get inTunnel(): boolean {
    return this.stretches[this.at]!.kind === 'tunnel';
  }

  /** How far from its beat a press can be and still count for it. */
  private reach(target: Target): number {
    return Math.min(REACH, target.every * this.spb * 0.48);
  }

  update(t: number): TrainEvent[] {
    const events: TrainEvent[] = [];
    if (this.over) return events;
    const beat = t / this.spb;

    // Beats that went by without a hit.
    for (const target of this.targets) {
      if (target.state !== 'waiting') continue;
      const shift = target.kind === 'tunnel' ? this.drift : 0;
      if (t - this.lag - shift <= target.beat * this.spb + this.reach(target)) break;
      target.state = 'missed';
      this.run = 0;
      // Finding the beat again after a tunnel takes a moment, so that one is free.
      if (!this.isFirstOut(target)) this.addGap(-MISS_GAP * Math.min(1, target.every));
      events.push({ type: 'miss', target });
    }

    // On to the next stretch of track.
    while (this.at < this.stretches.length - 1) {
      const next = this.stretches[this.at + 1]!;
      if (beat < next.from - Math.min(0.5, next.every / 2)) break;
      const now = this.stretches[this.at]!;
      this.at++;
      if (now.kind === 'tunnel') events.push(this.leaveTunnel(now));
      if (next.kind === 'tunnel') {
        this.drift = 0;
        this.hitsInTunnel = 0;
        events.push({ type: 'tunnelIn' });
      } else if (next.kind === 'mist') events.push({ type: 'mistIn' });
      if (next.every !== now.every) events.push({ type: 'sign', every: next.every });
    }

    if (this.gap <= 0) {
      this.over = true;
      events.push({ type: 'caught' });
    } else if (beat >= this.length) {
      this.over = true;
      this.won = true;
      events.push({ type: 'arrive' });
    }
    return events;
  }

  press(t: number): PressResult {
    if (this.over || t - this.lastPress < TOGETHER) return { type: 'free' };
    this.lastPress = t;
    const at = t - this.lag;

    let target: Target | null = null;
    let off = Infinity;
    for (const c of this.targets) {
      if (c.state !== 'waiting') continue;
      const d = at - c.beat * this.spb - (c.kind === 'tunnel' ? this.drift : 0);
      if (Math.abs(d) <= this.reach(c) && Math.abs(d) < Math.abs(off)) {
        target = c;
        off = d;
      }
      if (d < -REACH) break;
    }
    if (!target) {
      if (at < -this.spb / 2 || at > (this.length - 0.5) * this.spb) return { type: 'free' };
      this.extras++;
      this.run = 0;
      this.addGap(-EXTRA_GAP);
      return { type: 'extra' };
    }

    const { ease } = this.level;
    // Quick hits come close together, so they need tighter timing to mean anything.
    const room = Math.min(ease, (target.every * this.spb) / 0.4);
    const size = Math.abs(off);
    const rating: Rating =
      size <= PERFECT * room ? 'perfect' : size <= GOOD * room ? 'good' : off < 0 ? 'early' : 'late';
    target.state = 'hit';
    target.rating = rating;
    target.off = off + (target.kind === 'tunnel' ? this.drift : 0);

    if (target.kind === 'tunnel') {
      this.hitsInTunnel++;
      const max = this.spb * 0.9;
      this.drift = Math.max(-max, Math.min(max, this.drift + off * 0.7));
    } else if (target.ring) {
      // The first few presses teach the lag quickly, later ones only nudge it.
      const pace = this.heardPresses++ < 6 ? 0.25 : 0.06;
      this.lag = Math.max(-0.05, Math.min(0.16, this.lag + off * pace));
    }

    this.addGap(GAP[rating] * Math.min(1, target.every));
    let blast = false;
    if (rating === 'perfect' || rating === 'good') {
      this.run++;
      this.bestRun = Math.max(this.bestRun, this.run);
      if (this.run % BLAST_EVERY === 0) {
        this.speakers = Math.min(MAX_SPEAKERS, this.speakers + 1);
        this.addGap(BLAST_GAP);
        blast = true;
      }
    } else this.run = 0;
    return { type: 'hit', rating, off, target, blast };
  }

  /** How steady the ride was, 0–100. */
  get steadiness(): number {
    let points = 0;
    let total = 0;
    for (const target of this.targets) {
      if (target.state === 'waiting' || (target.state === 'missed' && this.isFirstOut(target))) continue;
      total++;
      if (target.rating) points += POINTS[target.rating];
    }
    // Each tunnel counts for its way out too: two more beats.
    for (const tunnel of this.tunnels) {
      total += 2;
      points += tunnel.result === 'onTime' ? 2 : tunnel.result === 'lost' ? 0 : 0.8;
    }
    if (total === 0) return 0;
    return Math.round(100 * Math.max(0, (points - this.extras * 0.5) / total));
  }

  get stars(): number {
    return this.won ? starsFor(this.steadiness) : 0;
  }

  private addGap(by: number): void {
    const change = by < 0 ? by / this.level.ease : by;
    this.gap = Math.max(0, Math.min(1, this.gap + change));
  }

  /** The first ring after a tunnel, where the player finds the beat again. */
  private isFirstOut(target: Target): boolean {
    return target.kind !== 'tunnel' && this.stretches.some((s) => s.kind === 'tunnel' && s.to === target.beat);
  }

  private leaveTunnel(s: Stretch): TrainEvent {
    const drift = this.drift / this.spb;
    const beats = (s.to - s.from) / s.every;
    const result: TunnelResult =
      this.hitsInTunnel < beats * 0.6
        ? 'lost'
        : Math.abs(drift) <= ON_TIME * Math.sqrt(this.level.ease)
          ? 'onTime'
          : drift < 0
            ? 'early'
            : 'late';
    this.tunnels.push({ from: s.from, to: s.to, result, drift });
    this.drift = 0;
    return { type: 'tunnelOut', result, drift };
  }
}

/** Arriving is always worth a star; a steadier ride earns more. */
export function starsFor(steadiness: number): number {
  return steadiness >= 85 ? 3 : steadiness >= 68 ? 2 : 1;
}

/* ---------------- What the ride was like ---------------- */

export type Habit =
  'steady' | 'rushes' | 'drags' | 'rushesInTunnels' | 'dragsInTunnels' | 'misses' | 'extras' | 'uneven';

/** The most useful thing to tell the player about their ride. */
export function habitOf(game: TrainGame): Habit {
  const met = game.targets.filter((t) => t.state !== 'waiting');
  const missed = met.filter((t) => t.state === 'missed').length;
  if (met.length > 0 && missed / met.length > 0.25) return 'misses';
  if (met.length > 0 && game.extras / met.length > 0.2) return 'extras';
  const dark = game.tunnels.filter((t) => t.result === 'early' || t.result === 'late');
  if (dark.length > 0) {
    const early = dark.filter((t) => t.result === 'early').length;
    return early * 2 >= dark.length ? 'rushesInTunnels' : 'dragsInTunnels';
  }
  const offs = met.filter((t) => t.kind !== 'tunnel' && t.rating);
  const early = offs.filter((t) => t.rating === 'early').length;
  const late = offs.filter((t) => t.rating === 'late').length;
  if (early + late <= offs.length * 0.12 && game.steadiness >= 85) return 'steady';
  if (early > late * 2) return 'rushes';
  if (late > early * 2) return 'drags';
  return game.steadiness >= 85 ? 'steady' : 'uneven';
}

export const HABIT_TIPS: Record<Habit, string> = {
  steady: 'Rock solid. Drummers wish they had your timing.',
  rushes: 'You keep jumping the gun. Let each ring reach the chimney.',
  drags: 'You are chasing the beat. Get ready before each ring, not after it.',
  rushesInTunnels: 'You sped up in the dark. Panic does that. Count out loud next time.',
  dragsInTunnels: 'You slowed down in the dark. Keep your foot tapping right through.',
  misses: 'Some rings got away. Tap your foot with the click and keep hitting.',
  extras: 'Too many hits. One press per ring. This is not a button masher.',
  uneven: 'Some early, some late. Lock on to the click and let it do the work.',
};

/* ---------------- Moving the train ---------------- */

/** Beats it takes to pull out of the station, and to stop at the next one. */
export const STOP_BEATS = 4;

/** Beats counted in before the first ring: a bar, or two short ones in three-time. */
export function countIn(level: TrainLevel): number {
  return level.beatsPerBar === 3 ? 6 : 4;
}

/**
 * Where the chimney is along the track (in beats) at a moment of the song. It
 * is exactly on the beat between the first and the last ring, pulls out of the
 * station during the count-in, and rolls to a stop after the end.
 */
export function trackPosition(beat: number, length: number, lead: number): number {
  if (beat < 0) {
    const b = Math.max(0, beat + lead);
    return -lead / 2 + (b * b) / (2 * lead);
  }
  if (beat > length) {
    const d = Math.min(STOP_BEATS, beat - length);
    return length + d - (d * d) / (2 * STOP_BEATS);
  }
  return beat;
}

/* ---------------- Best rides ---------------- */

export interface TrainBest {
  stars: number;
  /** Best steadiness, 0–100. */
  steady: number;
}
export type TrainRecords = Record<string, TrainBest>;

export function isTrainRecords(v: unknown): v is TrainRecords {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Object.values(v).every(
    (r) =>
      !!r &&
      typeof r === 'object' &&
      typeof (r as TrainBest).stars === 'number' &&
      typeof (r as TrainBest).steady === 'number',
  );
}

export function withBestRide(records: TrainRecords, levelId: string, stars: number, steady: number): TrainRecords {
  const old = records[levelId];
  return {
    ...records,
    [levelId]: { stars: Math.max(old?.stars ?? 0, stars), steady: Math.max(old?.steady ?? 0, steady) },
  };
}
