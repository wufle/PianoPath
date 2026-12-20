import { formatChord, type ChordId } from './chordName';
import { chordQuality, degreeOf, diatonicChord, hasSeventh, isDiatonic, tonicPc } from './harmony';
import { keyLabel, prettyAccidentals, spellPitchClass, type MusicalKey } from './key';
import { pitchClass } from '../notes';
import type { VoiceMove } from './voicing';

const MAJOR_ROLES = [
  'The home chord of',
  'The two chord, it leads to the dominant in',
  'The three chord, a soft stand-in for home in',
  'The subdominant, the first step away from home in',
  'The dominant, the chord that pulls home in',
  'The relative minor, a softer home in',
  'The leading-tone chord, restless and unstable in',
];

const MINOR_ROLES = [
  'The home chord of',
  'The two chord, it leads to the dominant in',
  'The relative major, a brighter home in',
  'The subdominant, the first step away from home in',
  'The dominant, the chord that pulls home in',
  'The six chord, broad and warm in',
  'The seven chord, a modal step below home in',
];

/** One sentence on what the chord does in the key. */
export function describeInKey(key: MusicalKey, id: ChordId): string {
  const label = keyLabel(key);
  if (isDiatonic(key, id)) {
    const d = degreeOf(key, id.rootPc);
    return `${(key.mode === 'major' ? MAJOR_ROLES : MINOR_ROLES)[d]} ${label}.`;
  }
  const q = chordQuality(id.type);
  // A major or dominant chord a fifth above a diatonic chord: a secondary dominant.
  const target = degreeOf(key, pitchClass(id.rootPc + 5));
  if (q === 'major' && (hasSeventh(id.type) ? !id.type.startsWith('maj') : true) && target > 0) {
    const targetChord = diatonicChord(key, target, false);
    if (chordQuality(targetChord.type) !== 'diminished') {
      return `A secondary dominant, it leans toward ${formatChord(targetChord, key).text}.`;
    }
  }
  const semis = pitchClass(id.rootPc - tonicPc(key));
  const parallel = `${prettyAccidentals(key.tonic)} ${key.mode === 'major' ? 'minor' : 'major'}`;
  const borrowedMajor =
    key.mode === 'major' && ((semis === 5 && q === 'minor') || ([3, 8, 10].includes(semis) && q === 'major'));
  const borrowedMinor = key.mode === 'minor' && (semis === 5 || semis === 0) && q === 'major';
  if (borrowedMajor || borrowedMinor) return `Borrowed from ${parallel} for extra colour.`;
  return `Outside ${label}, a chromatic colour.`;
}

/** "G and B stay put", "C steps up to D", "E steps up to F". */
export function describeMoves(moves: readonly VoiceMove[], key: MusicalKey): string[] {
  const spell = (n: number) => prettyAccidentals(spellPitchClass(n, key));
  const stays = moves.filter((m) => m.from === m.to).map((m) => spell(m.from));
  const lines: string[] = [];
  if (stays.length > 0) {
    const names = stays.length === 1 ? stays[0]! : `${stays.slice(0, -1).join(', ')} and ${stays.at(-1)}`;
    lines.push(`${names} ${stays.length === 1 ? 'stays' : 'stay'} put`);
  }
  for (const m of moves) {
    if (m.from === m.to) continue;
    const dist = Math.abs(m.to - m.from);
    const dir = m.to > m.from ? 'up' : 'down';
    const verb = dist <= 2 ? 'steps' : 'moves';
    lines.push(`${spell(m.from)} ${verb} ${dir} to ${spell(m.to)}`);
  }
  return lines;
}

/** Steps between two roots around the circle of fifths (0–6). */
export function fifthsDistance(a: number, b: number): number {
  const pos = (pc: number) => (pitchClass(pc) * 7) % 12;
  const d = Math.abs(pos(a) - pos(b));
  return Math.min(d, 12 - d);
}
