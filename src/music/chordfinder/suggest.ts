import { chordPitchClasses, formatChord, type ChordId } from './chordName';
import {
  chordQuality,
  degreeOf,
  diatonicChord,
  hasSeventh,
  isDiatonic,
  romanNumeral,
  scalePcs,
  tonicPc,
} from './harmony';
import { prettyAccidentals, spellPitchClass, type MusicalKey } from './key';
import { pitchClass } from '../notes';
import { STYLES, type StyleId, type StyleProfile, type SuggestionTag } from './styles';

export type { SuggestionTag } from './styles';

export interface Suggestion {
  id: ChordId;
  /** Display symbol text, e.g. "G7". */
  text: string;
  /** Roman numeral in the key, e.g. "V7" or "V7 of ii". */
  roman: string;
  tag: SuggestionTag;
  reason: string;
  score: number;
  /** Notes shared with the current chord. */
  shared: number;
}

/**
 * How strongly each diatonic degree (0–6) moves to each other degree.
 * Hand-tuned from common functional-harmony practice.
 */
const MOVES: Record<MusicalKey['mode'], number[][]> = {
  //        I    ii   iii  IV   V    vi   vii
  major: [
    [0, 0.55, 0.35, 0.8, 0.8, 0.7, 0.2], // I
    [0.3, 0, 0.2, 0.4, 1.0, 0.3, 0.5], // ii
    [0.2, 0.4, 0, 0.7, 0.3, 0.9, 0.1], // iii
    [0.75, 0.55, 0.3, 0, 0.9, 0.4, 0.3], // IV
    [1.0, 0.2, 0.2, 0.4, 0, 0.8, 0.1], // V
    [0.3, 0.8, 0.4, 0.9, 0.6, 0, 0.1], // vi
    [1.0, 0.1, 0.4, 0.1, 0.2, 0.3, 0], // vii°
  ],
  //       i    ii°  III  iv   V    VI   VII
  minor: [
    [0, 0.45, 0.5, 0.8, 0.8, 0.7, 0.65], // i
    [0.3, 0, 0.2, 0.3, 1.0, 0.2, 0.2], // ii°
    [0.4, 0.3, 0, 0.7, 0.3, 0.8, 0.5], // III
    [0.7, 0.5, 0.2, 0, 0.9, 0.4, 0.6], // iv
    [1.0, 0.1, 0.1, 0.3, 0, 0.8, 0.1], // V
    [0.3, 0.6, 0.4, 0.7, 0.6, 0, 0.8], // VI
    [0.6, 0.1, 0.9, 0.2, 0.2, 0.5, 0], // VII
  ],
};

const STRONG_THRESHOLD = 0.75;
const SHARED_NOTE_BONUS = 0.06;
const MAX_SUGGESTIONS = 7;

interface Contribution {
  tag: SuggestionTag;
  points: number;
  reason: string;
}

interface Entry {
  id: ChordId;
  roman: string;
  contributions: Contribution[];
}

function idKey(id: ChordId): string {
  return `${pitchClass(id.rootPc)}:${id.type}`;
}

function sameChord(a: ChordId, b: ChordId): boolean {
  return pitchClass(a.rootPc) === pitchClass(b.rootPc) && chordQuality(a.type) === chordQuality(b.type);
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];

/** Reason for a diatonic move, written from the listener's point of view. */
function diatonicReason(
  key: MusicalKey,
  from: number,
  to: number,
  ctx: { home: string; dominant: string; sharedNames: string[] },
): string {
  const { home, dominant, sharedNames } = ctx;
  const keeps = sharedNames.length >= 2 ? `, keeps ${joinNames(sharedNames)}` : '';
  const major = key.mode === 'major';
  switch (to) {
    case 0:
      if (from === 4 || from === 6) return `Pulls straight back home to ${home}`;
      if (from === 3) return `Settles home to ${home}, the gentle “amen” move`;
      return `Back home to ${home}`;
    case 4:
      if (from === 0) return `Builds tension that wants to resolve home`;
      return `The dominant, builds tension toward ${home}`;
    case 3:
      return major ? `Opens out${keeps || ', away from home'}` : `Darkens and moves away from home${keeps}`;
    case 5:
      if (from === 4) return `Deceptive turn, sidesteps home`;
      if (major)
        return sharedNames.length >= 2
          ? `Shares ${COUNT_WORDS[sharedNames.length]} notes, a softer mood`
          : 'The relative minor, a softer mood';
      return `Lifts to the major six, broad and open`;
    case 1:
      return `Sets up the dominant ${dominant}`;
    case 2:
      return major ? `A gentle step${keeps}` : `The relative major, brightens the mood`;
    case 6:
      return major
        ? `Restless, leans hard into ${home}`
        : from === 5
          ? `Climbs toward ${home}`
          : `Steps down a tone, a modal lift`;
    default:
      return 'In the key';
  }
}

