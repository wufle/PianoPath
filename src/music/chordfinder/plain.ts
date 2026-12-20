/**
 * Plain-English explanations for beginner mode: what a chord feels like and
 * why a suggestion works, without theory terms.
 */
import { chordStyle, formatChord, type ChordId } from './chordName';
import { chordQuality, degreeOf, diatonicChord, harmonicFunction, hasSeventh, isDiatonic, tonicPc } from './harmony';
import type { MusicalKey } from './key';
import { pitchClass } from '../notes';
import type { SuggestionTag } from './styles';

/** Feeling words for suggestion tags. */
export const PLAIN_TAGS: Record<SuggestionTag, string> = {
  strong: 'natural',
  'in key': 'safe',
  'fifth move': 'flowing',
  tension: 'builds tension',
  colour: 'surprise',
  smooth: 'smooth',
};

/** What a chord type sounds like, in a few words. */
export function chordMood(type: string): string {
  const style = chordStyle(type);
  const ext = style?.ext ?? '';
  const minor = style?.quality === 'm';
  if (ext === 'dim' || ext === 'dim7' || (minor && ext === '7♭5')) return 'A tense, unstable chord';
  if (ext === 'aug' || ext.includes('♯5')) return 'A strange, floating chord';
  if (ext.includes('sus')) return 'An open chord that feels like it’s waiting';
  if (ext === '5') return 'A bare, punchy power chord';
  if (/add9|6\/9|^6$|maj9/.test(ext)) return minor ? 'A gentle, wistful chord' : 'A sweet, shimmering chord';
  if (/9|11|13/.test(ext)) return 'A rich, jazzy chord';
  if (ext === 'maj7') return minor ? 'A dark, mysterious chord' : 'A soft, dreamy chord';
  if (ext === '7') return minor ? 'A mellow, relaxed chord' : 'A bluesy chord that wants to move';
  if (ext === '') return minor ? 'A sad, thoughtful chord' : 'A bright, happy chord';
  return 'A colourful chord';
}

/** The chord's job in the key, in plain words. */
function chordRole(key: MusicalKey, id: ChordId): string {
  if (!isDiatonic(key, id)) {
    const fn = harmonicFunction(key, id);
    return fn === 'tension'
      ? 'It’s outside the key and pulls strongly toward another chord.'
      : 'It’s outside the key, a splash of unexpected colour.';
  }
  const d = degreeOf(key, id.rootPc);
  if (d === 0) return 'This is home: other chords want to come back here.';
  const fn = harmonicFunction(key, id);
  if (fn === 'tension') return 'It creates suspense that wants to resolve back home.';
  if (fn === 'away') return 'It moves away from home and opens things up.';
  return 'A gentle stand-in for home, with a different mood.';
}

/** "A soft, dreamy chord. This is home: other chords want to come back here." */
export function plainDescription(key: MusicalKey, id: ChordId): string {
  return `${chordMood(id.type)}. ${chordRole(key, id)}`;
}

interface PlainSuggestion {
  id: ChordId;
  tag: SuggestionTag;
  shared: number;
}

/** Why a suggestion works, in plain English. */
export function plainReason(key: MusicalKey, current: ChordId, s: PlainSuggestion): string {
  const sevenths = hasSeventh(s.id.type);
  const text = (id: ChordId) => formatChord(id, key).text;
  const home = text(diatonicChord(key, 0, sevenths));
  const q = chordQuality(s.id.type);
  const tonic = tonicPc(key);
  const fromDegree = isDiatonic(key, current) ? degreeOf(key, current.rootPc) : -1;
  const currentFn = harmonicFunction(key, current);
  const smooth = s.shared >= 2 ? ', and your hand barely moves' : '';

  if (s.tag === 'tension') {
    if (pitchClass(s.id.rootPc - tonic) === 1) return `A jazzy, sliding pull back home to ${home}`;
    const targetDegree = degreeOf(key, s.id.rootPc + 5);
    if (targetDegree >= 0) {
      const target = text(diatonicChord(key, targetDegree, sevenths));
      return `Adds a strong pull toward ${target}. Try ${target} right after it`;
    }
    return 'Adds tension that wants to move on';
  }
  if (s.tag === 'colour') {
    return q === 'minor' ? 'Bittersweet: adds a touch of sadness' : 'A bold, unexpected change of colour';
  }

  const d = isDiatonic(key, s.id) ? degreeOf(key, s.id.rootPc) : -1;
  if (d === 0) {
    return currentFn === 'tension'
      ? 'Feels like coming home: the most satisfying next step'
      : `Back home to ${home}, settles everything down`;
  }
  const fn = harmonicFunction(key, s.id);
  if (fn === 'tension') return 'Builds suspense that wants to come back home';
  if (fn === 'away') {
    if (d === 1) return `A gentle step that leads nicely into ${text(diatonicChord(key, 4, sevenths))}${smooth}`;
    return `Opens up and lifts away from home${smooth}`;
  }
  // Home-like chords other than home itself.
  if (q === 'minor') {
    if (fromDegree === 4) return 'A twist: sounds like it’s heading home, then turns sadder';
    return `A softer, sadder mood${smooth}`;
  }
  return key.mode === 'minor' ? `Brightens the mood${smooth}` : `A warm, easy-going step${smooth}`;
}
