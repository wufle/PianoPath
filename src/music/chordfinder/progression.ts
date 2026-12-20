import { formatChord, type ChordId } from './chordName';
import { chordQuality } from './harmony';
import type { MusicalKey } from './key';
import { pitchClass } from '../notes';

export interface ProgressionItem {
  id: ChordId;
  /** The notes as played, so playback sounds like you. */
  notes: number[];
}

export interface SavedProgression {
  name: string;
  key: MusicalKey | null;
  items: ProgressionItem[];
  savedAt: number;
}

export const MAX_PROGRESSION = 32;

function same(a: ChordId, b: ChordId): boolean {
  return (
    pitchClass(a.rootPc) === pitchClass(b.rootPc) && a.type === b.type && (a.bassPc ?? null) === (b.bassPc ?? null)
  );
}

/** Append a chord unless it repeats the last one. Keeps the newest MAX_PROGRESSION. */
export function appendChord(items: readonly ProgressionItem[], item: ProgressionItem): ProgressionItem[] {
  const last = items.at(-1);
  if (last && same(last.id, item.id)) return items as ProgressionItem[];
  return [...items, item].slice(-MAX_PROGRESSION);
}

export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= items.length) return [...items];
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, moved!);
  return next;
}

export function removeItem<T>(items: readonly T[], index: number): T[] {
  return items.filter((_, i) => i !== index);
}

/** Chord text, e.g. "Cmaj7 Am7 Dm7 G7". */
export function progressionText(items: readonly ProgressionItem[], key: MusicalKey): string {
  return items.map((i) => formatChord(i.id, key).text).join(' ');
}

/** True when a chord matches another by root and quality (for "you played the preview"). */
export function sameHarmony(a: ChordId, b: ChordId): boolean {
  return pitchClass(a.rootPc) === pitchClass(b.rootPc) && chordQuality(a.type) === chordQuality(b.type);
}

/** Validate data read back from localStorage. */
export function isProgressionItem(v: unknown): v is ProgressionItem {
  if (typeof v !== 'object' || v === null) return false;
  const i = v as ProgressionItem;
  return (
    typeof i.id === 'object' &&
    i.id !== null &&
    typeof i.id.rootPc === 'number' &&
    typeof i.id.type === 'string' &&
    Array.isArray(i.notes) &&
    i.notes.every((n) => typeof n === 'number')
  );
}