/** Borrowed chords from the parallel key, with the reason each one is used. */
function borrowedChords(key: MusicalKey, sevenths: boolean): { id: ChordId; reason: string }[] {
  const t = tonicPc(key);
  const parallel = `${prettyAccidentals(key.tonic)} ${key.mode === 'major' ? 'minor' : 'major'}`;
  if (key.mode === 'major') {
    return [
      { id: { rootPc: pitchClass(t + 5), type: sevenths ? 'm7' : 'm' }, reason: 'Minor four, a bittersweet pull home' },
      {
        id: { rootPc: pitchClass(t + 10), type: sevenths ? '7' : 'M' },
        reason: `Borrowed from ${parallel}, a rock-flavoured lift`,
      },
      {
        id: { rootPc: pitchClass(t + 8), type: sevenths ? 'maj7' : 'M' },
        reason: `Borrowed from ${parallel}, a darker, cinematic shift`,
      },
      {
        id: { rootPc: pitchClass(t + 3), type: sevenths ? 'maj7' : 'M' },
        reason: `Borrowed from ${parallel}, a bold sidestep`,
      },
    ];
  }
  return [
    {
      id: { rootPc: pitchClass(t + 5), type: sevenths ? '7' : 'M' },
      reason: `Major four from ${parallel}, a Dorian brightness`,
    },
    { id: { rootPc: t, type: 'M' }, reason: `Major home chord, a bright “Picardy” ending` },
  ];
}

/**
 * Suggest chords to play after `current` in `key`. Each suggestion carries a
 * score, a tag and a one-line reason. Rule-based: diatonic moves, fifth moves,
 * secondary dominants, borrowed chords and shared notes.
 */
export function suggestNext(
  current: ChordId,
  key: MusicalKey,
  styleId: StyleId = 'pop',
  limit = MAX_SUGGESTIONS,
): Suggestion[] {
  const style = STYLES[styleId];
  const sevenths = style.flavour !== 'match' || hasSeventh(current.type);
  const chordFor = (degree: number) => styledDiatonic(key, degree, sevenths, style);
  const currentPcs = new Set(chordPitchClasses(current));
  const rootDegree = degreeOf(key, current.rootPc);
  const fromDegree =
    isDiatonic(key, current) || (rootDegree >= 0 && sameChord(current, chordFor(rootDegree))) ? rootDegree : -1;
  const moveStrength = (from: number, to: number) =>
    (key.mode === 'major' ? style.moves?.[`${from}>${to}`] : undefined) ?? MOVES[key.mode][from]![to]!;
  const homeChord = chordFor(0);
  const home = formatChord(homeChord, key).text;
  const dominant = formatChord(chordFor(4), key).text;
  const spell = (pc: number) => prettyAccidentals(spellPitchClass(pc, key));

  const entries = new Map<string, Entry>();
  const add = (id: ChordId, c: Contribution, roman?: string) => {
    if (sameChord(id, current)) return;
    const k = idKey(id);
    const entry = entries.get(k) ?? { id, roman: roman ?? romanNumeral(key, id), contributions: [] };
    entry.contributions.push(c);
    entries.set(k, entry);
  };
  const sharedNames = (id: ChordId) =>
    chordPitchClasses(id)
      .filter((pc) => currentPcs.has(pc))
      .map(spell);

  // 1. Diatonic chords, weighted by the common-move table.
  for (let to = 0; to < 7; to++) {
    const id = chordFor(to);
    const strength = fromDegree >= 0 ? moveStrength(fromDegree, to) : to === 0 ? 0.5 : 0.25;
    const reason = diatonicReason(key, fromDegree, to, { home, dominant, sharedNames: sharedNames(id) });
    add(id, { tag: strength >= STRONG_THRESHOLD ? 'strong' : 'in key', points: strength, reason });
  }

  // 2. Fifth moves: down a fifth (strongest root motion) and up a fifth.
  const scale = scalePcs(key);
  for (const [interval, points, reason] of [
    [5, 0.4, 'Down a fifth, the strongest root move'],
    [7, 0.25, 'Up a fifth, lifts the energy'],
  ] as const) {
    const rootPc = pitchClass(current.rootPc + interval);
    const d = scale.indexOf(rootPc);
    const id = d >= 0 ? chordFor(d) : { rootPc, type: sevenths ? '7' : 'M' };
    // An out-of-key chord resolving down a fifth into the key is the strong move.
    const resolves = fromDegree < 0 && interval === 5 && d >= 0;
    add(id, {
      tag: resolves ? 'strong' : 'fifth move',
      points: resolves ? 1.0 : points,
      reason: resolves ? `Resolves the tension down a fifth to ${formatChord(id, key).text}` : reason,
    });
  }

  // 3. Secondary dominants: V7 of each diatonic chord except the tonic.
  for (let target = 1; target < 7; target++) {
    const targetChord = chordFor(target);
    if (chordQuality(targetChord.type) === 'diminished') continue;
    const id: ChordId = { rootPc: pitchClass(targetChord.rootPc + 7), type: '7' };
    if (isDiatonic(key, id)) continue;
    // Already one of the style's own chords (C7 is home in blues, not tension).
    const own = degreeOf(key, id.rootPc);
    if (own >= 0 && chordFor(own).type === id.type) continue;
    const headingThere = fromDegree >= 0 && moveStrength(fromDegree, target) >= 0.6;
    const targetText = formatChord(targetChord, key).text;
    add(
      id,
      {
        tag: 'tension',
        points: headingThere ? 0.55 : 0.35,
        reason: `Borrowed tension that sets up ${targetText}`,
      },
      `V7 of ${romanNumeral(key, targetChord).replace(/(maj)?7$|ø7$/, '')}`,
    );
  }

  // 4. Borrowed chords from the parallel key.
  const fromTonicOrFour = fromDegree === 0 || fromDegree === 3;
  for (const { id, reason } of borrowedChords(key, sevenths)) {
    add(id, { tag: 'colour', points: fromTonicOrFour ? 0.45 : 0.3, reason });
  }

  // 5. Chords typical of the chosen style.
  for (const extra of style.extras?.({ key, tonic: tonicPc(key), fromDegree, sevenths }) ?? []) {
    add(extra.id, { tag: extra.tag, points: extra.points, reason: extra.reason }, extra.roman);
  }

  // Score: best source + a little for every other source + shared notes.
  const scored: Suggestion[] = [...entries.values()].map((e) => {
    const weighted = e.contributions.map((c) => ({ ...c, points: c.points * style.weights[c.tag] }));
    const sorted = weighted.sort((a, b) => b.points - a.points);
    const best = sorted[0]!;
    const shared = chordPitchClasses(e.id).filter((pc) => currentPcs.has(pc)).length;
    const sharedBonus = shared >= 2 ? shared * SHARED_NOTE_BONUS : 0;
    let tag = best.tag;
    let reason = best.reason;
    // A plain in-key chord that mostly wins on shared notes reads as "smooth".
    if (tag === 'in key' && shared >= 2 && best.points <= 0.45) {
      tag = 'smooth';
      if (!/keeps|Shares/.test(reason)) reason = `Smooth move, keeps ${joinNames(sharedNames(e.id))}`;
    }
    const extra = sorted.slice(1).reduce((sum, c) => sum + c.points * 0.25, 0);
    const q = chordQuality(e.id.type);
    const bias = q === 'minor' || q === 'diminished' ? style.minorBias : style.majorBias;
    return {
      id: e.id,
      text: formatChord(e.id, key).text,
      roman: e.roman,
      tag,
      reason,
      score: (best.points + extra + sharedBonus) * bias,
      shared,
    };
  });

  scored.sort((a, b) => b.score - a.score || a.text.localeCompare(b.text));
  return pickVaried(scored, limit, style.caps, style.ensure);
}

