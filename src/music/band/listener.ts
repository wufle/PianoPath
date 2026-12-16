/**
 * What the player has played, in the band's time (beats from the band's first
 * beat), and which notes are the tune and which are chords or bass.
 *
 * A note counts as harmony (the left hand leading the band) when it's part
 * of a chord (three notes together anywhere, or two together low down), or a
 * single low note while the right hand is also busy. A tune played low with
 * one hand still counts as the tune.
 */

export type Role = 'tune' | 'chord';

export interface HeardNote {
  midi: number;
  velocity: number;
  /** Start and end, in beats (end null while held). */
  start: number;
  end: number | null;
  role: Role;
}

/** Notes this close together (seconds) are played as one chord. */
const TOGETHER = 0.07;
/** Below this, a lone note with the right hand busy is a bass note. */
export const BASS_BELOW = 55;
/** Two notes together below this are a left-hand chord. */
const LEFT_BELOW = 60;
/** The tune is somewhere around here and above. */
const TUNE_FROM = 57;
/** Beats a busy right hand counts for. */
const BOTH_HANDS = 4;
/** Beats of history kept. */
const MEMORY = 24;

export interface ChordInput {
  /** Notes of the latest chord or bass note the player gave. */
  midis: number[];
  /** When it was played (beats). */
  start: number;
}

export class Listener {
  notes: HeardNote[] = [];
  /** The latest chord or bass note, if any. */
  chordInput: ChordInput | null = null;

  /** `beatSeconds` says how long a beat is now (to judge notes played together). */
  constructor(private beatSeconds: () => number = () => 0.5) {}

  noteOn(midi: number, velocity: number, beat: number): HeardNote {
    this.noteOff(midi, beat);
    const n: HeardNote = { midi, velocity, start: beat, end: null, role: 'tune' };
    this.notes.push(n);
    this.classify(n);
    this.forget(beat - MEMORY);
    return n;
  }

  noteOff(midi: number, beat: number): void {
    for (const n of this.notes) if (n.midi === midi && n.end === null) n.end = Math.max(n.start, beat);
  }

  private classify(n: HeardNote): void {
    const window = TOGETHER / this.beatSeconds();
    const together = this.notes.filter((o) => Math.abs(o.start - n.start) <= window);
    const low = together.filter((o) => o.midi < LEFT_BELOW);
    let chord: HeardNote[] = [];
    if (together.length >= 3) chord = together;
    else if (low.length >= 2) chord = low;
    else if (n.midi < BASS_BELOW && this.rightHandBusy(n)) chord = [n];
    if (chord.length === 0) return;
    for (const c of chord) c.role = 'chord';
    // Still-held harmony notes from before (a bass note held under a new chord) join in.
    const held = this.notes.filter((o) => o.role === 'chord' && o.end === null && !chord.includes(o));
    const midis = [...new Set([...held, ...chord].map((o) => o.midi))].sort((a, b) => a - b);
    const start = Math.min(...chord.map((c) => c.start));
    this.chordInput = { midis, start };
  }

  private rightHandBusy(n: HeardNote): boolean {
    return this.notes.some(
      (o) => o !== n && o.midi >= TUNE_FROM && (o.end === null || o.end > n.start - BOTH_HANDS) && o.start <= n.start,
    );
  }

  /** Tune notes that overlap beats a–b (a note still held counts as sounding up to `now`). */
  tune(a: number, b: number): HeardNote[] {
    return this.notes.filter((n) => n.role === 'tune' && n.start < b && (n.end ?? Infinity) > a);
  }

  /** Every note still held. */
  held(): HeardNote[] {
    return this.notes.filter((n) => n.end === null);
  }

  private forget(before: number): void {
    if (this.notes.length > 200 || (this.notes[0] && (this.notes[0].end ?? Infinity) < before))
      this.notes = this.notes.filter((n) => (n.end ?? Infinity) >= before);
  }

  reset(): void {
    this.notes = [];
    this.chordInput = null;
  }
}
