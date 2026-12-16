/**
 * Jam band styles as plain data: tempo and feel, the chord habits
 * (harmonyStyles.ts), and what each band member plays, written as 16-step
 * patterns (one bar of 16th notes; spaces are only for reading). A part can
 * have several patterns; the band picks one per bar for variety.
 *
 * Drums and percussion: X loud, x normal, o soft, g ghost, . rest.
 * Bass: R root, 3 third, 5 fifth, 6 sixth, 7 seventh, 8 octave, L fifth below,
 *       a a step into the next chord, W walking (works out its own line),
 *       - hold, . rest.
 * Chords (guitar, keys, strings, horns, sparkle, singers): X / x the chord,
 *       u up-strum (top notes), c short chop or stab, r root + fifth,
 *       p root + sixth, 1–6 one note of the chord (low to high), - hold, . rest.
 *
 * Each band member can also be switched to a playing style of its own
 * (PLAY_STYLES); "band" means the style's own part below.
 */
import { HARMONY_STYLES, type HarmonyStyle, type StyleId } from './harmonyStyles';

export type { StyleId };

/** The jobs in the band (instruments.ts has the sounds for each). */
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
/** Parts that play chords or tunes (everything but the drums and percussion). */
export const PITCHED: readonly Part[] = ['bass', 'guitar', 'keys', 'strings', 'horns', 'sparkle', 'singers'];

export type DrumLines = Partial<Record<string, string>>;
export type FillStyle = 'rock' | 'soft' | 'jazz' | 'funk' | 'dance';
export type GuitarVoicing = 'open' | 'power' | 'high';
export type KeysVoicing = 'close' | 'shell';
type Patterns = string | string[];

/** When an extra part (strings, horns, sparkle, singers) plays in the style's own arrangement. */
export type When = 'always' | 'chorus' | 'big';

export interface Style {
  id: StyleId;
  name: string;
  /** One short line a child understands. */
  blurb: string;
  /** Beats per minute. */
  tempo: number;
  /** 0 = straight, 1 = full triplet swing. */
  swing: number;
  /** Which notes swing: off-beat eighths (8) or off-beat sixteenths (16). */
  swingUnit: 8 | 16;
  harmony: HarmonyStyle;
  /** Grooves for the verse, the chorus (and big moments), and quiet moments. */
  drums: { verse: DrumLines; chorus: DrumLines; soft: DrumLines };
  fills: FillStyle;
  /** An open hi-hat at the end of some bars. */
  lift: boolean;
  /** The style's percussion. */
  perc: DrumLines;
  /** Timing feel in milliseconds (+ = behind the beat), per drum or part. */
  feel: Partial<Record<string, number>>;
  /** How loosely the band plays, in milliseconds of random timing. */
  loose: number;
  /** Bass: chance of stepping into the next chord with a passing note (only when the next chord is known). */
  bass: { pattern: Patterns; approach: number };
  guitar: { pattern: Patterns; voicing: GuitarVoicing };
  keys: { pattern: Patterns; voicing: KeysVoicing };
  strings: { pattern: Patterns; when: When };
  horns: { pattern: Patterns; when: When };
  sparkle: { pattern: Patterns; when: When };
  singers: { pattern: Patterns; when: When };
  /** The instrument each part uses in this style (ids from instruments.ts). */
  sounds: Record<Part, string>;
  /** Organ drawbars (nine digits 0–8) when the keys are an organ. */
  organ?: string;
}

const LONG = 'X--- ---- ---- ----';
const TWINKLE = ['3... .... 2... ....', '.... 3... .... 1...'];

