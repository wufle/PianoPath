/**
 * A plain band for trying out the band's ears (step 2 of the jam rebuild,
 * replaced by the full arranger later): a steady beat, bass on every beat,
 * and chords on the keys. When the band is still listening at the start of a
 * bar, the keys wait until the chord is settled instead of guessing.
 */
import { chordPcs, sameChord, type Chord } from './chords';
import { leadVoicing, nearest } from './voicing';

export type SketchPart = 'drums' | 'bass' | 'keys';

export interface SketchNote {
  part: SketchPart;
  /** Drum to hit (drums only). */
  kind?: string;
  midis: number[];
  /** Length in 16th-note steps. */
  steps: number;
  velocity: number;
}

const KICK = 'X.......X.x.....';
const SNARE = '....X.......X...';
const HAT = 'x.o.x.o.x.o.x.o.';
const VEL: Record<string, number> = { X: 110, x: 86, o: 56 };

export class SketchArranger {
  private keys: number[] | null = null;
  private root: number | null = null;
  private sounding: Chord | null = null;
  /** The keys are waiting to play the bar's chord. */
  private waiting = false;

  reset(): void {
    this.keys = null;
    this.root = null;
    this.sounding = null;
    this.waiting = false;
  }

  /**
   * What plays on step `pos` (0–15) of a bar, given the chord now, whether
   * the band is still listening, and the parts switched on.
   */
  step(pos: number, chord: Chord | null, tentative: boolean, parts: ReadonlySet<SketchPart>): SketchNote[] {
    const out: SketchNote[] = [];
    if (parts.has('drums')) {
      for (const [kind, line] of [
        ['kick', KICK],
        ['snare', SNARE],
        ['hat', HAT],
      ] as const) {
        const ch = line[pos]!;
        if (VEL[ch]) out.push({ part: 'drums', kind, midis: [], steps: 1, velocity: VEL[ch]! });
      }
    }
    if (!chord) {
      this.sounding = null;
      return out;
    }
    const changed = !sameChord(chord, this.sounding);
    const onBeat = pos % 4 === 0;

    if (parts.has('bass') && (onBeat || changed)) {
      this.root = nearest(chord.root, this.root ?? 36, 28, 45);
      const toBeat = 4 - (pos % 4);
      // On a beat while still listening: short, so a change can follow straight away.
      const steps = onBeat && tentative ? 2 : toBeat;
      out.push({ part: 'bass', midis: [this.root], steps, velocity: onBeat ? (pos === 0 ? 104 : 90) : 96 });
    }

    if (parts.has('keys')) {
      if (pos === 0 || pos === 8) this.waiting = tentative;
      const due = (pos === 0 || pos === 8) && !tentative;
      const late = this.waiting && !tentative;
      if (due || late || (changed && this.keys && !this.waiting && !tentative)) {
        this.keys = leadVoicing(chordPcs(chord), this.keys, 52, 74);
        const toHalf = 8 - (pos % 8);
        out.push({ part: 'keys', midis: this.keys, steps: Math.max(1, toHalf - 1), velocity: pos % 8 === 0 ? 84 : 76 });
        this.waiting = false;
      }
    }
    if (!tentative || !this.sounding) this.sounding = chord;
    return out;
  }
}
