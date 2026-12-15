/**
 * Jam band styles. Plain data: tempo, feel, chord progressions, and what each
 * band member plays, written as 16-step patterns (one bar of 16th notes;
 * spaces are only for reading).
 *
 * Drums: X loud, x normal, o soft, g ghost, . rest.
 * Bass: R root, 3 third, 5 fifth, 6 sixth, 7 seventh, 8 octave, L fifth below,
 *       a = a step into the next chord, W = walking bass (works out its own
 *       line), - hold, . rest.
 * Chords: X / x strum, u up-strum, c short chop, r root + fifth, p root + sixth,
 *       1–6 one note of the chord (low to high, left ringing), - hold, . rest.
 * A part can have several patterns; the band picks one per bar for variety.
 */

export type Instrument = 'drums' | 'bass' | 'guitar' | 'keys' | 'strings';
export const INSTRUMENTS: Instrument[] = ['drums', 'bass', 'guitar', 'keys', 'strings'];

export type DrumKind =
  | 'kick'
  | 'snare'
  | 'rimshot'
  | 'cross'
  | 'clap'
  | 'hat'
  | 'open'
  | 'pedal'
  | 'ride'
  | 'bell'
  | 'crash'
  | 'shaker'
  | 'tomHi'
  | 'tomLo';
export type DrumLines = Partial<Record<DrumKind, string>>;
/** Recorded acoustic kit, the same kit through a lo-fi mic, or a drum machine. */
export type Kit = 'acoustic' | 'lofi' | 'electronic';
export type FillStyle = 'rock' | 'soft' | 'jazz' | 'funk' | 'dance';

export type BassSound = 'finger' | 'upright' | 'synth' | 'sub';
export type GuitarSound = 'clean' | 'acoustic' | 'crunch' | 'drive' | 'jazz';
export type KeysSound = 'piano' | 'epiano' | 'organ' | 'synth';
export type StringsSound = 'strings' | 'pad';
export type GuitarVoicing = 'open' | 'power' | 'high';
export type KeysVoicing = 'close' | 'shell';

export type GenreId = 'pop' | 'rock' | 'blues' | 'funk' | 'reggae' | 'hiphop' | 'dance' | 'jazz' | 'country' | 'ballad';

type Patterns = string | string[];

export interface Genre {
  id: GenreId;
  name: string;
  /** One short line a child understands. */
  blurb: string;
  /** Beats per minute. */
  tempo: number;
  /** 0 = straight, 1 = full triplet swing. */
  swing: number;
  /** Which notes swing: off-beat eighths (8) or off-beat sixteenths (16). */
  swingUnit: 8 | 16;
  /** Progressions for major and minor keys; sections take turns. */
  major: string[];
  minor: string[];
  kit: Kit;
  /** Grooves for the verse, the chorus (and big moments), and quiet moments. */
  drums: { verse: DrumLines; chorus: DrumLines; soft: DrumLines };
  fills: FillStyle;
  /** Add an open hi-hat at the end of some bars. */
  lift: boolean;
  /** Timing feel in milliseconds (+ = behind the beat), per drum or part. */
  feel: Partial<Record<DrumKind | 'bass' | 'chords', number>>;
  /** How loosely the band plays, in milliseconds of random timing. */
  loose: number;
  /** Bass: chance of walking into the next chord with a passing note. */
  bass: { pattern: Patterns; sound: BassSound; approach: number };
  guitar: { pattern: Patterns; sound: GuitarSound; voicing: GuitarVoicing };
  keys: { pattern: Patterns; sound: KeysSound; voicing: KeysVoicing };
  strings: { pattern: Patterns; sound: StringsSound };
  /** Organ drawbars (nine digits 0–8, 16' to 1') when the keys are an organ. */
  organ?: string;
}

