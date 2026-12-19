/**
 * "Make your own song": notes played in Free play are written down with their
 * times, then turned into a play-along song for My songs.
 *
 * With the click on, the beat is known. Without it, the beat is guessed from
 * the gaps between notes (most notes in a made-up tune are one beat long).
 */
import { midiToSong, suggestHands, type HandChoice } from './midiImport';
import type { Song } from './song';

/** One recorded key press, in seconds. */
export interface TakenNote {
  midi: number;
  on: number;
  off: number;
}

/** Writes down key presses as they happen. Times are in seconds (any clock, as long as it's the same one). */
export class NoteRecorder {
  private held = new Map<number, number>();
  private done: TakenNote[] = [];

  noteOn(midi: number, t: number): void {
    // A key pressed again before its "off" arrived: finish the first press.
    this.noteOff(midi, t);
    this.held.set(midi, t);
  }

  noteOff(midi: number, t: number): void {
    const on = this.held.get(midi);
    if (on === undefined) return;
    this.held.delete(midi);
    this.done.push({ midi, on, off: Math.max(t, on + 0.05) });
  }

  get count(): number {
    return this.done.length + this.held.size;
  }

  /** Time of the first note, if any. */
  get firstOn(): number | undefined {
    const all = [...this.done.map((n) => n.on), ...this.held.values()];
    return all.length ? Math.min(...all) : undefined;
  }

  /** Every note so far; keys still held end at `t`. */
  finish(t: number): TakenNote[] {
    for (const midi of [...this.held.keys()]) this.noteOff(midi, t);
    return [...this.done].sort((a, b) => a.on - b.on || a.midi - b.midi);
  }
}

/** Notes starting closer together than this are one chord. */
const CHORD_GAP = 0.06;
const MIN_BEAT = 0.33;
const MAX_BEAT = 1.2;

/** Notes grouped by when they start: notes struck together are one group. */
function chordGroups(notes: readonly TakenNote[]): TakenNote[][] {
  const groups: TakenNote[][] = [];
  for (const n of [...notes].sort((a, b) => a.on - b.on)) {
    const g = groups[groups.length - 1];
    if (g && n.on - g[0]!.on <= CHORD_GAP) g.push(n);
    else groups.push([n]);
  }
  return groups;
}

/** Start times of each note or chord (notes struck together count once). */
export function onsetsOf(notes: readonly TakenNote[]): number[] {
  return chordGroups(notes).map((g) => g[0]!.on);
}

/**
 * Seconds per beat, guessed from the gaps between notes: the middle-sized gap,
 * then the average of the gaps close to it. Kept between ~50 and ~180 beats a
 * minute by doubling or halving.
 */
export function guessBeat(onsets: readonly number[]): number {
  const gaps = onsets
    .slice(1)
    .map((t, i) => t - onsets[i]!)
    .filter((g) => g > 0.08 && g < 4)
    .sort((a, b) => a - b);
  if (gaps.length === 0) return 0.6;
  let beat = gaps[Math.floor(gaps.length / 2)]!;
  const near = gaps.filter((g) => Math.abs(g - beat) <= beat * 0.25);
  beat = near.reduce((a, b) => a + b, 0) / near.length;
  while (beat < MIN_BEAT) beat *= 2;
  while (beat > MAX_BEAT) beat /= 2;
  return beat;
}

const half = (x: number) => Math.round(x * 2) / 2;

/**
 * Where each note falls, in beats, following the player's tempo as it drifts:
 * each note is placed on the half beat nearest to where the beat so far says
 * it should be, then the beat is nudged towards what was played. One wobbly
 * note doesn't move the ones after it, and slowing down (or speeding up) over
 * a song is followed instead of piling up into wrong rhythms.
 */
export function trackBeats(onsets: readonly number[], beat: number): { positions: number[]; beat: number } {
  if (onsets.length === 0) return { positions: [], beat };
  const positions = [0];
  let grid = onsets[0]!; // where the last note "should" have been, on a steady beat
  let b = beat;
  for (let i = 1; i < onsets.length; i++) {
    const t = onsets[i]!;
    let k = half((t - grid) / b);
    if (k <= 0) k = 0.25;
    const expected = grid + k * b;
    const off = t - expected;
    grid = expected + off * 0.5;
    if (k >= 0.5 && k <= 2) b = Math.min(beat * 1.4, Math.max(beat * 0.7, b + (off * 0.3) / k));
    positions.push(positions[i - 1]! + k);
  }
  const last = positions[positions.length - 1]!;
  return { positions, beat: last > 0 ? (onsets[onsets.length - 1]! - onsets[0]!) / last : beat };
}

