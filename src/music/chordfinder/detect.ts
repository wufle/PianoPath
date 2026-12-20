import { Chord, Note } from '@tonaljs/tonal';
import { chordStyle, chordToneNames, chordTypeName, formatChord, type ChordId, type ChordName } from './chordName';
import { keyScale, prettyAccidentals, spellPitchClass, type MusicalKey } from './key';
import { pitchClass } from '../notes';

/** Colour slot of a chord tone on the keys and in the legend. */
export type ToneRole = 'root' | 'third' | 'fifth' | 'seventh' | 'extension';

export interface ChordTone {
  pc: number;
  /** Spelled name for display, e.g. "F♯". */
  name: string;
  role: ToneRole;
  /** Short label, e.g. "root", "3rd", "♭5th", "9th". */
  label: string;
}

export interface DetectedChord {
  kind: 'chord';
  id: ChordId;
  name: ChordName;
  /** e.g. "C major seventh, first inversion." */
  description: string;
  inversion: string;
  tones: ChordTone[];
  /** Other readings of the same notes, e.g. C6 also reads as Am7/C. */
  alternates: ChordName[];
}

export type Detection =
  | { kind: 'none' }
  | { kind: 'note'; pc: number; name: string }
  | { kind: 'interval'; bassPc: number; names: [string, string]; intervalName: string; description: string }
  | DetectedChord
  | { kind: 'cluster'; names: string[] };

const DETECT_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const INTERVAL_NAMES = [
  'unison',
  'minor second',
  'major second',
  'minor third',
  'major third',
  'perfect fourth',
  'tritone',
  'perfect fifth',
  'minor sixth',
  'major sixth',
  'minor seventh',
  'major seventh',
];

const ORDINALS: Record<number, string> = {
  2: '2nd',
  3: '3rd',
  4: '4th',
  5: '5th',
  6: '6th',
  7: '7th',
  9: '9th',
  11: '11th',
  13: '13th',
};

interface Candidate {
  id: ChordId;
  score: number;
}

