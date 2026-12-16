/**
 * Every sound a jam band member can use, as data: what it is called, which
 * recordings (or synth) make it, and which effects it goes through.
 * src/audio/jam/sound.ts plays them.
 */

/** The jobs in the band. */
export type Part = 'drums' | 'perc' | 'bass' | 'guitar' | 'keys' | 'strings' | 'horns' | 'sparkle' | 'singers';
export const PARTS: readonly Part[] = [
  'drums',
  'perc',
  'bass',
  'guitar',
  'keys',
  'strings',
  'horns',
  'sparkle',
  'singers',
];

export const PART_NAMES: Record<Part, string> = {
  drums: 'Drums',
  perc: 'Percussion',
  bass: 'Bass',
  guitar: 'Guitar',
  keys: 'Keys',
  strings: 'Strings',
  horns: 'Horns',
  sparkle: 'Sparkle',
  singers: 'Singers',
};

/** Effects a sound goes through on its way to the mix. */
export type Chain =
  | 'kit'
  | 'lofi'
  | 'perc'
  | 'bass'
  | 'amp-clean'
  | 'amp-crunch'
  | 'amp-drive'
  | 'amp-jazz'
  | 'acoustic'
  | 'piano'
  | 'tremolo'
  | 'wurli'
  | 'leslie'
  | 'echo'
  | 'strings'
  | 'horns'
  | 'sparkle'
  | 'voices';

export type SynthId = 'organ' | 'synthBass' | 'sub' | 'pad' | 'pluck' | 'grand' | 'choir';

export type Source =
  /** A drum kit (kinds it lacks come from the studio kit). `machine`: drum-machine kick, snare and clap. */
  | { type: 'kit'; kit: string; machine?: boolean }
  /** Recorded notes. */
  | {
      type: 'sampled';
      set: string;
      /** Set used for short, muted notes (missing: the same recordings, cut short). */
      short?: string;
      /** String or key noises played quietly when a note ends. */
      release?: string;
      /** Seconds to fade in (bowed and blown instruments). */
      attack?: number;
      /** Seconds to fade out after the note ends. */
      fade: number;
      /** Play every note twice, this many cents apart, left and right (a section, a double-tracked guitar). */
      double?: number;
      /** Honky-tonk: the second copy is out of tune on purpose. */
      honky?: boolean;
    }
  /** Trumpet, alto sax and trombone, each note going to whichever suits its pitch. */
  | { type: 'section' }
  | { type: 'synth'; synth: SynthId };

export interface Instrument {
  id: string;
  part: Part;
  name: string;
  /** One short line a child understands. */
  blurb: string;
  source: Source;
  chain: Chain;
  /**
   * Loudness trim, so every instrument of a part sounds about as loud (set by
   * measuring each one playing chords or a groove in the browser).
   */
  level: number;
  /** The notes it sounds best in (MIDI), for demos and the band. */
  range: [number, number];
  /** Strummed: chord notes come one after another, like a pick across strings. */
  strum?: boolean;
}

const sampled = (set: string, fade: number, extra: Partial<Extract<Source, { type: 'sampled' }>> = {}): Source => ({
  type: 'sampled',
  set,
  fade,
  ...extra,
});