export interface RecordingOptions {
  id: string;
  title: string;
  /** Which hand plays it; 'split' sends notes below middle C to the left hand. */
  hands: HandChoice;
  /** Beats per minute when the click was on. Without it, the beat is guessed. */
  bpm?: number;
  /** When the click was on: the time (same clock as the notes) of the first beat of the first bar. */
  zero?: number;
  beatsPerBar?: number;
}

/** A good first guess for which hand played: the right, unless the notes go low. */
export function suggestHand(notes: readonly TakenNote[]): HandChoice {
  return suggestHands([{ id: 'rec', name: 'rec', channel: 0, notes: notes.map((n) => ({ ...n, start: 0, dur: 0 })) }])
    .rec!;
}

/** Turn a recording into a play-along song. */
export function recordingToSong(taken: readonly TakenNote[], opts: RecordingOptions): Song {
  // With the click, notes played during the count-in (more than half a beat early) aren't part of the song.
  const notes =
    opts.bpm !== undefined && opts.zero !== undefined
      ? taken.filter((n) => n.on >= opts.zero! - 30 / opts.bpm!)
      : taken;
  if (notes.length === 0) throw new Error('Play some notes first');
  const groups = chordGroups(notes);
  const onsets = groups.map((g) => g[0]!.on);
  const clicked = opts.bpm !== undefined && opts.zero !== undefined;
  const bar = opts.beatsPerBar ?? 4;

  // Into beats, on a half-beat grid (the shortest notes in the course are half a beat).
  let beat: number;
  let positions: number[];
  if (clicked) {
    // With the click, the beat is steady: place each note against it. A note a
    // little early for the first beat counts as on it. Two notes that would land
    // on the same spot keep their order on a finer grid instead.
    beat = 60 / opts.bpm!;
    positions = [];
    let prev = -1;
    for (const t of onsets) {
      const raw = (t - opts.zero!) / beat;
      let start = Math.max(0, half(raw));
      if (start <= prev) start = Math.max(0, Math.round(raw * 4) / 4);
      if (start <= prev) start = prev + 0.25;
      positions.push((prev = start));
    }
  } else {
    ({ positions, beat } = trackBeats(onsets, guessBeat(onsets)));
  }
  const inBeats = groups.flatMap((g, i) =>
    g.map((n) => ({ midi: n.midi, start: positions[i]!, dur: (n.off - n.on) / beat })),
  );

  // Short gaps before the next note are just lifting the finger: fill them so the
  // music reads as one long note instead of a short note and a tiny rest. (Long
  // notes get more room: fingers often leave a long note early.)
  const starts = [...new Set(inBeats.map((n) => n.start))];
  starts.forEach((s, i) => {
    const next = starts[i + 1];
    for (const n of inBeats) {
      if (n.start !== s) continue;
      const end = n.start + n.dur;
      if (next !== undefined && end < next + 0.35 && end > next - Math.max(0.5, (next - s) * 0.4)) n.dur = next - s;
      else n.dur = Math.max(0.5, half(n.dur));
    }
  });
  // The last notes ring on to the end of their bar, unless that's much longer than they were held.
  const lastStart = starts[starts.length - 1]!;
  const barEnd = (Math.floor(lastStart / bar) + 1) * bar;
  for (const n of inBeats)
    if (n.start === lastStart && n.start + n.dur < barEnd && barEnd - n.start <= n.dur * 2) n.dur = barEnd - n.start;

  return midiToSong(
    {
      title: opts.title,
      bpm: 60 / beat,
      beatsPerBar: bar,
      parts: [{ id: 'rec', name: 'rec', channel: 0, notes: inBeats }],
    },
    { id: opts.id, title: opts.title, hands: { rec: opts.hands }, simplify: false, bpm: Math.round(60 / beat) },
  );
}