export const GENRES: Genre[] = [
  {
    id: 'pop',
    name: 'Pop',
    blurb: 'Bright and bouncy, like the radio.',
    tempo: 100,
    swing: 0,
    swingUnit: 8,
    major: ['I | V | vi | IV', 'vi | IV | I | V', 'I | vi | IV | V'],
    minor: ['i | bVI | bIII | bVII', 'i | iv | bVI | V'],
    kit: 'acoustic',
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
    feel: { snare: 4 },
    loose: 6,
    bass: { pattern: ['R--R --R- R--R --5-', 'R--R --8- R--. 5-R-'], sound: 'finger', approach: 0.5 },
    guitar: { pattern: ['X... x.u. ..u. x.u.', 'X... x.u. ..u. xuxu'], sound: 'clean', voicing: 'open' },
    keys: { pattern: ['X--- ---- x--- ----', 'X--- --x- ---- x---'], sound: 'epiano', voicing: 'close' },
    strings: { pattern: 'X--- ---- ---- ----', sound: 'strings' },
  },
  {
    id: 'rock',
    name: 'Rock',
    blurb: 'Loud guitars and big drums.',
    tempo: 120,
    swing: 0,
    swingUnit: 8,
    major: ['I | IV | V | IV', 'I | bVII | IV | I', 'I | V | IV | IV'],
    minor: ['i | bVII | bVI | bVII', 'i | iv | bVII | i'],
    kit: 'acoustic',
    drums: {
      verse: { kick: 'X.x. ..x. X.x. ....', rimshot: '.... X... .... X...', hat: 'x.x. x.x. x.x. x.x.' },
      chorus: { kick: 'X.x. ..x. X.x. ..x.', rimshot: '.... X... .... X...', ride: 'x.x. x.x. x.x. x.x.' },
      soft: { kick: 'X... .... X... ....', snare: '.... x... .... x...', hat: 'x.o. x.o. x.o. x.o.' },
    },
    fills: 'rock',
    lift: true,
    feel: {},
    loose: 5,
    bass: { pattern: ['R.R. R.R. R.R. R.R.', 'R.R. R.R. R.R. 5.8.'], sound: 'finger', approach: 0.4 },
    guitar: { pattern: ['X-c- c-c- X-c- x-x-', 'X-c- c-c- X--- x-x-'], sound: 'drive', voicing: 'power' },
    keys: { pattern: 'X--- ---- ---- ----', sound: 'organ', voicing: 'close' },
    strings: { pattern: 'X--- ---- ---- ----', sound: 'strings' },
    organ: '888000000',
  },
  {
    id: 'blues',
    name: 'Blues',
    blurb: 'A lazy, swinging shuffle. Try the black keys!',
    tempo: 92,
    swing: 1,
    swingUnit: 8,
    major: ['I7 | IV7 | I7 | I7 | IV7 | IV7 | I7 | I7 | V7 | IV7 | I7 | V7'],
    minor: ['i7 | iv7 | i7 | i7 | iv7 | iv7 | i7 | i7 | bVI7 | V7 | i7 | V7'],
    kit: 'acoustic',
    drums: {
      verse: { kick: 'X... .... X... ....', snare: '.... X... .... X...', hat: 'x.x. x.x. x.x. x.x.' },
      chorus: { kick: 'X... ..x. X... ..x.', snare: '.... X... .... X...', ride: 'x.x. x.x. x.x. x.x.' },
      soft: { kick: 'X... .... X... ....', cross: '.... x... .... x...', hat: 'o.o. o.o. o.o. o.o.' },
    },
    fills: 'soft',
    lift: false,
    feel: { snare: 6 },
    loose: 8,
    bass: { pattern: 'R-3- 5-6- 8-6- 5-3-', sound: 'finger', approach: 0 },
    guitar: { pattern: 'r-p- r-p- r-p- r-p-', sound: 'crunch', voicing: 'open' },
    keys: { pattern: ['..x. ..x. ..x. ..x.', 'X-.. ..x. ..x. ..x.'], sound: 'piano', voicing: 'close' },
    strings: { pattern: 'X--- ---- ---- ----', sound: 'pad' },
  },
  {
    id: 'funk',
    name: 'Funk',
    blurb: 'Choppy and groovy. Makes you want to dance.',
    tempo: 104,
    swing: 0.2,
    swingUnit: 16,
    major: ['I7 | I7 | IV7 | IV7', 'I7 | IV7 | I7 | V7'],
    minor: ['i7 | i7 | IV7 | IV7', 'i7 | iv7 | i7 | bVII7'],
    kit: 'acoustic',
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
    feel: { snare: 3, hat: -2 },
    loose: 4,
    bass: { pattern: ['R..R ..8. .R.. 7.5.', 'R..R ..8. .R.. 5.8.'], sound: 'finger', approach: 0.3 },
    guitar: { pattern: ['..c. c.c. ..c. c.cc', '.cc. c.c. .cc. c.c.'], sound: 'clean', voicing: 'high' },
    keys: { pattern: ['...x ..x. .... x...', 'X... ..x. ...x ..x.'], sound: 'epiano', voicing: 'close' },
    strings: { pattern: 'X--- ---- ---- ----', sound: 'pad' },
  },
  {
    id: 'reggae',
    name: 'Reggae',
    blurb: 'Relaxed and sunny, with off-beat chops.',
    tempo: 78,
    swing: 0.15,
    swingUnit: 8,
    major: ['I | IV | I | V', 'I | V | vi | IV', 'I | I | IV | IV'],
    minor: ['i | iv | i | iv', 'i | bVII | bVI | bVII'],
    kit: 'acoustic',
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
    feel: { cross: 10, snare: 10, chords: 6 },
    loose: 7,
    bass: { pattern: ['R--. ..5. R-.. 3.5.', 'R--. ..8. 7-.. 5.3.'], sound: 'finger', approach: 0.3 },
    guitar: { pattern: '.... c... .... c...', sound: 'clean', voicing: 'high' },
    keys: { pattern: '..c. ..c. ..c. ..c.', sound: 'organ', voicing: 'close' },
    strings: { pattern: 'X--- ---- ---- ----', sound: 'pad' },
    organ: '008806000',
  },
  {
    id: 'hiphop',
    name: 'Hip-hop',
    blurb: 'Chilled beats with a deep bass.',
    tempo: 88,
    swing: 0.5,
    swingUnit: 16,
    major: ['Imaj7 | vi7 | ii7 | V7', 'IVmaj7 | iii7 | vi7 | vi7'],
    minor: ['i7 | iv7 | bVImaj7 | V7', 'i7 | i7 | iv7 | iv7'],
    kit: 'lofi',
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
    feel: { snare: 16, cross: 16, hat: 6, chords: 10 },
    loose: 8,
    bass: { pattern: ['R--- ---. ..R- ----', 'R--- ---. ..5- --R-'], sound: 'sub', approach: 0.2 },
    guitar: { pattern: ['1..2 ..3. 4..3 ..2.', '..1. 2..3 ..4. ....'], sound: 'jazz', voicing: 'high' },
    keys: { pattern: ['X--- ---- ..x- ----', 'X--- ---x ---- ----'], sound: 'epiano', voicing: 'shell' },
    strings: { pattern: 'X--- ---- ---- ----', sound: 'pad' },
  },
  {
    id: 'dance',
    name: 'Dance',
    blurb: 'Boom, boom, boom! A party beat.',
    tempo: 124,
    swing: 0,
    swingUnit: 8,
    major: ['vi | IV | I | V', 'I | V | vi | IV'],
    minor: ['i | bVI | bIII | bVII', 'i | bVII | bVI | bVII'],
    kit: 'electronic',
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
    feel: {},
    loose: 0,
    bass: { pattern: ['..R. ..R. ..R. ..8.', '..R. ..R8 ..R. ..8.'], sound: 'synth', approach: 0 },
    guitar: { pattern: '..c. c.c. ..c. c.c.', sound: 'clean', voicing: 'high' },
    keys: { pattern: ['1.2. 3.2. 1.2. 3.4.', '3.2. 1.2. 3.4. 3.2.'], sound: 'synth', voicing: 'close' },
    strings: { pattern: 'X--- ---- ---- ----', sound: 'pad' },
  },
  {
    id: 'jazz',
    name: 'Jazz',
    blurb: 'Swingy and smooth. Every note can be cool.',
    tempo: 120,
    swing: 1,
    swingUnit: 8,
    major: ['ii7 | V7 | Imaj7 | Imaj7', 'Imaj7 | vi7 | ii7 | V7'],
    minor: ['iiø | V7 | i7 | i7', 'i7 | iv7 | iiø V7 | i7'],
    kit: 'acoustic',
    drums: {
      verse: { ride: 'x... x.o. x... x.o.', pedal: '.... x... .... x...', kick: 'g... .... g... ....' },
      chorus: {
        ride: 'X... x.o. X... x.o.',
        pedal: '.... x... .... x...',
        snare: '.... ..g. .... .g..',
        kick: 'g... .... g... ..g.',
      },
      soft: { ride: 'o... o.g. o... o.g.', pedal: '.... o... .... o...' },
    },
    fills: 'jazz',
    lift: false,
    feel: { ride: -4 },
    loose: 7,
    bass: { pattern: 'W--- W--- W--- W---', sound: 'upright', approach: 1 },
    guitar: { pattern: 'c... c... c... c...', sound: 'jazz', voicing: 'high' },
    keys: {
      pattern: ['X--. ..x- -... ....', '...x --.. ..x- ....', 'X--. .... ..x. ....', '.... ..x- ---- x...'],
      sound: 'piano',
      voicing: 'shell',
    },
    strings: { pattern: 'X--- ---- ---- ----', sound: 'strings' },
  },
  {
    id: 'country',
    name: 'Country',
    blurb: 'Boom-chick, like riding a horse.',
    tempo: 110,
    swing: 0.1,
    swingUnit: 8,
    major: ['I | I | IV | IV | V | V | I | I', 'I | IV | I | V'],
    minor: ['i | bVII | bVI | V', 'i | iv | i | V'],
    kit: 'acoustic',
    drums: {
      verse: { kick: 'X... .... X... ....', snare: '.... x... .... x...', hat: 'x.o. x.o. x.o. x.o.' },
      chorus: { kick: 'X... ..x. X... ....', snare: '.... X... .... X...', hat: 'x.x. x.x. x.x. x.x.' },
      soft: { kick: 'X... .... X... ....', cross: '.... x... .... x...', shaker: 'x.o. x.o. x.o. x.o.' },
    },
    fills: 'rock',
    lift: true,
    feel: {},
    loose: 6,
    bass: { pattern: 'R--- L--- R--- 5---', sound: 'finger', approach: 0.5 },
    guitar: { pattern: ['X... x.u. x.u. x.u.', 'X... x.ux .ux. x.u.'], sound: 'acoustic', voicing: 'open' },
    keys: { pattern: '.... c... .... c...', sound: 'piano', voicing: 'close' },
    strings: { pattern: 'X--- ---- ---- ----', sound: 'strings' },
  },
  {
    id: 'ballad',
    name: 'Ballad',
    blurb: 'Slow and dreamy. Take your time.',
    tempo: 72,
    swing: 0,
    swingUnit: 8,
    major: ['I | V | vi | IV', 'I | IV | vi | V', 'vi | IV | I | V'],
    minor: ['i | bVI | bIII | bVII', 'i | bVII | bVI | V'],
    kit: 'acoustic',
    drums: {
      verse: { kick: 'X... .... ..x. ....', cross: '.... x... .... x...', hat: 'o.o. o.o. o.o. o.o.' },
      chorus: { kick: 'X... .... X.x. ....', snare: '.... x... .... x...', hat: 'x.o. x.o. x.o. x.o.' },
      soft: { kick: 'X... .... .... ....', shaker: 'o.o. o.o. o.o. o.o.' },
    },
    fills: 'soft',
    lift: true,
    feel: { snare: 6 },
    loose: 8,
    bass: { pattern: ['R--- ---- 5--- ----', 'R--- ---- R--- --5-'], sound: 'finger', approach: 0.4 },
    guitar: { pattern: ['1.3. 4.5. 6.5. 4.3.', '1.3. 4.3. 5.3. 4.3.'], sound: 'acoustic', voicing: 'open' },
    keys: { pattern: ['X--- ---- ---- ----', 'X--- ---- x--- ----'], sound: 'epiano', voicing: 'close' },
    strings: { pattern: 'X--- ---- ---- ----', sound: 'strings' },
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
export const TIMEKEEPERS: DrumKind[] = ['hat', 'ride', 'pedal', 'shaker', 'open'];

export const GENRE_IDS = GENRES.map((g) => g.id);
export const isGenreId = (v: unknown): v is GenreId => GENRE_IDS.includes(v as GenreId);
export function getGenre(id: GenreId): Genre {
  return GENRES.find((g) => g.id === id) ?? GENRES[0]!;
}

/** A pattern with the spaces taken out. */
export function steps(pattern: string): string {
  return pattern.replace(/\s+/g, '');
}

export function variants(p: string | string[]): string[] {
  return (Array.isArray(p) ? p : [p]).map(steps);
}
