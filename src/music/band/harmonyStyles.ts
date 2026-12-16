/**
 * How each band style thinks about chords: which chords it likes, how long it
 * stays on one, whether it adds sevenths, and the chord patterns it plays when
 * the band picks the chords. Plain data.
 *
 * Roman numerals: upper case major, lower case minor, "b" for flat steps.
 */

export type StyleId = 'pop' | 'rock' | 'blues' | 'funk' | 'reggae' | 'hiphop' | 'dance' | 'jazz' | 'country' | 'ballad';

/** Sevenths added to chords once the band is sure of them. */
export type Colour = 'plain' | 'blues' | 'jazz' | 'soul';

export interface HarmonyStyle {
  id: StyleId;
  /** Chords the band picks from when following, in major and minor keys. */
  major: string[];
  minor: string[];
  /** Extra liking for staying on the same chord (styles that vamp stay longer). */
  stay: number;
  colour: Colour;
  /** Chord patterns when the band picks the chords; sections take turns. */
  progressions: { major: string[]; minor: string[] };
}

const POP_MAJOR = ['I', 'ii', 'iii', 'IV', 'V', 'vi'];
const POP_MINOR = ['i', 'iv', 'v', 'V', 'bIII', 'bVI', 'bVII'];

export const HARMONY_STYLES: Record<StyleId, HarmonyStyle> = {
  pop: {
    id: 'pop',
    major: POP_MAJOR,
    minor: POP_MINOR,
    stay: 0,
    colour: 'plain',
    progressions: {
      major: ['I | V | vi | IV', 'vi | IV | I | V', 'I | vi | IV | V'],
      minor: ['i | bVI | bIII | bVII', 'i | iv | bVI | V'],
    },
  },
  rock: {
    id: 'rock',
    major: ['I', 'IV', 'V', 'vi', 'bVII', 'ii'],
    minor: ['i', 'iv', 'v', 'bIII', 'bVI', 'bVII'],
    stay: 0.1,
    colour: 'plain',
    progressions: {
      major: ['I | IV | V | IV', 'I | bVII | IV | I', 'I | V | IV | IV'],
      minor: ['i | bVII | bVI | bVII', 'i | iv | bVII | i'],
    },
  },
  blues: {
    id: 'blues',
    major: ['I', 'IV', 'V'],
    minor: ['i', 'iv', 'v', 'bVI'],
    stay: 0.35,
    colour: 'blues',
    progressions: {
      major: ['I7 | IV7 | I7 | I7 | IV7 | IV7 | I7 | I7 | V7 | IV7 | I7 | V7'],
      minor: ['i7 | iv7 | i7 | i7 | iv7 | iv7 | i7 | i7 | bVI7 | V7 | i7 | V7'],
    },
  },
  funk: {
    id: 'funk',
    major: ['I', 'IV', 'ii', 'V'],
    minor: ['i', 'iv', 'bVII', 'bIII'],
    stay: 0.5,
    colour: 'soul',
    progressions: {
      major: ['I7 | I7 | IV7 | IV7', 'I7 | IV7 | I7 | V7'],
      minor: ['i7 | i7 | IV7 | IV7', 'i7 | iv7 | i7 | bVII7'],
    },
  },
  reggae: {
    id: 'reggae',
    major: ['I', 'IV', 'V', 'vi', 'ii'],
    minor: ['i', 'iv', 'bVII', 'bVI', 'v'],
    stay: 0.15,
    colour: 'plain',
    progressions: {
      major: ['I | IV | I | V', 'I | V | vi | IV', 'I | I | IV | IV'],
      minor: ['i | iv | i | iv', 'i | bVII | bVI | bVII'],
    },
  },
  hiphop: {
    id: 'hiphop',
    major: ['I', 'ii', 'iii', 'IV', 'V', 'vi'],
    minor: ['i', 'iv', 'v', 'bVI', 'bIII', 'bVII'],
    stay: 0.3,
    colour: 'jazz',
    progressions: {
      major: ['Imaj7 | vi7 | ii7 | V7', 'IVmaj7 | iii7 | vi7 | vi7'],
      minor: ['i7 | iv7 | bVImaj7 | V7', 'i7 | i7 | iv7 | iv7'],
    },
  },
  dance: {
    id: 'dance',
    major: POP_MAJOR,
    minor: POP_MINOR,
    stay: 0.05,
    colour: 'plain',
    progressions: {
      major: ['vi | IV | I | V', 'I | V | vi | IV'],
      minor: ['i | bVI | bIII | bVII', 'i | bVII | bVI | bVII'],
    },
  },
  jazz: {
    id: 'jazz',
    major: ['I', 'ii', 'iii', 'IV', 'V', 'vi'],
    minor: ['i', 'iv', 'V', 'bVI', 'bIII'],
    stay: 0,
    colour: 'jazz',
    progressions: {
      major: ['ii7 | V7 | Imaj7 | Imaj7', 'Imaj7 | vi7 | ii7 | V7'],
      minor: ['iiø | V7 | i7 | i7', 'i7 | iv7 | iiø V7 | i7'],
    },
  },
  country: {
    id: 'country',
    major: ['I', 'IV', 'V', 'ii', 'vi'],
    minor: ['i', 'iv', 'V', 'bVI', 'bVII'],
    stay: 0.2,
    colour: 'plain',
    progressions: {
      major: ['I | I | IV | IV | V | V | I | I', 'I | IV | I | V'],
      minor: ['i | bVII | bVI | V', 'i | iv | i | V'],
    },
  },
  ballad: {
    id: 'ballad',
    major: POP_MAJOR,
    minor: POP_MINOR,
    stay: 0.1,
    colour: 'plain',
    progressions: {
      major: ['I | V | vi | IV', 'I | IV | vi | V', 'vi | IV | I | V'],
      minor: ['i | bVI | bIII | bVII', 'i | bVII | bVI | V'],
    },
  },
};

