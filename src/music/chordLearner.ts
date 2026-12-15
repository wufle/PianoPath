/**
 * "Copy my chords": the band listens to the chords the player plays, works out
 * the pattern they keep repeating, and then plays it with them.
 *
 * Listening happens in half bars ("slots", two beats each). For every slot the
 * learner weighs the notes that sounded in it (longer and lower notes count
 * more) and names the chord they fit best. When the last few slots repeat an
 * earlier stretch twice over (one, two, four or eight bars long), that stretch
 * is the pattern. Being sure takes a little while on purpose: one repeat isn't
 * enough for a short pattern, so a lucky guess doesn't bring the band in.
 *
 * Once learned, the pattern sticks while the player plays a tune over it or
 * makes a slip. Only clearly different chords for a bar or so make the band
 * forget it and listen again.
 *
 * Plain logic with no audio. Times are in beats from the band's first bar.
 */
import type { Key } from './harmony';
import { chordPcs, pc, type JamChord, type Quality } from './jam';

export const SLOT_BEATS = 2;
/** A note started this close before a slot starts belongs to that slot (players often land a little early). */
const SNAP = 0.3;
/** Pattern lengths to try, in slots: one, two, four and eight bars. */
const LOOP_SLOTS = [2, 4, 8, 16] as const;
/** Slots that must repeat before a pattern counts as learned (at least the whole pattern, and never under three bars). */
const MIN_MATCH = 6;
/** Slots of clearly different chords before the band forgets the pattern. */
const FORGET_AFTER = 3;
/** Empty slots that just carry on the last chord (a chord played once and let go). */
const CARRY_SLOTS = 3;

const QUALITIES: readonly Quality[] = ['maj', 'min', '7', 'm7'];
const QUALITY_BONUS: Partial<Record<Quality, number>> = { maj: 0.03, min: 0.03, '7': -0.02, m7: -0.02 };

/** Same chord as far as the band is concerned: same root, and both major-ish or both minor-ish (C and C7 match). */
export function sameHarmony(a: JamChord | null, b: JamChord | null): boolean {
  if (!a || !b) return a === b;
  return a.root === b.root && minorish(a) === minorish(b);
}

const minorish = (c: JamChord) => c.quality === 'min' || c.quality === 'm7' || c.quality === 'm7b5';

/** Notes of the key, with the raised seventh in minor (so E major is fine in A minor). */
function keyPcs(key: Key): Set<number> {
  const steps = key.minor ? [0, 2, 3, 5, 7, 8, 10, 11] : [0, 2, 4, 5, 7, 9, 11];
  return new Set(steps.map((s) => pc(key.tonic + s)));
}

/**
 * How well a chord explains some notes: 1 when every note is in the chord,
 * lower (even below zero) the more weight falls outside it.
 */
export function chordFit(c: JamChord, w: readonly number[]): number {
  const total = w.reduce((s, x) => s + x, 0);
  if (total <= 0) return 0;
  const inside = chordPcs(c).reduce((s, p) => s + w[p]!, 0);
  return (inside - 0.7 * (total - inside)) / total;
}

/**
 * The chord that best explains a slot's notes. `w` is the weight of each
 * pitch class; `bass` the lowest note's pitch class when it was low enough to
 * be a bass note. Ties go to the chord built on the loudest note, then to a
 * chord in the key.
 */
export function chordFromChroma(
  w: readonly number[],
  bass: number | null,
  key: Key | null,
): { chord: JamChord; fit: number } | null {
  const total = w.reduce((s, x) => s + x, 0);
  if (total < 0.3) return null;
  const max = Math.max(...w);
  const inKey = key ? keyPcs(key) : null;
  let best: { chord: JamChord; fit: number } | null = null;
  let bestScore = -Infinity;
  for (let root = 0; root < 12; root++) {
    for (const quality of QUALITIES) {
      const chord = { root, quality };
      const tones = chordPcs(chord);
      // A seventh chord needs its seventh to be heard.
      if (tones.length === 4 && w[tones[3]!]! < max * 0.2) continue;
      const fit = chordFit(chord, w);
      const score =
        fit +
        (QUALITY_BONUS[quality] ?? 0) +
        (bass === root ? 0.12 : 0) +
        0.05 * (w[root]! / max) +
        (inKey && tones.every((p) => inKey.has(p)) ? 0.04 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = { chord, fit };
      }
    }
  }
  return best;
}

