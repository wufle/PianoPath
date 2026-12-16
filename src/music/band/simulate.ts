/**
 * Play a tune into the harmonizer as if a child were playing it live, and
 * score how well the band's chords fit. Used by the tests to compare ways of
 * choosing chords. Plain logic.
 */
import type { SongNote } from '../song';
import { chordPcs, pc, type Chord } from './chords';
import { Harmonizer, SLOT_BEATS, noteFit, type Decision, type Mode, type Weights } from './harmonizer';
import type { HarmonyStyle } from './harmonyStyles';

/** One chord from a beat onwards. */
export interface Change {
  beat: number;
  chord: Chord | null;
  decision?: Decision;
}

export interface Played {
  midi: number;
  start: number;
  dur: number;
}

/** How long, in seconds, the band books ahead of the speakers (so it can't have heard the last moment). */
const LOOKAHEAD = 0.12;
const STEP = 0.25;

/**
 * The band's chords for a performance of `notes` (beats from the band's start,
 * which is the first note), at `bpm`.
 */
export function followChords(
  notes: readonly Played[],
  bpm: number,
  opts: { style?: HarmonyStyle; mode?: Mode; weights?: Weights } = {},
): Change[] {
  const beatSec = 60 / bpm;
  const h = new Harmonizer(opts.style, opts.mode, opts.weights, () => beatSec);
  const events = notes
    .flatMap((n) => [
      { t: n.start, on: true, midi: n.midi },
      // Lift a hair early, like fingers do, so repeated notes don't overlap.
      { t: n.start + Math.max(0.05, n.dur - 0.05), on: false, midi: n.midi },
    ])
    .sort((a, b) => a.t - b.t || (a.on ? 1 : -1));
  const end = Math.max(...notes.map((n) => n.start + n.dur));
  const ahead = LOOKAHEAD / beatSec;
  const out: Change[] = [];
  let i = 0;
  for (let beat = 0; beat < end; beat += STEP) {
    // The first note starts the band, so it's heard before the first chord.
    const now = Math.max(beat === 0 ? 0 : -1, beat - ahead);
    while (i < events.length && events[i]!.t <= now + 1e-9) {
      const e = events[i++]!;
      if (e.on) h.noteOn(e.midi, 90, e.t, e.t * beatSec);
      else h.noteOff(e.midi, e.t, e.t * beatSec);
    }
    const slotStart = Math.abs(beat / SLOT_BEATS - Math.round(beat / SLOT_BEATS)) < 1e-9;
    const d = slotStart ? h.decide(Math.round(beat / SLOT_BEATS), now, now * beatSec) : h.revise(now);
    if (d) out.push({ beat, chord: d.chord, decision: d });
  }
  return out;
}

export interface Score {
  /** Share of the tune (by time, strong beats counting more) whose note isn't in the chord. */
  outside: number;
  /** Share that really clashes (a semitone from a chord note, or a tritone). */
  clash: number;
  /** Chord changes per bar. */
  changes: number;
}

function weightOf(start: number): number {
  const pos = ((start % 4) + 4) % 4;
  return Math.abs(pos - Math.round(pos)) > 0.1 ? 0.7 : Math.round(pos) % 4 === 0 ? 1.4 : 1;
}

/** Score a tune against a list of chord changes. */
export function scoreChords(notes: readonly Played[], changes: readonly Change[]): Score {
  let total = 0;
  let outside = 0;
  let clash = 0;
  for (const n of notes) {
    const w = weightOf(n.start);
    for (let k = 0; k < changes.length; k++) {
      const a = Math.max(n.start, changes[k]!.beat);
      const b = Math.min(n.start + n.dur, changes[k + 1]?.beat ?? Infinity);
      if (b <= a) continue;
      const len = (b - a) * w;
      total += len;
      const chord = changes[k]!.chord;
      if (!chord) continue;
      if (!chordPcs(chord).includes(pc(n.midi))) outside += len;
      if (noteFit(chord, n.midi) <= -0.8) clash += len;
    }
  }
  const end = Math.max(...notes.map((n) => n.start + n.dur));
  let switches = 0;
  for (let k = 1; k < changes.length; k++) {
    const a = changes[k - 1]!.chord;
    const b = changes[k]!.chord;
    if (a && b && (a.root !== b.root || a.quality !== b.quality)) switches++;
  }
  return { outside: outside / total, clash: clash / total, changes: switches / Math.max(1, end / 4) };
}

/** The tune of a song (right hand, or the top note when both hands play), starting at beat 0. */
export function tuneOf(notes: readonly SongNote[]): Played[] {
  const right = notes.filter((n) => n.hand === 'R');
  const list = (right.length ? right : notes).slice().sort((a, b) => a.start - b.start || b.midi - a.midi);
  const top: Played[] = [];
  for (const n of list)
    if (!top.length || top[top.length - 1]!.start !== n.start) top.push({ midi: n.midi, start: n.start, dur: n.dur });
  const first = top[0]?.start ?? 0;
  return top.map((n) => ({ ...n, start: n.start - first }));
}