export const STYLES: readonly Style[] = [
  {
    id: 'pop',
    name: 'Pop',
    blurb: 'Bright and bouncy, like the radio.',
    tempo: 100,
    swing: 0,
    swingUnit: 8,
    harmony: HARMONY_STYLES.pop,
    drums: {
      verse: { kick: 'X... ..x. X... ....', snare: '.... X... .... X...', hat: 'x.o. x.o. x.o. x.o.' },
      chorus: {
        kick: 'X... ..x. X.x. ....',
        snare: '.... X... .... X...',
        hat: 'x.x. x.x. x.x. x...',
        open: '.... .... .... ..x.',
      },
      soft: { kick: 'X... .... X... ....', cross: '.... x... .... x...', hat: 'o... o... o... o...' },
    },
    fills: 'rock',
    lift: true,
    perc: { shaker: 'x.o. x.o. x.o. x.o.', tambourine: '.... x... .... x...' },
    feel: { snare: 4 },
    loose: 6,
    bass: { pattern: ['R--R --R- R--R --5-', 'R--R --8- R--. 5-R-'], approach: 0.5 },
    guitar: { pattern: ['X... x.u. ..u. x.u.', 'X... x.u. ..u. xuxu'], voicing: 'open' },
    keys: { pattern: ['X--- ---- x--- ----', 'X--- --x- ---- x---'], voicing: 'close' },
    strings: { pattern: LONG, when: 'chorus' },
    horns: { pattern: ['..c. ...c ..c. ....', 'X--- ---- ..c. .c..'], when: 'big' },
    sparkle: { pattern: TWINKLE, when: 'chorus' },
    singers: { pattern: LONG, when: 'chorus' },
    sounds: {
      drums: 'kit-studio',
      perc: 'perc',
      bass: 'bass-growly',
      guitar: 'gtr-a',
      keys: 'rhodes',
      strings: 'strings',
      horns: 'horns',
      sparkle: 'glock',
      singers: 'choir',
    },
  },
  {
    id: 'rock',
    name: 'Rock',
    blurb: 'Loud guitars and big drums.',
    tempo: 120,
    swing: 0,
    swingUnit: 8,
    harmony: HARMONY_STYLES.rock,
    drums: {
      verse: { kick: 'X.x. ..x. X.x. ....', rimshot: '.... X... .... X...', hat: 'x.x. x.x. x.x. x.x.' },
      chorus: { kick: 'X.x. ..x. X.x. ..x.', rimshot: '.... X... .... X...', ride: 'x.x. x.x. x.x. x.x.' },
      soft: { kick: 'X... .... X... ....', snare: '.... x... .... x...', hat: 'x.o. x.o. x.o. x.o.' },
    },
    fills: 'rock',
    lift: true,
    perc: { tambourine: 'x.x. x.x. x.x. x.x.' },
    feel: {},
    loose: 5,
    bass: { pattern: ['R.R. R.R. R.R. R.R.', 'R.R. R.R. R.R. 5.8.'], approach: 0.4 },
    guitar: { pattern: ['X-c- c-c- X-c- x-x-', 'X-c- c-c- X--- x-x-'], voicing: 'power' },
    keys: { pattern: LONG, voicing: 'close' },
    strings: { pattern: LONG, when: 'big' },
    horns: { pattern: ['X--- ---- X--- ----', 'X--- --c. ..c. ....'], when: 'big' },
    sparkle: { pattern: TWINKLE, when: 'big' },
    singers: { pattern: LONG, when: 'chorus' },
    sounds: {
      drums: 'kit-studio',
      perc: 'perc',
      bass: 'bass-dark',
      guitar: 'gtr-drive',
      keys: 'organ',
      strings: 'strings',
      horns: 'horns',
      sparkle: 'glock',
      singers: 'aah',
    },
    organ: '888000000',
  },
  {
    id: 'blues',
    name: 'Blues',
    blurb: 'A lazy, swinging shuffle. Try the black keys!',
    tempo: 92,
    swing: 1,
    swingUnit: 8,
    harmony: HARMONY_STYLES.blues,
    drums: {
      verse: { kick: 'X... .... X... ....', snare: '.... X... .... X...', hat: 'x.x. x.x. x.x. x.x.' },
      chorus: { kick: 'X... ..x. X... ..x.', snare: '.... X... .... X...', ride: 'x.x. x.x. x.x. x.x.' },
      soft: { kick: 'X... .... X... ....', cross: '.... x... .... x...', hat: 'o.o. o.o. o.o. o.o.' },
    },
    fills: 'soft',
    lift: false,
    perc: { tambourine: '.... x... .... x...' },
    feel: { snare: 6 },
    loose: 8,
    bass: { pattern: 'R-3- 5-6- 8-6- 5-3-', approach: 0 },
    guitar: { pattern: 'r-p- r-p- r-p- r-p-', voicing: 'open' },
    keys: { pattern: ['..x. ..x. ..x. ..x.', 'X-.. ..x. ..x. ..x.'], voicing: 'close' },
    strings: { pattern: LONG, when: 'big' },
    horns: { pattern: ['X--- ---- ---- ----', '..c. ...c ..X- ----'], when: 'chorus' },
    sparkle: { pattern: ['.... ..1- 2--- ....', '..3- 2--- 1--- ....'], when: 'chorus' },
    singers: { pattern: LONG, when: 'big' },
    sounds: {
      drums: 'kit-studio',
      perc: 'perc',
      bass: 'bass-growly',
      guitar: 'gtr-crunch',
      keys: 'honky',
      strings: 'pad',
      horns: 'horns',
      sparkle: 'harmonica',
      singers: 'aah',
    },
  },
  {
    id: 'funk',
    name: 'Funk',
    blurb: 'Choppy and groovy. Makes you want to dance.',
    tempo: 104,
    swing: 0.2,
    swingUnit: 16,
    harmony: HARMONY_STYLES.funk,
    drums: {
      verse: {
        kick: 'X..x ..x. ..X. .x..',
        snare: '.... X..g .g.. X..g',
        hat: 'xoxo xoxo xoxo xo..',
        open: '.... .... .... ..x.',
      },
      chorus: {
        kick: 'X..x ..x. ..X. .x.x',
        snare: '.... X..g .g.g X..g',
        hat: 'xoxo xoxo xoxo xo..',
        open: '.... .... .... ..x.',
      },
      soft: { kick: 'X... ..x. .... ....', snare: '.... x... .... x...', hat: 'x.o. x.o. x.o. x.o.' },
    },
    fills: 'funk',
    lift: false,
    perc: {
      congaMute: 'x... ...x x... ....',
      conga: '.... ..x. .... ..x.',
      congaHi: '.... x... .... x...',
      tambourine: '.... x... .... x...',
    },
    feel: { snare: 3, hat: -2 },
    loose: 4,
    bass: { pattern: ['R..R ..8. .R.. 7.5.', 'R..R ..8. .R.. 5.8.'], approach: 0.3 },
    guitar: { pattern: ['..c. c.c. ..c. c.cc', '.cc. c.c. .cc. c.c.'], voicing: 'high' },
    keys: { pattern: ['...x ..x. .... x...', 'X... ..x. ...x ..x.'], voicing: 'close' },
    strings: { pattern: LONG, when: 'big' },
    horns: { pattern: ['.... ...c ..c. ....', 'c..c ..c. .... ....'], when: 'chorus' },
    sparkle: { pattern: TWINKLE, when: 'big' },
    singers: { pattern: LONG, when: 'big' },
    sounds: {
      drums: 'kit-studio',
      perc: 'perc',
      bass: 'bass-dark',
      guitar: 'gtr-b',
      keys: 'wurli',
      strings: 'pad',
      horns: 'horns',
      sparkle: 'vibes',
      singers: 'choir',
    },
  },
  {
    id: 'reggae',
    name: 'Reggae',
    blurb: 'Relaxed and sunny, with off-beat chops.',
    tempo: 78,
    swing: 0.15,
    swingUnit: 8,
    harmony: HARMONY_STYLES.reggae,
    drums: {
      verse: { kick: '.... .... X... ....', cross: '.... .... x... ....', hat: 'x.o. x.o. x.o. x.o.' },
      chorus: {
        kick: 'X... .... X... ....',
        cross: '.... .... x... ....',
        hat: 'x.x. x.x. x.x. x...',
        open: '.... .... .... ..x.',
      },
      soft: { kick: '.... .... X... ....', cross: '.... .... o... ....', hat: 'o... o... o... o...' },
    },
    fills: 'soft',
    lift: false,
    perc: { shaker: 'x.o. x.o. x.o. x.o.', cowbell: '.... .... .... ..o.' },
    feel: { cross: 10, snare: 10, chords: 6 },
    loose: 7,
    bass: { pattern: ['R--. ..5. R-.. 3.5.', 'R--. ..8. 7-.. 5.3.'], approach: 0.3 },
    guitar: { pattern: '.... c... .... c...', voicing: 'high' },
    keys: { pattern: '..c. ..c. ..c. ..c.', voicing: 'close' },
    strings: { pattern: LONG, when: 'big' },
    horns: { pattern: ['X--- ---- ---- ----', '.... X--- ..c. ....'], when: 'chorus' },
    sparkle: { pattern: ['1.2. 3... .... ....', '.... .... 3.2. 1...'], when: 'chorus' },
    singers: { pattern: LONG, when: 'big' },
    sounds: {
      drums: 'kit-studio',
      perc: 'perc',
      bass: 'bass-growly',
      guitar: 'gtr-a',
      keys: 'organ',
      strings: 'pad',
      horns: 'horns',
      sparkle: 'marimba',
      singers: 'choir',
    },
    organ: '008806000',
  },
  {
    id: 'hiphop',
    name: 'Hip-hop',
    blurb: 'Chilled beats with a deep bass.',
    tempo: 88,
    swing: 0.5,
    swingUnit: 16,
    harmony: HARMONY_STYLES.hiphop,
    drums: {
      verse: { kick: 'X... ...x ..X. ....', snare: '.... X... .... X...', hat: 'x.o. x.o. x.o. x.oo' },
      chorus: {
        kick: 'X... ...x ..X. ..x.',
        snare: '.... X... .... X..g',
        hat: 'x.o. x.o. x.o. x...',
        open: '.... .... .... ..o.',
      },
      soft: { kick: 'X... .... ..X. ....', cross: '.... x... .... x...', hat: 'o.o. o.o. o.o. o.o.' },
    },
    fills: 'soft',
    lift: false,
    perc: { snap: '.... x... .... x...', shaker: '..o. ..o. ..o. ..o.' },
    feel: { snare: 16, cross: 16, hat: 6, chords: 10 },
    loose: 8,
    bass: { pattern: ['R--- ---. ..R- ----', 'R--- ---. ..5- --R-'], approach: 0.2 },
    guitar: { pattern: ['1..2 ..3. 4..3 ..2.', '..1. 2..3 ..4. ....'], voicing: 'high' },
    keys: { pattern: ['X--- ---- ..x- ----', 'X--- ---x ---- ----'], voicing: 'shell' },
    strings: { pattern: LONG, when: 'chorus' },
    horns: { pattern: ['X--- ---- ---- ----', '..c. ..c. X--- ----'], when: 'big' },
    sparkle: { pattern: ['.... ..3. .... 2...', '1... .... ..2. ....'], when: 'chorus' },
    singers: { pattern: LONG, when: 'big' },
    sounds: {
      drums: 'kit-lofi',
      perc: 'perc',
      bass: 'bass-808',
      guitar: 'gtr-jazz',
      keys: 'rhodes',
      strings: 'pad',
      horns: 'horns',
      sparkle: 'vibes',
      singers: 'choir',
    },
  },
  {
    id: 'dance',
    name: 'Dance',
    blurb: 'Boom, boom, boom! A party beat.',
    tempo: 124,
    swing: 0,
    swingUnit: 8,
    harmony: HARMONY_STYLES.dance,
    drums: {
      verse: { kick: 'X... X... X... X...', clap: '.... X... .... X...', open: '..x. ..x. ..x. ..x.' },
      chorus: {
        kick: 'X... X... X... X...',
        clap: '.... X... .... X...',
        open: '..x. ..x. ..x. ..x.',
        hat: '.o.o .o.o .o.o .o.o',
      },
      soft: { kick: 'X... .... X... ....', hat: '.o.o .o.o .o.o .o.o' },
    },
    fills: 'dance',
    lift: false,
    perc: { tambourine: 'o.x. o.x. o.x. o.x.', shaker: 'xoxo xoxo xoxo xoxo' },
    feel: {},
    loose: 0,
    bass: { pattern: ['..R. ..R. ..R. ..8.', '..R. ..R8 ..R. ..8.'], approach: 0 },
    guitar: { pattern: '..c. c.c. ..c. c.c.', voicing: 'high' },
    keys: { pattern: ['X..x ..x. ..x. ....', 'X..x ..x. x..x ....'], voicing: 'close' },
    strings: { pattern: LONG, when: 'always' },
    horns: { pattern: ['..c. ..c. ..c. ..c.', 'X--- ---- ---- ----'], when: 'big' },
    sparkle: { pattern: ['1.2. 3.2. 1.2. 3.4.', '3.2. 1.2. 3.4. 3.2.'], when: 'chorus' },
    singers: { pattern: LONG, when: 'chorus' },
    sounds: {
      drums: 'kit-machine',
      perc: 'perc',
      bass: 'bass-synth',
      guitar: 'gtr-b',
      keys: 'piano',
      strings: 'pad',
      horns: 'horns',
      sparkle: 'glock',
      singers: 'choir',
    },
  },
  {
    id: 'jazz',
    name: 'Jazz',
    blurb: 'Swingy and smooth. Every note can be cool.',
    tempo: 120,
    swing: 1,
    swingUnit: 8,
    harmony: HARMONY_STYLES.jazz,
    drums: {
      verse: { ride: 'x... x.o. x... x.o.', pedal: '.... x... .... x...', kick: 'g... .... g... ....' },
      chorus: {
        ride: 'X... x.o. X... x.o.',
        pedal: '.... x... .... x...',
        cross: '.... ..g. .... .g..',
        kick: 'g... .... g... ..g.',
      },
      soft: { ride: 'o... o.g. o... o.g.', pedal: '.... o... .... o...' },
    },
    fills: 'jazz',
    lift: false,
    perc: { shaker: 'o.o. o.o. o.o. o.o.' },
    feel: { ride: -4 },
    loose: 7,
    bass: { pattern: 'W--- W--- W--- W---', approach: 1 },
    guitar: { pattern: 'c... c... c... c...', voicing: 'high' },
    keys: {
      pattern: ['X--. ..x- -... ....', '...x --.. ..x- ....', 'X--. .... ..x. ....', '.... ..x- ---- x...'],
      voicing: 'shell',
    },
    strings: { pattern: LONG, when: 'big' },
    horns: { pattern: ['X--- ---- ---- ----', '.... ..c. ..X- ----'], when: 'chorus' },
    sparkle: { pattern: ['X--. ..x- -... ....', '...x --.. ..x- ....'], when: 'chorus' },
    singers: { pattern: LONG, when: 'big' },
    sounds: {
      drums: 'kit-studio',
      perc: 'perc',
      bass: 'bass-upright',
      guitar: 'gtr-jazz',
      keys: 'piano',
      strings: 'strings',
      horns: 'horns',
      sparkle: 'vibes',
      singers: 'choir',
    },
  },
  {
    id: 'country',
    name: 'Country',
    blurb: 'Boom-chick, like riding a horse.',
    tempo: 110,
    swing: 0.1,
    swingUnit: 8,
    harmony: HARMONY_STYLES.country,
    drums: {
      verse: { kick: 'X... .... X... ....', snare: '.... x... .... x...', hat: 'x.o. x.o. x.o. x.o.' },
      chorus: { kick: 'X... ..x. X... ....', snare: '.... X... .... X...', hat: 'x.x. x.x. x.x. x.x.' },
      soft: { kick: 'X... .... X... ....', cross: '.... x... .... x...', hat: 'o.o. o.o. o.o. o.o.' },
    },
    fills: 'rock',
    lift: true,
    perc: { shaker: 'x.o. x.o. x.o. x.o.' },
    feel: {},
    loose: 6,
    bass: { pattern: 'R--- L--- R--- 5---', approach: 0.5 },
    guitar: { pattern: ['X... x.u. x.u. x.u.', 'X... x.ux .ux. x.u.'], voicing: 'open' },
    keys: { pattern: '.... c... .... c...', voicing: 'close' },
    strings: { pattern: LONG, when: 'chorus' },
    horns: { pattern: ['X--- ---- ---- ----', '..c. ..c. X--- ----'], when: 'big' },
    sparkle: { pattern: ['.... ..1- 2--- ....', '..3- 2--- 1--- ....'], when: 'chorus' },
    singers: { pattern: LONG, when: 'big' },
    sounds: {
      drums: 'kit-studio',
      perc: 'perc',
      bass: 'bass-growly',
      guitar: 'gtr-acoustic',
      keys: 'honky',
      strings: 'strings',
      horns: 'horns',
      sparkle: 'harmonica',
      singers: 'aah',
    },
  },
  {
    id: 'ballad',
    name: 'Ballad',
    blurb: 'Slow and dreamy. Take your time.',
    tempo: 72,
    swing: 0,
    swingUnit: 8,
    harmony: HARMONY_STYLES.ballad,
    drums: {
      verse: { kick: 'X... .... ..x. ....', cross: '.... x... .... x...', hat: 'o.o. o.o. o.o. o.o.' },
      chorus: { kick: 'X... .... X.x. ....', snare: '.... x... .... x...', hat: 'x.o. x.o. x.o. x.o.' },
      soft: { kick: 'X... .... .... ....', hat: 'o... o... o... o...' },
    },
    fills: 'soft',
    lift: true,
    perc: { shaker: 'o.o. o.o. o.o. o.o.' },
    feel: { snare: 6 },
    loose: 8,
    bass: { pattern: ['R--- ---- 5--- ----', 'R--- ---- R--- --5-'], approach: 0.4 },
    guitar: { pattern: ['1.3. 4.5. 6.5. 4.3.', '1.3. 4.3. 5.3. 4.3.'], voicing: 'open' },
    keys: { pattern: ['X--- ---- ---- ----', 'X--- ---- x--- ----'], voicing: 'close' },
    strings: { pattern: LONG, when: 'always' },
    horns: { pattern: LONG, when: 'big' },
    sparkle: { pattern: ['1.2. 3... .... ....', '.... .... 3.2. 1...'], when: 'always' },
    singers: { pattern: LONG, when: 'chorus' },
    sounds: {
      drums: 'kit-studio',
      perc: 'perc',
      bass: 'bass-growly',
      guitar: 'gtr-acoustic',
      keys: 'piano',
      strings: 'strings',
      horns: 'horns',
      sparkle: 'vibes',
      singers: 'choir',
    },
  },
];