interface Heard {
  midi: number;
  start: number;
  /** Slot the note counts as starting in. */
  slot: number;
  end: number | null;
}

/** What one half bar sounded like. */
export interface Slot {
  /** The chord heard (or carried on from the slot before), or null for nothing. */
  chord: JamChord | null;
  /** True when something was played in this slot. */
  played: boolean;
}

export interface Loop {
  /** One chord per slot. */
  chords: JamChord[];
  /** The slot where chords[0] falls; the pattern repeats from there both ways. */
  start: number;
}

export type LearnEvent = 'learned' | 'lost' | null;

export class ChordLearner {
  /** Every closed slot, in order from slot 0. */
  readonly slots: Slot[] = [];
  loop: Loop | null = null;
  private notes: Heard[] = [];
  /** Slot the pattern search starts from (moves on when the player changes pattern). */
  private searchFrom = 0;
  private strikes = 0;
  private firstStrike = 0;
  private emptyRun = 0;

  /** Slots closed so far; the next note can't count for an earlier slot. */
  get closed(): number {
    return this.slots.length;
  }

  noteOn(midi: number, beat: number): void {
    const t = Math.max(0, beat);
    const nextStart = Math.ceil(t / SLOT_BEATS) * SLOT_BEATS;
    const snapped = nextStart - t < SNAP ? nextStart : t;
    const slot = Math.max(this.closed, Math.floor(snapped / SLOT_BEATS));
    // Same key again: end the old note first.
    this.noteOff(midi, t);
    this.notes.push({ midi, start: t, slot, end: null });
  }

  noteOff(midi: number, beat: number): void {
    for (const n of this.notes) if (n.midi === midi && n.end === null) n.end = Math.max(n.start, beat);
  }

  /** The chord the learned pattern has for a slot, or null while still listening. */
  chordAt(slot: number): JamChord | null {
    if (!this.loop) return null;
    const { chords, start } = this.loop;
    return chords[(((slot - start) % chords.length) + chords.length) % chords.length]!;
  }

  /**
   * Close every slot that ends at or before `beat` and update the pattern.
   * Returns 'learned' when the band has just worked out a pattern, 'lost' when
   * the player has clearly moved away from it.
   */
  advance(beat: number, key: Key | null): LearnEvent {
    let event: LearnEvent = null;
    while ((this.closed + 1) * SLOT_BEATS <= beat + 1e-9) {
      const e = this.closeSlot(key);
      if (e) event = e;
    }
    return event;
  }

  /** Weight of each pitch class in a slot, and its bass note. */
  slotChroma(index: number): { w: number[]; bass: number | null; notes: number } {
    const a = index * SLOT_BEATS;
    const b = a + SLOT_BEATS;
    const w = new Array<number>(12).fill(0);
    let low = Infinity;
    let count = 0;
    for (const n of this.notes) {
      const overlap = Math.max(0, Math.min(n.end ?? b, b) - Math.max(n.start, a));
      const onset = n.slot === index;
      if (n.slot > index || (!onset && overlap <= 0)) continue;
      let weight = Math.min(overlap, SLOT_BEATS) + (onset ? 0.75 : 0);
      if (n.midi < 55) weight *= 1.5;
      w[pc(n.midi)]! += weight;
      low = Math.min(low, n.midi);
      count++;
    }
    return { w, bass: low < 60 ? pc(low) : null, notes: count };
  }

