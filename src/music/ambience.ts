/**
 * Background places to jam in: a restaurant, a pub, a stadium, the beach, a
 * campfire. Each plays a real recording (public/samples/ambience, CC0 from
 * Freesound, built by scripts/make_ambience.py). If a recording can't load,
 * the place is made up from scratch instead, so this file also plans those
 * sounds as data: who talks when, when glasses clink, how a crowd claps, when
 * waves break. src/audio/ambience.ts turns the plans into sound.
 *
 * The crowd also reacts to the band: a cheer when it starts or goes big,
 * applause at the end. People talk a little less while the band plays.
 *
 * Plans use seeded random numbers, so they're repeatable and testable.
 */
export type VenueId = 'restaurant' | 'pub' | 'stadium' | 'beach' | 'campfire';

export type OneShot = 'cutlery' | 'glass' | 'laugh' | 'whistle' | 'whoop';

/** Recordings (file names in public/samples/ambience, without .mp3). */
export interface VenueRecordings {
  /** The background, looped. */
  bed: string;
  /** Reactions to the band. */
  start?: string;
  big?: string;
  end?: string;
}

export interface Venue {
  id: VenueId;
  name: string;
  blurb: string;
  recordings: VenueRecordings;
  /** People chatting in the background. */
  crowd: {
    talkers: number;
    /** How muffled they are (low-pass, Hz): far-away voices are duller. */
    cutoff: number;
  } | null;
  /** Seconds of room echo. */
  room: number;
  /** Stadium: the roar of a huge crowd. */
  roar: boolean;
  waves: boolean;
  fire: boolean;
  /** Little sounds now and then, per minute. */
  events: Partial<Record<OneShot, number>>;
  /** How many people clap at the end (0 = nobody listening). */
  audience: number;
  /** Background level while the band plays (people quieten down to listen). */
  whilePlaying: number;
}

export const VENUES: readonly Venue[] = [
  {
    id: 'restaurant',
    name: 'Restaurant',
    blurb: 'Quiet chatter and knives and forks.',
    recordings: { bed: 'restaurant', end: 'applause-polite' },
    crowd: { talkers: 14, cutoff: 2600 },
    room: 1.2,
    roar: false,
    waves: false,
    fire: false,
    events: { cutlery: 26, glass: 5, laugh: 1.5 },
    audience: 12,
    whilePlaying: 0.7,
  },
  {
    id: 'pub',
    name: 'Pub',
    blurb: 'A busy, friendly crowd. Cheers!',
    recordings: { bed: 'pub', start: 'pub-cheer', big: 'pub-cheer', end: 'pub-applause' },
    crowd: { talkers: 22, cutoff: 2200 },
    room: 1,
    roar: false,
    waves: false,
    fire: false,
    events: { glass: 14, laugh: 5, whoop: 0.6 },
    audience: 26,
    whilePlaying: 0.85,
  },
  {
    id: 'stadium',
    name: 'Stadium',
    blurb: 'Thousands of fans. Make some noise!',
    recordings: { bed: 'stadium', start: 'stadium-roar', big: 'stadium-roar', end: 'stadium-cheer' },
    crowd: { talkers: 30, cutoff: 1300 },
    room: 3.5,
    roar: true,
    waves: false,
    fire: false,
    events: { whistle: 1.2, whoop: 2 },
    audience: 40,
    whilePlaying: 1,
  },
  {
    id: 'beach',
    name: 'Beach',
    blurb: 'Waves rolling in and a soft breeze.',
    recordings: { bed: 'beach', end: 'applause-small' },
    crowd: null,
    room: 0,
    roar: false,
    waves: true,
    fire: false,
    events: {},
    audience: 4,
    whilePlaying: 1,
  },
  {
    id: 'campfire',
    name: 'Campfire',
    blurb: 'A crackling fire at night in the woods.',
    recordings: { bed: 'campfire', end: 'applause-small' },
    crowd: null,
    room: 0,
    roar: false,
    waves: false,
    fire: true,
    events: {},
    audience: 5,
    whilePlaying: 1,
  },
];

export function isVenueId(v: unknown): v is VenueId {
  return VENUES.some((x) => x.id === v);
}

export function getVenue(id: VenueId): Venue {
  return VENUES.find((v) => v.id === id)!;
}

// ------------------------------------------------------------ talking

/** One syllable of made-up speech. */
export interface Syllable {
  /** Start, seconds. */
  t: number;
  dur: number;
  /** Voice pitch (Hz) at the start, and at the end (it glides). */
  pitch: number;
  pitchEnd: number;
  /** The two lowest resonances of the mouth (Hz): they make the vowel. */
  f1: number;
  f2: number;
  /** 0–1. */
  level: number;
}

/** Rough vowel shapes: a, e, i, o, u and the lazy "uh". */
const VOWELS: readonly [number, number][] = [
  [750, 1200],
  [500, 1800],
  [320, 2300],
  [500, 900],
  [340, 850],
  [600, 1400],
];

const between = (random: () => number, lo: number, hi: number) => lo + random() * (hi - lo);

/**
 * One person chatting for `seconds`: phrases of a few syllables with pauses
 * between (while someone else talks), pitch drifting down through each
 * phrase like real speech.
 */