export const STYLE_IDS = Object.keys(HARMONY_STYLES) as StyleId[];
export const isStyleId = (v: unknown): v is StyleId => STYLE_IDS.includes(v as StyleId);

/**
 * How naturally one chord leads to another (0–1), by Roman numeral, ignoring
 * sevenths. The habits of most Western songs: the dominant goes home, ii goes
 * to V, IV goes home or to V, vi to IV or ii. Missing moves are unusual.
 */
export const MAJOR_MOVES: Record<string, Record<string, number>> = {
  I: { I: 0.6, IV: 0.9, V: 0.9, vi: 0.7, ii: 0.5, iii: 0.2, bVII: 0.4 },
  ii: { ii: 0.4, V: 1, IV: 0.4, I: 0.3, vi: 0.2, iii: 0.2 },
  iii: { iii: 0.3, vi: 0.8, IV: 0.6, ii: 0.3, I: 0.3 },
  IV: { IV: 0.6, I: 0.9, V: 0.9, ii: 0.4, vi: 0.5, iii: 0.2, bVII: 0.3 },
  V: { V: 0.5, I: 1, vi: 0.6, IV: 0.5, iii: 0.2, ii: 0.2 },
  vi: { vi: 0.5, IV: 0.9, ii: 0.7, V: 0.6, I: 0.4, iii: 0.3 },
  bVII: { bVII: 0.4, I: 0.9, IV: 0.6, V: 0.2 },
};

export const MINOR_MOVES: Record<string, Record<string, number>> = {
  i: { i: 0.6, iv: 0.8, V: 0.8, v: 0.5, bVI: 0.7, bVII: 0.7, bIII: 0.5 },
  iv: { iv: 0.5, i: 0.7, V: 0.9, v: 0.5, bVII: 0.6, bVI: 0.4, bIII: 0.3 },
  v: { v: 0.4, i: 0.8, bVI: 0.6, iv: 0.5, bVII: 0.4 },
  V: { V: 0.5, i: 1, bVI: 0.5, iv: 0.3 },
  bIII: { bIII: 0.4, bVI: 0.6, iv: 0.5, bVII: 0.6, i: 0.4 },
  bVI: { bVI: 0.5, bVII: 0.8, V: 0.6, iv: 0.5, bIII: 0.4, i: 0.4 },
  bVII: { bVII: 0.4, i: 0.8, bIII: 0.6, bVI: 0.4, iv: 0.3, V: 0.2 },
};
