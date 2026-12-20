import type { ChordId } from './chordName';
import type { MusicalKey } from './key';
import { pitchClass } from '../notes';

/** The tags a suggestion can carry (kept here so styles can weight them). */
export type SuggestionTag = 'strong' | 'in key' | 'fifth move' | 'tension' | 'colour' | 'smooth';

export type StyleId = 'pop' | 'bright' | 'moody' | 'cinematic' | 'jazz' | 'blues';

export interface StyleExtra {
  id: ChordId;
  tag: SuggestionTag;
  points: number;
  reason: string;
  roman?: string;
}

export interface StyleContext {
  key: MusicalKey;
  tonic: number;
  /** Scale degree (0–6) of the current chord, or -1 if it's outside the key. */
  fromDegree: number;
  sevenths: boolean;
}

export interface StyleProfile {
  id: StyleId;
  label: string;
  /** One line shown under the picker. */
  blurb: string;
  /** Multiplier per tag. */
  weights: Record<SuggestionTag, number>;
  /** Multiplier for minor (and diminished) or major suggestions. */
  minorBias: number;
  majorBias: number;
  /** "sevenths": always suggest 7th chords. "blues": I, IV and V become dominant 7ths. */
  flavour: 'match' | 'sevenths' | 'blues';
  /** Overrides for the move table, as "from>to" degree pairs (major keys). */
  moves?: Record<string, number>;
  /** How many of each tag may appear. */
  caps: Partial<Record<SuggestionTag, number>>;
  /** Tags that always get at least one slot when any chord carries them. */
  ensure: SuggestionTag[];
  extras?: (ctx: StyleContext) => StyleExtra[];
}

const BASE_WEIGHTS: Record<SuggestionTag, number> = {
  strong: 1,
  'in key': 1,
  'fifth move': 1,
  tension: 1,
  colour: 1,
  smooth: 1,
};

const BASE_CAPS: Partial<Record<SuggestionTag, number>> = { tension: 2, colour: 2, 'fifth move': 1 };

export const STYLES: Record<StyleId, StyleProfile> = {
  pop: {
    id: 'pop',
    label: 'Pop',
    blurb: 'Balanced, familiar moves that work in most songs.',
    weights: BASE_WEIGHTS,
    minorBias: 1,
    majorBias: 1,
    flavour: 'match',
    caps: BASE_CAPS,
    ensure: ['tension', 'colour'],
  },
  bright: {
    id: 'bright',
    label: 'Bright',
    blurb: 'Happy and uplifting: major chords, strong resolutions, little darkness.',
    weights: { ...BASE_WEIGHTS, colour: 0.5, tension: 0.8, strong: 1.1 },
    minorBias: 0.65,
    majorBias: 1.2,
    flavour: 'match',
    caps: { tension: 1, colour: 1, 'fifth move': 1 },
    ensure: ['tension', 'colour'],
    extras: ({ tonic, sevenths }) => [
      {
        id: { rootPc: pitchClass(tonic + 2), type: sevenths ? '7' : 'M' },
        tag: 'colour',
        points: 0.7,
        reason: 'Major two, a sunny lift that leans toward the five',
      },
    ],
  },
  moody: {
    id: 'moody',
    label: 'Moody',
    blurb: 'Sad and introspective: minor chords and darker borrowed colours.',
    weights: { ...BASE_WEIGHTS, colour: 1.25, smooth: 1.15, strong: 0.95 },
    minorBias: 1.3,
    majorBias: 0.8,
    flavour: 'match',
    caps: { tension: 1, colour: 3, 'fifth move': 1 },
    ensure: ['colour'],
  },
  cinematic: {
    id: 'cinematic',
    label: 'Cinematic',
    blurb: 'Big and emotional: borrowed chords and dramatic chromatic shifts.',
    weights: { ...BASE_WEIGHTS, colour: 1.6, smooth: 1.2, tension: 0.7, strong: 0.85 },
    minorBias: 1,
    majorBias: 1.1,
    flavour: 'match',
    caps: { tension: 1, colour: 3, 'fifth move': 1 },
    ensure: ['colour'],
    extras: ({ key, tonic, sevenths }) =>
      key.mode === 'major'
        ? [
            {
              id: { rootPc: pitchClass(tonic + 4), type: sevenths ? 'maj7' : 'M' },
              tag: 'colour',
              points: 0.45,
              reason: 'Chromatic mediant, a dramatic, heroic lift',
            },
            {
              id: { rootPc: pitchClass(tonic + 8), type: sevenths ? 'maj7' : 'M' },
              tag: 'colour',
              points: 0.5,
              reason: 'The epic ♭VI, the classic film-score swell',
            },
          ]
        : [
            {
              id: { rootPc: pitchClass(tonic + 1), type: sevenths ? 'maj7' : 'M' },
              tag: 'colour',
              points: 0.4,
              reason: 'Neapolitan ♭II, dark and dramatic',
            },
          ],
  },
  jazz: {
    id: 'jazz',
    label: 'Jazz',
    blurb: 'Seventh chords, ii–V–I motion, dominants and substitutions.',
    weights: { ...BASE_WEIGHTS, tension: 1.4, 'fifth move': 1.4, 'in key': 0.85 },
    minorBias: 1,
    majorBias: 1,
    flavour: 'sevenths',
    caps: { tension: 3, colour: 2, 'fifth move': 2 },
    ensure: ['tension'],
    extras: ({ tonic, fromDegree }) => [
      {
        id: { rootPc: pitchClass(tonic + 1), type: '7' },
        tag: 'tension',
        points: fromDegree === 1 || fromDegree === 4 ? 0.7 : 0.35,
        reason: 'Tritone sub for the V7, slides down a half step home',
        roman: '♭II7 (sub V)',
      },
      {
        id: { rootPc: pitchClass(tonic + 10), type: '7' },
        tag: 'colour',
        points: fromDegree === 3 ? 0.55 : 0.35,
        reason: 'Backdoor dominant, a smooth sideways route home',
      },
    ],
  },
  blues: {
    id: 'blues',
    label: 'Blues',
    blurb: 'Dominant sevenths on I, IV and V, with gritty rock borrowings.',
    weights: { ...BASE_WEIGHTS, colour: 1.3, tension: 0.8, 'fifth move': 0.8 },
    minorBias: 0.9,
    majorBias: 1.1,
    flavour: 'blues',
    moves: { '0>3': 0.95, '3>0': 0.9, '4>3': 0.85, '0>4': 0.75, '3>4': 0.8, '4>0': 0.9 },
    caps: { tension: 1, colour: 3, 'fifth move': 1 },
    ensure: ['colour'],
    extras: ({ key, tonic, sevenths }) =>
      key.mode === 'major'
        ? [
            {
              id: { rootPc: pitchClass(tonic + 10), type: sevenths ? '7' : 'M' },
              tag: 'colour',
              points: 0.55,
              reason: 'The ♭VII, a classic rock lift',
            },
            {
              id: { rootPc: pitchClass(tonic + 3), type: sevenths ? '7' : 'M' },
              tag: 'colour',
              points: 0.45,
              reason: 'The blues ♭III, gritty and raw',
            },
          ]
        : [],
  },
};

export const STYLE_IDS = Object.keys(STYLES) as StyleId[];

export function isStyleId(v: unknown): v is StyleId {
  return typeof v === 'string' && v in STYLES;
}