  private closeSlot(key: Key | null): LearnEvent {
    const index = this.closed;
    const { w, bass, notes } = this.slotChroma(index);
    const prev = this.slots[index - 1]?.chord ?? null;
    const guess = notes > 0 ? chordFromChroma(w, bass, key) : null;
    let chord: JamChord | null;
    if (guess) {
      this.emptyRun = 0;
      // Near-ties keep the chord that was already going (a passing note doesn't change it).
      chord = prev && !sameHarmony(prev, guess.chord) && chordFit(prev, w) >= guess.fit - 0.1 ? prev : guess.chord;
    } else {
      this.emptyRun++;
      chord = this.emptyRun <= CARRY_SLOTS ? prev : null;
    }
    this.slots.push({ chord, played: !!guess });
    // Forget notes that ended before the next slot.
    const nextStart = (index + 1) * SLOT_BEATS;
    this.notes = this.notes.filter((n) => n.end === null || n.end > nextStart || n.slot > index);

    if (this.loop) return this.check(index, w, guess);
    return this.search() ? 'learned' : null;
  }

  /** While playing the pattern: does what the player played still fit it? */
  private check(index: number, w: number[], guess: { chord: JamChord; fit: number } | null): LearnEvent {
    if (!guess) return null;
    const expected = this.chordAt(index)!;
    if (sameHarmony(guess.chord, expected) || chordFit(expected, w) >= 0.45) {
      this.strikes = Math.max(0, this.strikes - 1);
      return null;
    }
    // A tune with a few notes off the chord isn't a new chord; a clear, different chord is.
    if (guess.fit < 0.6) return null;
    if (this.strikes === 0) this.firstStrike = index;
    this.strikes++;
    if (this.strikes < FORGET_AFTER) return null;
    this.loop = null;
    this.strikes = 0;
    this.searchFrom = this.firstStrike;
    // The new pattern might already be clear from what's been heard.
    this.search();
    return this.loop ? 'learned' : 'lost';
  }

  /** Look for a pattern that has repeated: the shortest one that fits wins. */
  private search(): boolean {
    const n = this.slots.length;
    const chord = (i: number) => this.slots[i]!.chord;
    for (const len of LOOP_SLOTS) {
      let match = 0;
      for (let i = n - 1; i - len >= this.searchFrom; i--) {
        if (!chord(i) || !sameHarmony(chord(i), chord(i - len))) break;
        match++;
      }
      if (match < Math.max(len, MIN_MATCH)) continue;
      // Start the pattern where the player started repeating it.
      const start = n - match - len;
      this.loop = { chords: Array.from({ length: len }, (_, k) => chord(start + k)!), start };
      this.strikes = 0;
      return true;
    }
    return false;
  }

  reset(): void {
    this.slots.length = 0;
    this.notes = [];
    this.loop = null;
    this.searchFrom = 0;
    this.strikes = 0;
    this.emptyRun = 0;
  }
}

/** The chords of the last few bars heard, one or two per bar, for the screen. */
export function heardBars(slots: readonly Slot[], bars: number): JamChord[][] {
  const out: JamChord[][] = [];
  const first = Math.max(0, Math.floor(slots.length / 2) - bars);
  for (let b = first; b * 2 + 1 < slots.length; b++) out.push(barChords(slots[b * 2]!.chord, slots[b * 2 + 1]!.chord));
  return out;
}

/** The learned pattern as bars (one or two chords each), starting where the pattern starts. */
export function loopBars(loop: Loop): JamChord[][] {
  const out: JamChord[][] = [];
  for (let i = 0; i < loop.chords.length; i += 2) out.push(barChords(loop.chords[i]!, loop.chords[i + 1] ?? null));
  return out;
}

function barChords(a: JamChord | null, b: JamChord | null): JamChord[] {
  if (!a) return b ? [b] : [];
  return b && !sameHarmony(a, b) ? [a, b] : [a];
}