/** The chord on a degree as the style plays it: blues makes I, IV and V dominant sevenths. */
function styledDiatonic(key: MusicalKey, degree: number, sevenths: boolean, style: StyleProfile): ChordId {
  const chord = diatonicChord(key, degree, sevenths);
  if (style.flavour !== 'blues') return chord;
  if (key.mode === 'major' && [0, 3, 4].includes(degree)) return { rootPc: chord.rootPc, type: '7' };
  if (key.mode === 'minor' && [0, 3].includes(degree)) return { rootPc: chord.rootPc, type: 'm7' };
  return chord;
}

/**
 * Top suggestions with the style's tag caps applied (so secondary dominants
 * don't crowd out the basics), making room for each tag the style insists on.
 */
function pickVaried(
  sorted: Suggestion[],
  limit: number,
  caps: Partial<Record<SuggestionTag, number>>,
  ensure: readonly SuggestionTag[],
): Suggestion[] {
  const counts = new Map<SuggestionTag, number>();
  const capped = sorted.filter((s) => {
    const n = (counts.get(s.tag) ?? 0) + 1;
    counts.set(s.tag, n);
    return n <= (caps[s.tag] ?? Infinity);
  });
  const picked = capped.slice(0, limit);
  for (const tag of ensure) {
    if (picked.some((s) => s.tag === tag)) continue;
    const candidate = capped.find((s) => s.tag === tag);
    if (!candidate) continue;
    // Replace the weakest plain in-key, smooth or fifth-move pick.
    const idx = picked.findLastIndex((s) => s.tag === 'in key' || s.tag === 'fifth move' || s.tag === 'smooth');
    if (idx >= 0) picked[idx] = candidate;
  }
  return picked.sort((a, b) => b.score - a.score);
}