/** Fills for the last bar of a section (only the second half, except dance builds over the whole bar). */
export const FILLS: Record<FillStyle, DrumLines[]> = {
  rock: [
    { snare: '.... .... x.x. xxxx' },
    { snare: '.... .... x.x. ....', tomHi: '.... .... .... x.x.', tomLo: '.... .... .... .x.X' },
    { kick: '.... .... x... x...', snare: '.... .... ..x. ..x.', tomLo: '.... .... ...x ...X' },
  ],
  soft: [
    { snare: '.... .... .... o.ox' },
    { snare: '.... .... ..o. .oxo' },
    { snare: '.... .... .... o...', tomLo: '.... .... .... ..ox' },
  ],
  jazz: [
    { snare: '.... .... ..o. .ox.', kick: '.... .... .... ...x' },
    { snare: '.... .... o.o. x...', tomLo: '.... .... .... ..o.' },
  ],
  funk: [{ snare: '.... .... .o.x .oxx' }, { snare: '.... .... x..x ..x.', tomLo: '.... .... .... .x.x' }],
  dance: [{ kick: 'X... X... X... X...', snare: 'o.o. o.o. x.x. xxxx' }],
};

/** Drums that keep time through a fill in gentle styles. */
export const TIMEKEEPERS: readonly string[] = ['hat', 'ride', 'pedal', 'shaker', 'open'];