/** Parse a Tonal detection result like "CM/E" or "Am7" into root, type and bass. */
function parseDetected(symbol: string): ChordId | null {
  const m = /^([A-G][#b]*)(.*?)(?:\/([A-G][#b]*))?$/.exec(symbol);
  if (!m) return null;
  const rootPc = Note.chroma(m[1]!);
  const style = chordStyle(m[2] || 'M');
  if (rootPc === undefined || !style) return null;
  const bassPc = m[3] ? Note.chroma(m[3]) : undefined;
  return { rootPc, type: style.type, bassPc: bassPc ?? null };
}

function scoreCandidate(id: ChordId, bassPc: number, key: MusicalKey | null, typeLength: number): number {
  let score = 0;
  // A familiar chord in inversion (C/E) beats an exotic root-position reading (Em♯5)…
  if (chordStyle(id.type)?.common) score += 200;
  // …and among familiar readings, the one with its root in the bass wins (C6, not Am7/C).
  if (id.rootPc === bassPc) score += 100;
  score -= typeLength; // simpler names first
  if (key) {
    const diatonic = keyScale(key).map((n) => Note.chroma(n));
    if (diatonic.includes(id.rootPc)) score += 3; // key breaks ties (C6 vs Am7)
  }
  return score;
}

function toneRole(interval: string, hasSeventh: boolean): { role: ToneRole; label: string } {
  const num = Number(/^\d+/.exec(interval)?.[0] ?? 1);
  const q = interval.replace(/^\d+/, '');
  const accidental = q.startsWith('d') || (q === 'm' && num > 7) ? '♭' : q.startsWith('A') ? '♯' : '';
  switch (num) {
    case 1:
      return { role: 'root', label: 'root' };
    case 3:
      return { role: 'third', label: '3rd' };
    case 2:
    case 4:
      return { role: 'third', label: ORDINALS[num]! }; // sus tones take the 3rd's place
    case 5:
      return { role: 'fifth', label: `${accidental}5th` };
    case 6:
      return { role: hasSeventh ? 'extension' : 'seventh', label: '6th' };
    case 7:
      return { role: 'seventh', label: '7th' };
    default:
      return { role: 'extension', label: `${accidental}${ORDINALS[num] ?? `${num}th`}` };
  }
}

function inversionName(bassLabel: string | undefined, bassName: string): string {
  switch (bassLabel) {
    case 'root':
      return 'root position';
    case '3rd':
      return 'first inversion';
    case '5th':
      return 'second inversion';
    case '7th':
      return 'third inversion';
    default:
      return `over ${bassName}`;
  }
}

/** All readings of a set of pitch classes, best first. */
export function chordCandidates(pcs: number[], bassPc: number, key: MusicalKey | null): ChordId[] {
  const ordered = [bassPc, ...pcs.filter((pc) => pc !== bassPc)].map((pc) => DETECT_NAMES[pc]!);
  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  for (const symbol of Chord.detect(ordered, { assumePerfectFifth: true })) {
    const parsed = parseDetected(symbol);
    if (!parsed) continue;
    const id: ChordId = { rootPc: parsed.rootPc, type: parsed.type, bassPc };
    const dedupe = `${id.rootPc}:${chordStyle(id.type)?.ext}:${chordStyle(id.type)?.quality}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const typeLength = symbol.replace(/\/.*$/, '').replace(/^[A-G][#b]*/, '').length;
    candidates.push({ id, score: scoreCandidate(id, bassPc, key, typeLength) });
  }
  return candidates.sort((a, b) => b.score - a.score).map((c) => c.id);
}

/**
 * Name the chord formed by a set of MIDI notes. The lowest note is the bass.
 * `key` controls spelling and breaks ties between equal readings.
 */
export function detectChord(midiNotes: readonly number[], key: MusicalKey): Detection {
  if (midiNotes.length === 0) return { kind: 'none' };
  const lowest = Math.min(...midiNotes);
  const bassPc = pitchClass(lowest);
  const pcs = [...new Set(midiNotes.map(pitchClass))];
  const spell = (pc: number) => prettyAccidentals(spellPitchClass(pc, key));

  if (pcs.length === 1) return { kind: 'note', pc: bassPc, name: spell(bassPc) };

  if (pcs.length === 2) {
    const upper = pcs.find((pc) => pc !== bassPc)!;
    const intervalName = INTERVAL_NAMES[pitchClass(upper - bassPc)]!;
    const names: [string, string] = [spell(bassPc), spell(upper)];
    return {
      kind: 'interval',
      bassPc,
      names,
      intervalName,
      description: `${names[0]} and ${names[1]}, a ${intervalName}. Add a third note to make a chord.`,
    };
  }

  const [best, ...rest] = chordCandidates(pcs, bassPc, key);
  if (!best) return { kind: 'cluster', names: [...pcs].sort((a, b) => a - b).map(spell) };

  const spelled = chordToneNames(best, key);
  const hasSeventh = spelled.some((t) => t.interval.startsWith('7'));
  const tones: ChordTone[] = [];
  for (const t of spelled) {
    if (!pcs.includes(t.pc)) continue; // e.g. an assumed fifth that wasn't played
    tones.push({ pc: t.pc, name: prettyAccidentals(t.name), ...toneRole(t.interval, hasSeventh) });
  }
  // Notes the type doesn't cover (shouldn't happen, but never hide a played note).
  for (const pc of pcs) {
    if (!tones.some((t) => t.pc === pc)) tones.push({ pc, name: spell(pc), role: 'extension', label: 'added' });
  }
  tones.sort((a, b) => order(a, best) - order(b, best));

  const name = formatChord(best, key);
  const bassTone = tones.find((t) => t.pc === bassPc);
  const inversion = inversionName(bassTone?.label, bassTone?.name ?? spell(bassPc));
  return {
    kind: 'chord',
    id: best,
    name,
    description: `${name.root} ${chordTypeName(best.type)}, ${inversion}.`,
    inversion,
    tones,
    alternates: rest.slice(0, 2).map((id) => formatChord(id, key)),
  };
}

/** Sort tones by their interval above the root. */
function order(t: ChordTone, id: ChordId): number {
  return pitchClass(t.pc - id.rootPc) + (t.role === 'extension' ? 12 : 0);
}
