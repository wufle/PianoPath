import { Note } from '@tonaljs/tonal';
import { chordIntervals, chordStyle, type ChordId } from './chordName';
import { keyScale, type MusicalKey } from './key';
import { pitchClass } from '../notes';

export type Quality = 'major' | 'minor' | 'diminished' | 'augmented';

/** Harmonic function, used for the progression contour and reasons. */
export type HarmonicFunction = 'home' | 'away' | 'tension';

export function tonicPc(key: MusicalKey): number {
  return Note.chroma(key.tonic) ?? 0;
}

export function scalePcs(key: MusicalKey): number[] {
  return keyScale(key).map((n) => Note.chroma(n) ?? 0);
}

/** Broad quality of a chord type from its 3rd and 5th. */
export function chordQuality(type: string): Quality {
  const ivs = chordIntervals(type);
  const minor3 = ivs.includes('3m');
  if (minor3 && ivs.includes('5d')) return 'diminished';
  if (minor3) return 'minor';
  if (ivs.includes('5A')) return 'augmented';
  return 'major';
}

export function hasSeventh(type: string): boolean {
  return chordIntervals(type).some((iv) => /^7/.test(iv));
}

/** Chord types of each scale degree, as triads and as sevenths. */
const DIATONIC = {
  // Minor uses natural minor with the harmonic-minor V (major, dominant 7th).
  major: { triads: ['M', 'm', 'm', 'M', 'M', 'm', 'dim'], sevenths: ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5'] },
  minor: { triads: ['m', 'dim', 'M', 'm', 'M', 'M', 'M'], sevenths: ['m7', 'm7b5', 'maj7', 'm7', '7', 'maj7', '7'] },
} as const;

/** The chord on scale degree 0–6 of the key. */
export function diatonicChord(key: MusicalKey, degree: number, sevenths: boolean): ChordId {
  const rootPc = scalePcs(key)[degree]!;
  const types = DIATONIC[key.mode][sevenths ? 'sevenths' : 'triads'];
  return { rootPc, type: types[degree]! };
}

/** Scale degree (0–6) of a chord root in the key, or -1 if the root is outside it. */
export function degreeOf(key: MusicalKey, rootPc: number): number {
  return scalePcs(key).indexOf(pitchClass(rootPc));
}

/** True when the chord is (a triad or seventh of) the diatonic chord on its degree. */
export function isDiatonic(key: MusicalKey, id: ChordId): boolean {
  const d = degreeOf(key, id.rootPc);
  if (d < 0) return false;
  const expected = chordQuality(DIATONIC[key.mode].triads[d]!);
  const q = chordQuality(id.type);
  if (q !== expected) return false;
  // A dominant 7th is only diatonic on V (major) or V/VII (minor).
  if (chordStyle(id.type)?.ext.startsWith('7') && q === 'major') return d === 4 || (key.mode === 'minor' && d === 6);
  return true;
}

export function harmonicFunction(key: MusicalKey, id: ChordId): HarmonicFunction {
  const dominantType = chordQuality(id.type) === 'major' && hasSeventh(id.type) && !id.type.startsWith('maj');
  // Secondary dominants (A7 in C) and other out-of-key dominant chords add tension.
  if (dominantType && !isDiatonic(key, id)) return 'tension';
  const d = degreeOf(key, id.rootPc);
  // Same degrees in both modes: I iii vi / i III VI are tonic, ii IV subdominant, V vii dominant.
  if (d === 0 || d === 2 || d === 5) return 'home';
  if (d === 4 || d === 6) return 'tension';
  return 'away';
}

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** Roman numeral base for each semitone above the tonic. */
const MAJOR_DEGREE_NAMES = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];
const MINOR_DEGREE_NAMES = ['I', '♭II', 'II', 'III', '♯III', 'IV', '♯IV', 'V', 'VI', '♯VI', 'VII', '♯VII'];

/** Roman numeral of a chord in a key, e.g. "V7", "IVmaj7", "vi7", "♭VII", "viiø7". */
export function romanNumeral(key: MusicalKey, id: ChordId): string {
  const semis = pitchClass(id.rootPc - tonicPc(key));
  const base = (key.mode === 'major' ? MAJOR_DEGREE_NAMES : MINOR_DEGREE_NAMES)[semis]!;
  const q = chordQuality(id.type);
  const numeral = q === 'minor' || q === 'diminished' ? base.toLowerCase() : base;
  return numeral + romanSuffix(id.type);
}

function romanSuffix(type: string): string {
  const style = chordStyle(type);
  if (!style) return '';
  switch (style.ext) {
    case 'dim':
      return '°';
    case 'dim7':
      return '°7';
    case 'aug':
      return '+';
    case '7♭5':
      return style.quality === 'm' ? 'ø7' : '7♭5';
    default:
      return style.ext;
  }
}

/** Plain numeral for a degree (0–6), cased by the key's own chord on that degree. */
export function degreeNumeral(key: MusicalKey, degree: number): string {
  const q = chordQuality(DIATONIC[key.mode].triads[degree]!);
  const n = NUMERALS[degree]!;
  return q === 'minor' || q === 'diminished' ? n.toLowerCase() : n;
}
