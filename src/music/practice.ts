/**
 * Practising part of a song: splitting it into bars, finding the bars that
 * caused the most trouble, and cutting a song (or its backing) down to them.
 */
import type { Song } from './song';

export interface Bar {
  /** 1-based, as players count them. The upbeat (if any) is bar 0. */
  number: number;
  start: number;
  end: number;
}

export function bars(song: Pick<Song, 'length' | 'pickup' | 'beatsPerBar'>): Bar[] {
  const out: Bar[] = [];
  let start = 0;
  let number = 1;
  if (song.pickup > 0) {
    out.push({ number: 0, start: 0, end: song.pickup });
    start = song.pickup;
  }
  while (start < song.length - 1e-9) {
    const end = Math.min(song.length, start + song.beatsPerBar);
    out.push({ number: number++, start, end });
    start = end;
  }
  return out;
}

export interface Section {
  /** Bar numbers, inclusive. */
  from: number;
  to: number;
}

/**
 * The run of `size` bars with the most mistakes, or null if there were none.
 * `mistakes[id]` counts wrong keys and misses blamed on each note.
 */
export function troubleSpot(song: Song, mistakes: readonly number[], size = 2): Section | null {
  const list = bars(song);
  const perBar = list.map((b) =>
    song.notes.reduce((sum, n) => sum + (n.start >= b.start && n.start < b.end ? (mistakes[n.id] ?? 0) : 0), 0),
  );
  if (perBar.every((m) => m === 0)) return null;
  const width = Math.min(size, list.length);
  let best = 0;
  let bestSum = -1;
  for (let i = 0; i + width <= list.length; i++) {
    const sum = perBar.slice(i, i + width).reduce((a, b) => a + b, 0);
    if (sum > bestSum) {
      best = i;
      bestSum = sum;
    }
  }
  return { from: list[best]!.number, to: list[best + width - 1]!.number };
}

function sectionBeats(song: Song, section: Section): { start: number; end: number } {
  const list = bars(song);
  const first = list.find((b) => b.number === section.from);
  const last = list.find((b) => b.number === section.to);
  if (!first || !last) throw new Error(`No bars ${section.from}–${section.to}`);
  return { start: first.start, end: last.end };
}

/** Just these bars of a song, starting at beat 0. */
export function sliceSong(song: Song, section: Section): Song {
  const { start, end } = sectionBeats(song, section);
  const notes = song.notes
    .filter((n) => n.start >= start - 1e-9 && n.start < end - 1e-9)
    .map((n, id) => ({ ...n, id, start: n.start - start, dur: Math.min(n.dur, end - n.start) }));
  if (notes.length === 0) throw new Error('No notes in those bars');
  return {
    ...song,
    id: `${song.id}#${section.from}-${section.to}`,
    notes,
    length: end - start,
    pickup: section.from === 0 ? song.pickup : 0,
    low: Math.min(...notes.map((n) => n.midi)),
    high: Math.max(...notes.map((n) => n.midi)),
  };
}

/** Timed events (backing, chord names) for just these bars, shifted to start at 0. */
export function sliceEvents<T extends { start: number }>(events: readonly T[], song: Song, section: Section): T[] {
  const { start, end } = sectionBeats(song, section);
  return events
    .filter((e) => e.start >= start - 1e-9 && e.start < end - 1e-9)
    .map((e) => ({ ...e, start: e.start - start }));
}