export function talkerPlan(random: () => number, seconds: number, low = random() < 0.5): Syllable[] {
  const base = low ? between(random, 95, 140) : between(random, 170, 250);
  const out: Syllable[] = [];
  let t = between(random, 0, 2);
  while (t < seconds) {
    const syllables = 2 + Math.floor(random() * 9);
    let pitch = base * between(random, 1.05, 1.25);
    for (let i = 0; i < syllables && t < seconds; i++) {
      const dur = between(random, 0.09, 0.24);
      const end = Math.min(seconds, t + dur);
      const [f1, f2] = VOWELS[Math.floor(random() * VOWELS.length)]!;
      const next = pitch * between(random, 0.94, 1.02);
      // Stressed syllables are louder.
      out.push({ t, dur: end - t, pitch, pitchEnd: next, f1, f2, level: between(random, 0.5, 1) });
      pitch = Math.max(base * 0.85, next);
      t = end + between(random, 0.02, 0.09);
    }
    // Listening to someone else for a bit.
    t += between(random, 0.4, 3);
  }
  return out;
}

/** A laugh: "ha-ha-ha", getting lower and quieter. */
export function laughPlan(random: () => number): Syllable[] {
  const count = 3 + Math.floor(random() * 5);
  let pitch = random() < 0.5 ? between(random, 170, 230) : between(random, 260, 340);
  let t = 0;
  let level = 1;
  const out: Syllable[] = [];
  for (let i = 0; i < count; i++) {
    const dur = between(random, 0.08, 0.13);
    out.push({ t, dur, pitch, pitchEnd: pitch * 0.92, f1: 760, f2: 1250, level });
    t += dur + between(random, 0.06, 0.1);
    pitch *= 0.96;
    level *= 0.85;
  }
  return out;
}

/** A "woo!": one long syllable sliding up and back down. */
export function whoopPlan(random: () => number): Syllable[] {
  const pitch = between(random, 220, 380);
  const up = between(random, 0.2, 0.35);
  return [
    { t: 0, dur: up, pitch, pitchEnd: pitch * between(random, 1.5, 1.9), f1: 380, f2: 900, level: 1 },
    { t: up, dur: between(random, 0.3, 0.5), pitch: pitch * 1.7, pitchEnd: pitch * 0.9, f1: 450, f2: 850, level: 0.8 },
  ];
}

// ------------------------------------------------------------ timing

/** Random event times at an average `perSecond` (a Poisson process), from 0 to `seconds`. */
export function poissonTimes(random: () => number, perSecond: number, seconds: number): number[] {
  const out: number[] = [];
  if (perSecond <= 0) return out;
  let t = -Math.log(1 - random()) / perSecond;
  while (t < seconds) {
    out.push(t);
    t += -Math.log(1 - random()) / perSecond;
  }
  return out;
}

/**
 * Applause: everyone starts within the first second, claps three to five
 * times a second, and stops at their own moment, so it thins out at the end.
 */
export function applausePlan(random: () => number, people: number, seconds: number): number[][] {
  const out: number[][] = [];
  for (let p = 0; p < people; p++) {
    const rate = between(random, 3, 5.2);
    const stop = seconds * between(random, 0.55, 1);
    const claps: number[] = [];
    let t = between(random, 0, 0.9);
    while (t < stop) {
      claps.push(t);
      // Slowing down a little towards the end.
      t += (1 / rate) * between(random, 0.9, 1.1) * (t > stop * 0.7 ? 1.3 : 1);
    }
    out.push(claps);
  }
  return out;
}

/** A wave: swells for `rise` seconds, breaks, then fizzles out over `fall` seconds. */
export interface Wave {
  t: number;
  rise: number;
  fall: number;
  /** 0–1. */
  size: number;
}

export function wavePlan(random: () => number, seconds: number): Wave[] {
  const out: Wave[] = [];
  let t = between(random, 0, 2);
  while (t < seconds) {
    const size = between(random, 0.45, 1);
    out.push({ t, rise: between(random, 1.4, 2.6), fall: between(random, 2.5, 4.5), size });
    // Big waves come further apart.
    t += between(random, 4.5, 8) + size * 1.5;
  }
  return out;
}

// ------------------------------------------------------------ reacting to the band

export type CrowdEvent = 'start' | 'big' | 'end';

export interface Reaction {
  /** Clapping hands (0 = none). */
  clappers: number;
  /** Seconds of clapping. */
  seconds: number;
  /** People cheering "woo!". */
  whoops: number;
  whistles: number;
  /** A stadium roar swelling up, 0–1. */
  roar: number;
}

/** How the people at a venue react when the band starts, goes big, or finishes. */
export function reaction(v: Venue, e: CrowdEvent): Reaction | null {
  if (v.audience === 0) return null;
  const big = v.roar;
  const rowdy = v.id === 'pub' || big;
  switch (e) {
    case 'start':
      if (big) return { clappers: 20, seconds: 2.5, whoops: 10, whistles: 2, roar: 0.7 };
      if (rowdy) return { clappers: 8, seconds: 1.5, whoops: 2, whistles: 0, roar: 0 };
      return null;
    case 'big':
      if (big) return { clappers: 0, seconds: 0, whoops: 14, whistles: 2, roar: 1 };
      if (rowdy) return { clappers: 0, seconds: 0, whoops: 2, whistles: 1, roar: 0 };
      return null;
    case 'end':
      return {
        clappers: v.audience,
        seconds: big ? 7 : rowdy ? 5 : v.audience < 8 ? 3 : 4,
        whoops: big ? 20 : rowdy ? 5 : v.audience < 8 ? 1 : 0,
        whistles: big ? 4 : rowdy ? 2 : 0,
        roar: big ? 1 : 0,
      };
  }
}
