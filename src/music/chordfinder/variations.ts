/**
 * Other ways to play a chord in a progression: the same chord with a
 * different note at the bottom (inversions, written C/E), or the same root
 * with a different flavour (C → Cm, C7, Csus4…). Each comes with notes close
 * to where the hands already are, so swapping one in sounds like a small change.
 */
import { pitchClass } from '../notes';
import { chordPitchClasses, chordStyle, type ChordId } from './chordName';
import type { ProgressionItem } from './progression';
import { closestVoicing } from './voicing';

export interface Variation {
  item: ProgressionItem;
  /** Short plain description, e.g. "E at the bottom" or "sad". */
  label: string;
}

/** Flavours to offer, in order, with a word a child can hear in them. */
export const FLAVOURS: readonly { type: string; word: string }[] = [
  { type: 'M', word: 'happy' },
  { type: 'm', word: 'sad' },
  { type: '7', word: 'bluesy' },
  { type: 'maj7', word: 'dreamy' },
  { type: 'm7', word: 'smooth' },
  { type: 'sus2', word: 'open' },
  { type: 'sus4', word: 'waiting' },
  { type: 'Madd9', word: 'sparkly' },
];

/** The note with pitch class `pc` nearest to `near` (ties go down). */
function nearestWithPc(pc: number, near: number): number {
  const below = near - pitchClass(near - pc);
  return near - below <= below + 12 - near ? below : below + 12;
}

/** Played with a low bass note set apart from the rest (a gap of a fifth or more). */
function hasSeparateBass(sorted: readonly number[]): boolean {
  return sorted.length >= 3 && sorted[1]! - sorted[0]! >= 7;
}

/**
 * Notes for a chord (as pitch classes) with `bassPc` at the bottom, placed near
 * the notes played before. Keeps a separate bass note if there was one.
 */
export function voiceWithBass(previous: readonly number[], pcs: readonly number[], bassPc: number): number[] {
  const sorted = [...previous].sort((a, b) => a - b);
  const low = sorted[0] ?? 48;
  const bass = nearestWithPc(pitchClass(bassPc), low);
  if (hasSeparateBass(sorted)) {
    let upper = closestVoicing(sorted.slice(1), pcs);
    while (upper.length && Math.min(...upper) <= bass) upper = upper.map((n) => n + 12);
    return [bass, ...upper];
  }
  // Close position: the other chord notes stacked straight up from the bass.
  const notes = [bass];
  for (const pc of rotateFrom(pcs, bassPc).slice(1)) {
    let n = notes.at(-1)! + 1;
    while (pitchClass(n) !== pc) n++;
    notes.push(n);
  }
  return notes;
}

/** The chord's distinct pitch classes in stacking order, starting from `start`. */
function rotateFrom(pcs: readonly number[], start: number): number[] {
  const unique = [...new Set(pcs.map(pitchClass))];
  const s = pitchClass(start);
  // Stack in the order the notes rise above the bass.
  return unique.sort((a, b) => pitchClass(a - s) - pitchClass(b - s));
}

const bassOf = (id: ChordId) => ((id.bassPc ?? null) === null ? pitchClass(id.rootPc) : pitchClass(id.bassPc!));

/** The same chord with each of its notes at the bottom, the one in use first. */
export function bassVariations(item: ProgressionItem, noteName: (pc: number) => string): Variation[] {
  const pcs = chordPitchClasses(item.id);
  const root = pitchClass(item.id.rootPc);
  const current = bassOf(item.id);
  const order = [current, ...rotateFrom(pcs, root).filter((pc) => pc !== current)];
  return order.map((pc) => ({
    item: {
      id: { rootPc: item.id.rootPc, type: item.id.type, bassPc: pc === root ? null : pc },
      notes: voiceWithBass(item.notes, pcs, pc),
    },
    label: `${noteName(pc)} at the bottom`,
  }));
}

/** The same root with other flavours (not the one in use). Keeps the bottom note when it still fits. */
export function flavourVariations(item: ProgressionItem): Variation[] {
  const currentType = chordStyle(item.id.type)?.type ?? item.id.type;
  const root = pitchClass(item.id.rootPc);
  const bass = bassOf(item.id);
  return FLAVOURS.filter((f) => chordStyle(f.type)?.type !== currentType).map((f) => {
    const id: ChordId = { rootPc: root, type: chordStyle(f.type)?.type ?? f.type };
    const pcs = chordPitchClasses(id);
    const keepBass = bass !== root && pcs.includes(bass);
    return {
      item: {
        id: { ...id, bassPc: keepBass ? bass : null },
        notes: voiceWithBass(item.notes, pcs, keepBass ? bass : root),
      },
      label: f.word,
    };
  });
}

/** The chord at `index` with its neighbours, to hear how it sits in the progression. */
export function inContext<T>(items: readonly T[], index: number): T[] {
  return items.slice(Math.max(0, index - 1), index + 2);
}

/** Put `item` in place of the chord at `index`. */
export function replaceItem<T>(items: readonly T[], index: number, item: T): T[] {
  return items.map((it, i) => (i === index ? item : it));
}
