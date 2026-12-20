import { ChordType, Interval, Note } from '@tonaljs/tonal';
import { prettyAccidentals, spellPitchClass, type MusicalKey } from './key';
import { pitchClass } from '../notes';

/** How a chord type is written and spoken. Keyed by Tonal's primary alias. */
interface TypeStyle {
  /** "m" for minor-family chords, set at normal size after the root. */
  quality: '' | 'm';
  /** Raised extension text, lead-sheet style. */
  ext: string;
  /** Spoken name, e.g. "major seventh". */
  name: string;
  /** Familiar chord types rank above exotic readings of the same notes. */
  common: boolean;
}

const STYLES: Record<string, TypeStyle> = {
  M: { quality: '', ext: '', name: 'major', common: true },
  m: { quality: 'm', ext: '', name: 'minor', common: true },
  dim: { quality: '', ext: 'dim', name: 'diminished', common: true },
  aug: { quality: '', ext: 'aug', name: 'augmented', common: true },
  sus4: { quality: '', ext: 'sus4', name: 'suspended fourth', common: true },
  sus2: { quality: '', ext: 'sus2', name: 'suspended second', common: true },
  '5': { quality: '', ext: '5', name: 'power chord', common: true },
  '6': { quality: '', ext: '6', name: 'sixth', common: true },
  m6: { quality: 'm', ext: '6', name: 'minor sixth', common: true },
  maj7: { quality: '', ext: 'maj7', name: 'major seventh', common: true },
  '7': { quality: '', ext: '7', name: 'dominant seventh', common: true },
  '7no5': { quality: '', ext: '7', name: 'dominant seventh', common: true },
  m7: { quality: 'm', ext: '7', name: 'minor seventh', common: true },
  m7b5: { quality: 'm', ext: '7♭5', name: 'half-diminished seventh', common: true },
  dim7: { quality: '', ext: 'dim7', name: 'diminished seventh', common: true },
  'm/ma7': { quality: 'm', ext: 'maj7', name: 'minor-major seventh', common: true },
  '7sus4': { quality: '', ext: '7sus4', name: 'seventh suspended fourth', common: true },
  Madd9: { quality: '', ext: 'add9', name: 'added ninth', common: true },
  madd9: { quality: 'm', ext: 'add9', name: 'minor added ninth', common: true },
  '6add9': { quality: '', ext: '6/9', name: 'six-nine', common: true },
  m69: { quality: 'm', ext: '6/9', name: 'minor six-nine', common: true },
  maj9: { quality: '', ext: 'maj9', name: 'major ninth', common: true },
  '9': { quality: '', ext: '9', name: 'dominant ninth', common: true },
  '9no5': { quality: '', ext: '9', name: 'dominant ninth', common: true },
  m9: { quality: 'm', ext: '9', name: 'minor ninth', common: true },
  '9sus4': { quality: '', ext: '9sus4', name: 'ninth suspended fourth', common: true },
  '11': { quality: '', ext: '11', name: 'eleventh', common: true },
  m11: { quality: 'm', ext: '11', name: 'minor eleventh', common: true },
  maj13: { quality: '', ext: 'maj13', name: 'major thirteenth', common: true },
  '13': { quality: '', ext: '13', name: 'dominant thirteenth', common: true },
  '13no5': { quality: '', ext: '13', name: 'dominant thirteenth', common: true },
  m13: { quality: 'm', ext: '13', name: 'minor thirteenth', common: true },
  '7b9': { quality: '', ext: '7♭9', name: 'dominant flat ninth', common: true },
  '7#9': { quality: '', ext: '7♯9', name: 'dominant sharp ninth', common: true },
  '7#11': { quality: '', ext: '7♯11', name: 'lydian dominant', common: true },
  '7b5': { quality: '', ext: '7♭5', name: 'dominant flat five', common: false },
  '7#5': { quality: '', ext: '7♯5', name: 'augmented seventh', common: true },
  'maj7#5': { quality: '', ext: 'maj7♯5', name: 'augmented major seventh', common: false },
  'maj#4': { quality: '', ext: 'maj7♯11', name: 'major seventh sharp eleventh', common: false },
};

export interface ChordStyle extends TypeStyle {
  /** Tonal's primary alias, used as the stable id of the chord type. */
  type: string;
}

/** Look up a chord type by any Tonal alias ("M", "maj7", "m7b5", "mMaj7"…). */
export function chordStyle(typeSymbol: string): ChordStyle | null {
  const t = ChordType.get(typeSymbol);
  if (t.empty) return null;
  const type = t.aliases[0] ?? typeSymbol;
  const style = STYLES[type] ?? {
    quality: type.startsWith('m') && !type.startsWith('maj') ? 'm' : '',
    ext: prettyAccidentals(type.replace(/^m(?!aj)/, '').replace(/^M/, 'maj')),
    name: t.name || 'chord',
    common: false,
  };
  return { ...style, type };
}

export function chordIntervals(type: string): string[] {
  return ChordType.get(type).intervals;
}

/** A chord ready to display: root, minor marker, raised extension, optional bass. */
export interface ChordName {
  root: string;
  quality: '' | 'm';
  ext: string;
  /** Bass note when it isn't the root (slash chord). */
  bass: string | null;
  /** Plain-text symbol, e.g. "Am7/C". */
  text: string;
}

export interface ChordId {
  rootPc: number;
  /** Tonal primary alias of the chord type. */
  type: string;
  /** Bass pitch class if it differs from the root. */
  bassPc?: number | null;
}

export function formatChord(id: ChordId, key: MusicalKey): ChordName {
  const style = chordStyle(id.type);
  const root = prettyAccidentals(spellPitchClass(id.rootPc, key));
  const bassPc = id.bassPc ?? null;
  const bass = bassPc !== null && pitchClass(bassPc) !== pitchClass(id.rootPc) ? spellBass(id, bassPc, key) : null;
  const quality = style?.quality ?? '';
  const ext = style?.ext ?? id.type;
  return { root, quality, ext, bass, text: `${root}${quality}${ext}${bass ? `/${bass}` : ''}` };
}

/** Spell a slash-bass as the chord tone it is (E in C/E, not Fb), else by key. */
function spellBass(id: ChordId, bassPc: number, key: MusicalKey): string {
  const tone = chordToneNames(id, key).find((t) => t.pc === pitchClass(bassPc));
  return prettyAccidentals(tone?.name ?? spellPitchClass(bassPc, key));
}

/** Spoken description of a chord's type, e.g. "major seventh". */
export function chordTypeName(type: string): string {
  return chordStyle(type)?.name ?? 'chord';
}

export interface SpelledTone {
  pc: number;
  name: string;
  interval: string;
}

/** Every tone of the chord type, spelled up from the root (E7 → E G# B D). */
export function chordToneNames(id: ChordId, key: MusicalKey): SpelledTone[] {
  const rootName = spellPitchClass(id.rootPc, key);
  return chordIntervals(id.type).map((interval) => {
    let name = Note.pitchClass(Note.transpose(rootName, interval));
    if (/##|bb/.test(name)) name = Note.pitchClass(Note.simplify(name));
    return { pc: Note.chroma(name) ?? 0, name, interval };
  });
}

/** Pitch classes of a chord. */
export function chordPitchClasses(id: ChordId): number[] {
  return chordIntervals(id.type).map((iv) => pitchClass(id.rootPc + semitones(iv)));
}

/** Semitones of a Tonal interval string like "3M", "5d", "9m", "13M". */
export function semitones(interval: string): number {
  return Interval.semitones(interval) ?? 0;
}