// ---------------------------------------------------------------- playing styles

export interface PlayStyle {
  id: string;
  name: string;
  /** What it does, in a few words a child understands. */
  hint: string;
}

/** Ways each band member can play. "band" is always first: the style's own part. */
export const PLAY_STYLES: Record<Part, readonly PlayStyle[]> = {
  drums: [
    { id: 'band', name: 'Normal', hint: 'The usual beat, with a fill now and then' },
    { id: 'simple', name: 'Simple', hint: 'Just the beat, no fills' },
    { id: 'busy', name: 'Big fills', hint: 'Lots of fills and quiet extra taps' },
  ],
  perc: [
    { id: 'band', name: 'Mix', hint: "The style's own shakers and drums" },
    { id: 'shaker', name: 'Shaker', hint: 'A shaker going all the time' },
    { id: 'tambourine', name: 'Tambourine', hint: 'Jingly tambourine' },
    { id: 'congas', name: 'Congas', hint: 'Hand drums' },
    { id: 'claps', name: 'Claps', hint: 'Clapping and finger snaps' },
  ],
  bass: [
    { id: 'band', name: 'Normal', hint: "The style's own bass line" },
    { id: 'long', name: 'Long notes', hint: 'Long, simple notes' },
    { id: 'bouncy', name: 'Bouncy', hint: 'Jumping up and down an octave' },
    { id: 'walking', name: 'Walking', hint: 'A new note on every beat' },
  ],
  guitar: [
    { id: 'band', name: 'Normal', hint: "The style's own guitar part" },
    { id: 'strum', name: 'Strum', hint: 'Strumming chords' },
    { id: 'pick', name: 'Pick', hint: 'One string at a time' },
    { id: 'chops', name: 'Chops', hint: 'Short, choppy chords on the off-beat' },
  ],
  keys: [
    { id: 'band', name: 'Normal', hint: "The style's own keyboard part" },
    { id: 'chords', name: 'Chords', hint: 'Chords on the beat' },
    { id: 'broken', name: 'Broken chords', hint: 'Chord notes one after another' },
    { id: 'stabs', name: 'Stabs', hint: 'Short, punchy chords' },
    { id: 'long', name: 'Long chords', hint: 'One long chord at a time' },
  ],
  strings: [
    { id: 'band', name: 'Normal', hint: 'Long chords in the big moments' },
    { id: 'long', name: 'Long notes', hint: 'Long chords all the time' },
    { id: 'swell', name: 'Swells', hint: 'Chords that grow slowly' },
    { id: 'pulse', name: 'Pulsing', hint: 'Short, repeated notes' },
  ],
  horns: [
    { id: 'band', name: 'Normal', hint: 'Horn blasts in the big moments' },
    { id: 'stabs', name: 'Stabs', hint: 'Short horn blasts' },
    { id: 'long', name: 'Long notes', hint: 'Long, warm horn chords' },
    { id: 'answer', name: 'Answer me', hint: 'A little tune whenever you stop' },
  ],
  sparkle: [
    { id: 'band', name: 'Normal', hint: 'Sparkly notes in the big moments' },
    { id: 'twinkle', name: 'Twinkle', hint: 'A high note now and then' },
    { id: 'broken', name: 'Broken chords', hint: 'Chord notes one after another' },
    { id: 'answer', name: 'Answer me', hint: 'A little tune whenever you stop' },
  ],
  singers: [
    { id: 'band', name: 'Normal', hint: 'Singing "aah" in the big moments' },
    { id: 'long', name: 'Long aahs', hint: 'Singing "aah" all the time' },
    { id: 'answer', name: 'Answer me', hint: 'Singing back whenever you stop' },
  ],
};