export const INSTRUMENTS: readonly Instrument[] = [
  // ---- drums
  {
    id: 'kit-studio',
    part: 'drums',
    name: 'Drum kit',
    blurb: 'A real drum kit in a studio.',
    source: { type: 'kit', kit: 'studio' },
    chain: 'kit',
    level: 0.98,
    range: [0, 0],
  },
  {
    id: 'kit-lofi',
    part: 'drums',
    name: 'Lo-fi drums',
    blurb: 'Dusty, chilled hip-hop drums.',
    source: { type: 'kit', kit: 'lofi' },
    chain: 'lofi',
    level: 0.9,
    range: [0, 0],
  },
  {
    id: 'kit-machine',
    part: 'drums',
    name: 'Drum machine',
    blurb: 'Boom and clap for dancing.',
    source: { type: 'kit', kit: 'studio', machine: true },
    chain: 'kit',
    level: 1.08,
    range: [0, 0],
  },
  // ---- percussion
  {
    id: 'perc',
    part: 'perc',
    name: 'Percussion',
    blurb: 'Shakers, tambourine, bongos, claps and more.',
    source: { type: 'kit', kit: 'perc' },
    chain: 'perc',
    level: 3.9,
    range: [0, 0],
  },
  // ---- bass
  {
    id: 'bass-growly',
    part: 'bass',
    name: 'Bass guitar',
    blurb: 'A warm, round bass guitar.',
    source: sampled('bass-growly', 0.07, { short: 'bass-growly-mute' }),
    chain: 'bass',
    level: 1.47,
    range: [28, 52],
  },
  {
    id: 'bass-dark',
    part: 'bass',
    name: 'Bass guitar 2',
    blurb: 'A punchy bass guitar.',
    source: sampled('bass-dark', 0.07, { short: 'bass-dark-mute' }),
    chain: 'bass',
    level: 0.6,
    range: [28, 52],
  },
  {
    id: 'bass-upright',
    part: 'bass',
    name: 'Double bass',
    blurb: 'The big wooden bass in jazz bands.',
    source: sampled('bass-upright', 0.12),
    chain: 'bass',
    level: 0.85,
    range: [28, 50],
  },
  {
    id: 'bass-synth',
    part: 'bass',
    name: 'Synth bass',
    blurb: 'A buzzy electronic bass.',
    source: { type: 'synth', synth: 'synthBass' },
    chain: 'bass',
    level: 0.69,
    range: [33, 55],
  },
  {
    id: 'bass-808',
    part: 'bass',
    name: 'Deep 808',
    blurb: 'A booming hip-hop bass.',
    source: { type: 'synth', synth: 'sub' },
    chain: 'bass',
    level: 0.72,
    range: [28, 45],
  },
  // ---- guitar
  {
    id: 'gtr-a',
    part: 'guitar',
    name: 'Electric guitar A',
    blurb: 'Clean and bright (the green guitar).',
    source: sampled('gtr-green', 0.14, { short: 'gtr-green-mute', release: 'gtr-green-rel' }),
    chain: 'amp-clean',
    level: 0.81,
    range: [40, 84],
    strum: true,
  },
  {
    id: 'gtr-b',
    part: 'guitar',
    name: 'Electric guitar B',
    blurb: 'Clean and bright (the black guitar).',
    source: sampled('gtr-black', 0.14, { short: 'gtr-black-mute', release: 'gtr-black-rel' }),
    chain: 'amp-clean',
    level: 0.99,
    range: [40, 84],
    strum: true,
  },
  {
    id: 'gtr-crunch',
    part: 'guitar',
    name: 'Crunchy guitar',
    blurb: 'A little bit growly, for blues and rock.',
    source: sampled('gtr-green', 0.14, { short: 'gtr-green-mute' }),
    chain: 'amp-crunch',
    level: 1,
    range: [40, 84],
    strum: true,
  },
  {
    id: 'gtr-drive',
    part: 'guitar',
    name: 'Loud guitar',
    blurb: 'Big and fuzzy, for rock.',
    source: sampled('gtr-black', 0.14, { short: 'gtr-black-mute', double: 6 }),
    chain: 'amp-drive',
    level: 1,
    range: [40, 76],
    strum: true,
  },
  {
    id: 'gtr-jazz',
    part: 'guitar',
    name: 'Jazz guitar',
    blurb: 'Soft and smooth.',
    source: sampled('gtr-green', 0.2, { release: 'gtr-green-rel' }),
    chain: 'amp-jazz',
    level: 1.06,
    range: [45, 79],
    strum: true,
  },
  {
    id: 'gtr-acoustic',
    part: 'guitar',
    name: 'Acoustic guitar',
    blurb: 'A wooden guitar, like around a campfire.',
    source: sampled('gtr-acoustic', 0.14, { release: 'gtr-acoustic-rel' }),
    chain: 'acoustic',
    level: 0.93,
    range: [40, 84],
    strum: true,
  },
  // ---- keys
  {
    id: 'piano',
    part: 'keys',
    name: 'Grand piano',
    blurb: 'A big concert piano.',
    source: { type: 'synth', synth: 'grand' },
    chain: 'piano',
    level: 1.57,
    range: [48, 84],
  },
  {
    id: 'honky',
    part: 'keys',
    name: 'Honky-tonk piano',
    blurb: 'An old saloon piano, a bit out of tune.',
    source: sampled('upright', 0.25, { double: 14, honky: true }),
    chain: 'piano',
    level: 0.97,
    range: [36, 84],
  },
  {
    id: 'rhodes',
    part: 'keys',
    name: 'Electric piano',
    blurb: 'Soft and bell-like, with a wobble.',
    source: sampled('rhodes', 0.3),
    chain: 'tremolo',
    level: 1.06,
    range: [48, 84],
  },
  {
    id: 'wurli',
    part: 'keys',
    name: 'Wurly piano',
    blurb: 'A buzzy little electric piano.',
    source: sampled('wurli', 0.2),
    chain: 'wurli',
    level: 0.51,
    range: [48, 84],
  },
  {
    id: 'organ',
    part: 'keys',
    name: 'Organ',
    blurb: 'A swirly band organ.',
    source: { type: 'synth', synth: 'organ' },
    chain: 'leslie',
    level: 1.06,
    range: [48, 84],
  },
  // ---- strings
  {
    id: 'strings',
    part: 'strings',
    name: 'String section',
    blurb: 'Violins, violas and cellos playing long notes.',
    source: sampled('strings', 0.6, { attack: 0.12, double: 7 }),
    chain: 'strings',
    level: 0.51,
    range: [43, 88],
  },
  {
    id: 'pad',
    part: 'strings',
    name: 'Soft pad',
    blurb: 'A warm electronic cloud of sound.',
    source: { type: 'synth', synth: 'pad' },
    chain: 'strings',
    level: 0.8,
    range: [48, 84],
  },
  // ---- horns
  {
    id: 'horns',
    part: 'horns',
    name: 'Horn section',
    blurb: 'Trumpet and trombone together.',
    source: { type: 'section' },
    chain: 'horns',
    level: 0.73,
    range: [48, 82],
  },
  {
    id: 'trumpet',
    part: 'horns',
    name: 'Trumpet',
    blurb: 'Bright and brassy.',
    source: sampled('trumpet', 0.15, { short: 'trumpet-short', attack: 0.02 }),
    chain: 'horns',
    level: 1.02,
    range: [55, 82],
  },
  {
    id: 'trombone',
    part: 'horns',
    name: 'Trombone',
    blurb: 'Low and brassy.',
    source: sampled('trombone', 0.15, { short: 'trombone-short', attack: 0.02 }),
    chain: 'horns',
    level: 0.96,
    range: [40, 70],
  },
  // ---- sparkle
  {
    id: 'glock',
    part: 'sparkle',
    name: 'Glockenspiel',
    blurb: 'Tiny metal bells.',
    source: sampled('glock', 0.5),
    chain: 'sparkle',
    level: 1.15,
    range: [79, 105],
  },
  {
    id: 'vibes',
    part: 'sparkle',
    name: 'Vibraphone',
    blurb: 'Soft metal bars that ring.',
    source: sampled('vibes', 0.6),
    chain: 'sparkle',
    level: 1.02,
    range: [53, 89],
  },
  {
    id: 'marimba',
    part: 'sparkle',
    name: 'Marimba',
    blurb: 'Wooden bars, warm and bouncy.',
    source: sampled('marimba', 0.3),
    chain: 'sparkle',
    level: 0.92,
    range: [48, 88],
  },
  {
    id: 'harmonica',
    part: 'sparkle',
    name: 'Harmonica',
    blurb: 'A little mouth organ.',
    source: sampled('harmonica', 0.12, { attack: 0.03 }),
    chain: 'sparkle',
    level: 0.65,
    range: [60, 88],
  },
  // ---- singers
  {
    id: 'aah',
    part: 'singers',
    name: 'Deep singers',
    blurb: 'Low voices singing "aah".',
    source: sampled('aah', 0.4, { short: 'aah-short', attack: 0.08, double: 9 }),
    chain: 'voices',
    level: 1.03,
    range: [40, 62],
  },
  {
    id: 'choir',
    part: 'singers',
    name: 'Choir (made up)',
    blurb: 'A soft computer choir, higher up.',
    source: { type: 'synth', synth: 'choir' },
    chain: 'voices',
    level: 1.99,
    range: [55, 79],
  },
];

