/**
 * Rhythm games. Patterns are written with note-length letters:
 * w = 4 beats, h = 2, q = 1, e = ½; a dot adds half (h. = 3); a leading "_"
 * makes it a rest (_q). Bar lines "|" are just for reading.
 *
 *   'q q h | q q q q'
 */

export interface RhythmNote {
  start: number;
  dur: number;
  rest: boolean;
}

export interface RhythmPattern {
  notes: RhythmNote[];
  /** Total beats. */
  length: number;
}

const LENGTHS: Record<string, number> = { w: 4, h: 2, q: 1, e: 0.5 };

export function parseRhythm(text: string): RhythmPattern {
  const notes: RhythmNote[] = [];
  let beat = 0;
  for (const token of text.split(/\s+/)) {
    if (!token || token === '|') continue;
    const m = /^(_?)([whqe])(\.?)$/.exec(token);
    if (!m) throw new Error(`Bad rhythm "${token}"`);
    let dur = LENGTHS[m[2]!]!;
    if (m[3]) dur *= 1.5;
    notes.push({ start: beat, dur, rest: m[1] === '_' });
    beat += dur;
  }
  return { notes, length: beat };
}

/** Beats where a tap is expected. */
export function onsets(p: RhythmPattern): number[] {
  return p.notes.filter((n) => !n.rest).map((n) => n.start);
}

export interface RhythmResult {
  /** Per expected onset: how far off the tap was (seconds), or null if missed. */
  offsets: (number | null)[];
  hits: number;
  extras: number;
  passed: boolean;
}

/**
 * Match taps (seconds after the pattern's first beat) to the expected beats.
 * Each tap can only count once; taps that match nothing are extras.
 */
export function judgeRhythm(
  expected: readonly number[],
  taps: readonly number[],
  bpm: number,
  window = 0.2,
): RhythmResult {
  const spb = 60 / bpm;
  const used = new Set<number>();
  const offsets = expected.map((beat) => {
    const t = beat * spb;
    let best: number | null = null;
    taps.forEach((tap, i) => {
      if (used.has(i) || Math.abs(tap - t) > window) return;
      if (best === null || Math.abs(tap - t) < Math.abs(taps[best]! - t)) best = i;
    });
    if (best === null) return null;
    used.add(best);
    return taps[best]! - t;
  });
  const hits = offsets.filter((o) => o !== null).length;
  const extras = taps.length - used.size;
  return { offsets, hits, extras, passed: hits >= Math.ceil(expected.length * 0.8) && extras <= 1 };
}