/** Patterns for the playing styles that aren't the style's own. */
export const GENERIC: Partial<Record<Part, Record<string, Patterns>>> = {
  bass: {
    long: ['R--- ---- 5--- ----', 'R--- ---- R--- ----'],
    bouncy: ['R.8. R.8. R.8. R.8.', 'R.8. R.8. 5.8. R.8.'],
    walking: 'W--- W--- W--- W---',
  },
  guitar: {
    strum: ['X... x.u. ..u. x.u.', 'X... x.u. ..u. xuxu'],
    pick: ['1.3. 4.5. 6.5. 4.3.', '1.3. 4.3. 5.3. 4.3.'],
    chops: '..c. ..c. ..c. ..c.',
  },
  keys: {
    chords: ['X--- --x- ---- x---', 'X--- ---- x--- --x-'],
    broken: ['1.2. 3.2. 1.2. 3.4.', '1.2. 3.4. 3.2. 1.2.'],
    stabs: ['..c. ...c ..c. ....', '...c ..c. ...c ..c.'],
    long: LONG,
  },
  strings: { long: LONG, swell: LONG, pulse: 'x.x. x.x. x.x. x.x.' },
  horns: { stabs: ['..c. ...c ..c. ....', 'c... ..c. .... c...'], long: LONG },
  sparkle: { twinkle: TWINKLE, broken: ['1.2. 3.4. 3.2. 1.2.', '1.2. 3.2. 1.2. 3.4.'] },
  singers: { long: LONG },
};