export function getInstrument(id: string): Instrument {
  const found = INSTRUMENTS.find((i) => i.id === id);
  if (!found) throw new Error(`No instrument "${id}"`);
  return found;
}

export const isInstrumentId = (v: unknown): v is string => INSTRUMENTS.some((i) => i.id === v);

/** Which horn plays a note in the horn section. */
export function sectionVoice(midi: number): 'trumpet' | 'trombone' {
  return midi >= 62 ? 'trumpet' : 'trombone';
}

/** Drum kinds and what to call them (the percussion kit's kinds are listed separately). */
export const KIT_KINDS = [
  'kick',
  'snare',
  'rimshot',
  'cross',
  'hat',
  'pedal',
  'open',
  'ride',
  'bell',
  'crash',
  'tomHi',
  'tomLo',
  'clap',
] as const;

export const PERC_KINDS = [
  'tambourine',
  'tambourineShake',
  'shaker',
  'shakerUp',
  'cowbell',
  'conga',
  'congaHi',
  'congaLo',
  'congaMute',
  'bongoHi',
  'bongoLo',
  'cajon1',
  'cajon2',
  'cajon3',
  'woodblock',
  'claves',
  'triangle',
  'triangleMute',
  'guiro',
  'sleighbells',
  'agogoHi',
  'agogoLo',
  'clap',
  'clap2',
  'snap',
  'stomp',
  'whistle',
  'slapstick',
] as const;

/**
 * How loud each drum sits in a kit (RMS of its loudest hits, after the gain).
 * Taken from the studio kit as the old jam balanced it; every kit is brought to
 * the same balance, so a kit recorded with close mics (hot cymbals) doesn't
 * drown its snare.
 */
export const DRUM_LEVEL: Record<string, number> = {
  kick: 0.304,
  snare: 0.107,
  rimshot: 0.078,
  cross: 0.072,
  hat: 0.018,
  open: 0.028,
  pedal: 0.051,
  ride: 0.031,
  bell: 0.038,
  crash: 0.085,
  tomHi: 0.171,
  tomLo: 0.223,
};

/** Changes to that balance for one kit. */
export const KIT_TRIM: Record<string, Record<string, number>> = {
  // The lo-fi mic hears the hi-hats loudly: keep them as the old jam had them.
  lofi: { snare: 1.4, cross: 1.25, hat: 4, open: 3 },
};

/** Gain for a drum recording whose loudest hits measure `rms`. */
export function drumGain(kit: string, kind: string, rms: number): number {
  return ((DRUM_LEVEL[kind] ?? 0.07) / Math.max(0.005, rms)) * (KIT_TRIM[kit]?.[kind] ?? 1);
}