/** Percussion for each percussion playing style. */
export const PERC_LINES: Record<string, DrumLines> = {
  shaker: { shaker: 'x.x. x.x. x.x. x.x.', shakerUp: '.o.o .o.o .o.o .o.o' },
  tambourine: { tambourine: 'o.o. x.o. o.o. x.o.' },
  congas: {
    congaMute: 'x... ...x x... ....',
    conga: '.... ..x. .... ..x.',
    congaHi: '.... x... .... x...',
    congaLo: '.... .... ...x ..x.',
  },
  claps: { clap: '.... X... .... X...', snap: '..x. ..x. ..x. ..x.' },
};

export const STYLE_IDS = STYLES.map((s) => s.id);
export const isStyle = (v: unknown): v is StyleId => STYLE_IDS.includes(v as StyleId);
export function getStyle(id: StyleId): Style {
  return STYLES.find((s) => s.id === id) ?? STYLES[0]!;
}

/** A pattern with the spaces taken out. */
export function steps(pattern: string): string {
  return pattern.replace(/\s+/g, '');
}

export function variants(p: Patterns): string[] {
  return (Array.isArray(p) ? p : [p]).map(steps);
}

export const isPlayStyle = (part: Part, v: unknown): v is string => PLAY_STYLES[part].some((p) => p.id === v);
