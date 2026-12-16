/**
 * The band's musicianship: given the chord and the moment, decide what every
 * band member plays on each 16th-note step.
 *
 * Beyond reading the style's patterns it:
 *  - picks a pattern variation per bar, fills at the ends of sections, and
 *    hi-hat lifts, so the groove doesn't loop like a machine
 *  - voice-leads: each chord moves to the nearest shape from the last one
 *  - walks the jazz bass line, and steps into chord changes it knows are coming
 *  - plays bigger or gentler with the player's energy (0 gentle, 1 normal, 2 big)
 *  - follows gently: while the band is still listening at the start of a bar,
 *    chord players wait and come in once the chord is settled; until the band
 *    knows the key they play open chords (no third)
 *  - makes room: when the player is busy, the chord players play less and the
 *    extras keep quiet; when the player stops, "answer me" parts play a little
 *    phrase back and the drums may add a fill
 *  - adds the style's timing feel (laid-back snares, loose timing)
 *
 * Randomness is seeded, so tests (and a given jam) are repeatable.
 */
import { INTERVALS, chordPcs, isMinorish, pc, sameChord, type Chord } from './chords';
import {
  FILLS,
  GENERIC,
  PERC_LINES,
  PITCHED,
  TIMEKEEPERS,
  steps,
  variants,
  type DrumLines,
  type GuitarVoicing,
  type KeysVoicing,
  type Part,
  type Style,
} from './styles';
import { leadVoicing, nearest } from './voicing';

export type Energy = 0 | 1 | 2;

export interface BandNote {
  part: Part;
  /** Drum or percussion instrument (drums and perc). */
  drum?: string;
  midis: number[];
  /** Length in 16th-note steps. */
  len: number;
  /** 0–127. */
  velocity: number;
  /** Sound the chord's notes one after another, like a strum. */
  strum?: 'down' | 'up';
  /** A short, muted note or stab. */
  short?: boolean;
  /** Grow in slowly (string swells). */
  swell?: boolean;
  /** Stop this part's earlier notes when this one starts. */
  cut: boolean;
  /** Timing feel: play this many milliseconds late (negative = early). */
  delayMs: number;
}

/** What the band knows about the bar it's in. */
export interface BarPlan {
  energy: Energy;
  /** A chorus section: the bigger groove, and the extras come in. */
  chorus: boolean;
  /** Last bar of a section: fill in the second half. */
  fill: boolean;
  /** A one-beat fill at the end of this bar. */
  miniFill: boolean;
  /** Crash cymbal on the downbeat. */
  crash: boolean;
}

/** How the player is playing right now. */
export interface PlayerState {
  /** Notes per second lately. */
  rate: number;
  /** Beats since the player last started a note (Infinity before they have). */
  rest: number;
}

export interface StepInput {
  /** Step counted in 16ths from the first bar. */
  step: number;
  /** Chord now; null keeps everyone but the drums and percussion quiet. */
  chord: Chord | null;
  /** The band is still listening at the start of a bar (carrying on with the last chord). */
  tentative: boolean;
  /** 0–1: below 0.4 the chord players play open chords. */
  confidence: number;
  /** The next bar's chord when it's known (the band picks the chords), for stepping into it. */
  nextChord: Chord | null;
  parts: ReadonlySet<Part>;
  /** Playing style per part (missing = "band", the style's own). */
  options: Partial<Record<Part, string>>;
  plan: BarPlan;
  player: PlayerState;
}

/** Small, fast seeded random numbers (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- voicings

const E_SHAPE: Partial<Record<Chord['quality'], number[]>> = {
  maj: [0, 7, 12, 16, 19, 24],
  min: [0, 7, 12, 15, 19, 24],
  '7': [0, 7, 10, 16, 19, 24],
  m7: [0, 7, 10, 15, 19, 24],
  maj7: [0, 7, 11, 16, 19],
  m7b5: [0, 6, 10, 15],
  '5': [0, 7, 12],
};
const A_SHAPE: Partial<Record<Chord['quality'], number[]>> = {
  maj: [0, 7, 12, 16, 19],
  min: [0, 7, 12, 15, 19],
  '7': [0, 7, 10, 16, 19],
  m7: [0, 7, 10, 15, 19],
  maj7: [0, 7, 11, 16, 19],
  m7b5: [0, 6, 10, 15],
  '5': [0, 7, 12],
};

export interface GuitarChord {
  notes: number[];
  /** Fret the hand is at (barre chords), so the next chord can stay close. */
  fret: number;
}

/**
 * A guitar chord near where the hand already is on the neck: a barre chord
 * with the root on the low E string or the A string, whichever is closer.
 */
export function guitarChord(c: Chord, voicing: GuitarVoicing, prev: GuitarChord | null): GuitarChord {
  if (voicing === 'high')
    return { notes: leadVoicing(chordPcs(c), prev?.notes ?? null, 62, 79), fret: prev?.fret ?? 3 };
  const fret = prev?.fret ?? 3;
  const onE = pc(c.root - 40);
  const onA = pc(c.root - 45);
  const useA = Math.abs(onA - fret) < Math.abs(onE - fret);
  const root = useA ? 45 + onA : 40 + onE;
  const f = useA ? onA : onE;
  if (voicing === 'power' || c.quality === '5') return { notes: [root, root + 7, root + 12], fret: f };
  const shape = (useA ? A_SHAPE : E_SHAPE)[c.quality] ?? INTERVALS[c.quality].map((i) => i + 12).concat(0);
  return { notes: shape.map((i) => root + i).sort((a, b) => a - b), fret: f };
}

// Jazz piano "shell" voicings: third, seventh and ninth, leaving the root to the bass.
const SHELLS: Partial<Record<Chord['quality'], number[]>> = {
  maj: [4, 7, 14],
  min: [3, 7, 14],
  '7': [4, 10, 14],
  m7: [3, 10, 14],
  maj7: [4, 11, 14],
  m7b5: [3, 6, 10],
  '5': [7, 12, 14],
};

export function keysChord(c: Chord, voicing: KeysVoicing, prev: number[] | null): number[] {
  if (voicing === 'shell' && SHELLS[c.quality])
    return leadVoicing(
      SHELLS[c.quality]!.map((i) => c.root + i),
      prev,
      50,
      72,
    );
  return leadVoicing(chordPcs(c), prev, 52, 74);
}

/** Strings: a low root, and the chord moving smoothly on top. */
export function stringsChord(c: Chord, prev: number[] | null, big: boolean): number[] {
  const low = nearest(c.root, prev?.[0] ?? 48, 43, 55);
  const top = leadVoicing(chordPcs(c), prev ? prev.slice(1, 4) : null, 60, 79);
  const out = [low, ...top];
  if (big && top[top.length - 1]! + 12 <= 88) out.push(top[top.length - 1]! + 12);
  return out;
}

/** The horn section: trombone below, trumpet on the top two notes. */
export function hornChord(c: Chord, prev: number[] | null): number[] {
  const pcs = chordPcs(c).slice(0, 3);
  const top = leadVoicing(pcs, prev ? prev.slice(1) : null, 64, 79).slice(-2);
  const low = nearest(isMinorish(c) || pcs.length < 3 ? c.root : pcs[1]!, prev?.[0] ?? 55, 50, 61);
  return [low, ...top];
}

/** An open chord (no third) for when the band isn't sure: root and fifth, maybe the octave. */
export function openChord(c: Chord): Chord {
  return { root: c.root, quality: '5' };
}

const BASS_RANGE: [number, number] = [28, 52];

function interval(c: Chord, ch: string): number | null {
  const iv = INTERVALS[c.quality];
  switch (ch) {
    case 'R':
      return 0;
    case '3':
      return iv.includes(3) ? 3 : iv.includes(4) ? 4 : 7;
    case '5':
      return iv.includes(6) ? 6 : 7;
    case '6':
      return 9;
    case '7':
      return iv[3] ?? 10;
    case '8':
      return 12;
    case 'L':
      return -5;
    default:
      return null;
  }
}

// ---------------------------------------------------------------- pattern helpers

const DRUM_VELOCITY: Record<string, number> = { X: 114, x: 90, o: 54, g: 32 };
const isNote = (ch: string | undefined) => !!ch && ch !== '-' && ch !== '.';

function holds(p: string, i: number): number {
  let n = 1;
  while (i + n < p.length && p[i + n] === '-') n++;
  return n;
}

/** If step i is inside a held note (not its start), where that note started. */
function heldFrom(p: string, i: number): number | null {
  if (p[i] !== '-') return null;
  let j = i;
  while (j > 0 && p[j] === '-') j--;
  return isNote(p[j]) ? j : null;
}

/**
 * A gentler version of a pattern: only the first note of each half bar (or
 * each beat, for picked notes), held on.
 */
export function sparse(p: string): string {
  const block = /[1-6]/.test(p) ? 4 : 8;
  const out = Array.from(p, () => '.');
  for (let b = 0; b < p.length; b += block) {
    for (let i = b; i < Math.min(b + block, p.length); i++) {
      if (!isNote(p[i])) continue;
      out[i] = p[i]!;
      if (p[i] !== 'c') for (let j = i + 1; j < Math.min(b + block, p.length); j++) out[j] = '-';
      break;
    }
  }
  return out.join('');
}

function pickLines(lines: DrumLines, keep: readonly string[]): DrumLines {
  const out: DrumLines = {};
  for (const k of keep) if (lines[k]) out[k] = lines[k];
  return out;
}

const ENERGY_VELOCITY = [0.74, 0.9, 1.06];
/** Notes per second above which the player counts as busy (the band makes room). */
export const BUSY_RATE = 3;
/** Beats of quiet after which "answer me" parts reply. */
export const ANSWER_AFTER = 1.5;

// Rhythms for answering phrases: [start step, length in steps] within two beats.
const ANSWER_RHYTHMS: readonly (readonly [number, number])[][] = [
  [
    [0, 2],
    [2, 2],
    [4, 4],
  ],
  [
    [0, 1],
    [1, 1],
    [2, 2],
    [4, 2],
    [6, 2],
  ],
  [
    [0, 3],
    [3, 1],
    [4, 4],
  ],
  [
    [0, 2],
    [3, 1],
    [4, 1],
    [6, 2],
  ],
];
const HORN_RHYTHMS: readonly (readonly [number, number])[][] = [
  [
    [0, 1],
    [3, 1],
    [6, 2],
  ],
  [
    [0, 2],
    [2, 1],
    [4, 4],
  ],
];

interface BarState {
  drums: DrumLines;
  fill: DrumLines | null;
  fillFrom: number;
  perc: DrumLines;
  /** Pattern per pitched part (empty: silent this bar). */
  patterns: Partial<Record<Part, string>>;
  lift: boolean;
}

interface Answer {
  part: Part;
  /** Step → notes to play. */
  notes: Map<number, { midis: number[]; len: number; short: boolean }>;
  end: number;
}

// ---------------------------------------------------------------- the arranger

export class Arranger {
  private random: () => number;
  private bar: BarState | null = null;
  private barIndex = -1;
  private ranges: Partial<Record<Part, [number, number]>> = {};
  private last: {
    bass: number | null;
    root: number | null;
    guitar: GuitarChord | null;
    keys: number[] | null;
    strings: number[] | null;
    horns: number[] | null;
    sparkle: number[] | null;
    singers: number[] | null;
  } = { bass: null, root: null, guitar: null, keys: null, strings: null, horns: null, sparkle: null, singers: null };
  private walkUp = true;
  /** Hits a part skipped while the band was listening, to play once the chord is settled. */
  private skipped: Partial<Record<Part, { ch: string; len: number; from: number }>> = {};
  private sounding: Chord | null = null;
  private answers: Answer[] = [];
  private answeredRest = false;

  constructor(
    private style: Style,
    seed = 1,
  ) {
    this.random = seeded(seed);
  }

  setStyle(style: Style): void {
    this.style = style;
    this.bar = null;
    this.barIndex = -1;
  }

  /** The notes each pitched part sounds best in (from its instrument). */
  setRange(part: Part, range: [number, number]): void {
    this.ranges[part] = range;
  }

  reset(): void {
    this.bar = null;
    this.barIndex = -1;
    this.last = {
      bass: null,
      root: null,
      guitar: null,
      keys: null,
      strings: null,
      horns: null,
      sparkle: null,
      singers: null,
    };
    this.skipped = {};
    this.sounding = null;
    this.answers = [];
    this.answeredRest = false;
  }

  private option(input: StepInput, part: Part): string {
    return input.options[part] ?? 'band';
  }

  /** Choose this bar's grooves, variations and fill. */
  private planBar(index: number, input: StepInput): BarState {
    const s = this.style;
    const { plan } = input;
    const busy = input.player.rate > BUSY_RATE;
    const drumOpt = this.option(input, 'drums');
    const drums = plan.energy === 0 ? s.drums.soft : plan.chorus || plan.energy === 2 ? s.drums.chorus : s.drums.verse;
    const pick = (list: string[]) =>
      list.length === 1 || index % 2 === 0 ? list[0]! : list[Math.floor(this.random() * list.length)]!;
    const patterns: Partial<Record<Part, string>> = {};
    for (const part of PITCHED) {
      const opt = this.option(input, part);
      if (opt === 'answer') continue;
      const own = s[part as 'bass' | 'guitar' | 'keys' | 'strings' | 'horns' | 'sparkle' | 'singers'];
      const extra = 'when' in own ? own.when : 'always';
      if (opt === 'band') {
        // Extras play in the big moments only, and keep quiet while the player is busy.
        const on =
          extra === 'always' ||
          (extra === 'chorus' && (plan.chorus || plan.energy === 2)) ||
          (extra === 'big' && plan.energy === 2);
        if (!on || (busy && extra !== 'always' && part !== 'bass')) continue;
      }
      const source = opt === 'band' ? own.pattern : (GENERIC[part]?.[opt] ?? own.pattern);
      let p = pick(variants(source));
      // Gentle moments, and a busy player, get a simpler part from the chord players.
      if (plan.energy === 0 || (busy && opt === 'band' && part !== 'bass')) p = sparse(p);
      patterns[part] = p;
    }
    const percOpt = this.option(input, 'perc');
    let perc = percOpt === 'band' ? s.perc : (PERC_LINES[percOpt] ?? s.perc);
    if (plan.energy === 0) perc = pickLines(perc, Object.keys(perc).slice(0, 1));
    // Simple drums never fill; big-fill drums also fill at the end of most other bars.
    const resting = input.player.rest >= 2 && input.player.rest < 12;
    const extraFill = drumOpt === 'busy' && !plan.fill && !plan.miniFill && index % 2 === 1 && this.random() < 0.5;
    const filling =
      drumOpt !== 'simple' && (plan.fill || plan.miniFill || extraFill || (resting && this.random() < 0.5));
    const fills = FILLS[s.fills];
    const fill = filling ? fills[Math.floor(this.random() * fills.length)]! : null;
    const fillFrom = plan.fill ? (s.fills === 'dance' ? 0 : 8) : 12;
    const lift =
      s.lift &&
      drumOpt !== 'simple' &&
      plan.energy >= 1 &&
      index % 2 === 1 &&
      !!drums.hat &&
      !drums.open &&
      this.random() < (drumOpt === 'busy' ? 0.9 : 0.6);
    return { drums, fill, fillFrom, perc, patterns, lift };
  }

  /** Everything the band plays on one step. */
  step(input: StepInput): BandNote[] {
    const pos = ((input.step % 16) + 16) % 16;
    const index = Math.floor(input.step / 16);
    if (!this.bar || index !== this.barIndex) {
      this.bar = this.planBar(index, input);
      this.barIndex = index;
    }
    const out: BandNote[] = [];
    if (input.parts.has('drums')) this.drums(input, pos, out);
    if (input.parts.has('perc')) this.perc(input, out);
    if (!input.chord) {
      this.sounding = null;
      return out;
    }
    const changed = !!this.sounding && !sameChord(input.chord, this.sounding);
    const settled = !input.tentative;
    for (const part of PITCHED) if (input.parts.has(part)) this.part(part, input, pos, changed, out);
    this.answer(input, out);
    if (settled || !this.sounding) this.sounding = input.chord;
    return out;
  }

  private delay(kind: string, looseness = 1): number {
    const s = this.style;
    return (s.feel[kind] ?? 0) + (this.random() - 0.5) * 2 * s.loose * looseness;
  }

  private velocity(base: number, energy: Energy): number {
    const v = base * ENERGY_VELOCITY[energy]! * (0.94 + this.random() * 0.12);
    return Math.max(1, Math.min(127, Math.round(v)));
  }

  private drums(input: StepInput, pos: number, out: BandNote[]): void {
    const bar = this.bar!;
    const { plan } = input;
    const opt = this.option(input, 'drums');
    const filling = !!bar.fill && pos >= bar.fillFrom;
    let lines = bar.drums;
    if (filling) lines = { ...pickLines(bar.drums, this.style.fills === 'rock' ? [] : TIMEKEEPERS), ...bar.fill! };
    for (const [kind, raw] of Object.entries(lines) as [string, string][]) {
      const p = steps(raw);
      const ch = p[input.step % p.length];
      if (!ch || !(ch in DRUM_VELOCITY)) continue;
      // Simple drums: no ghost notes or quiet in-between hi-hats.
      if (opt === 'simple' && (ch === 'g' || (ch === 'o' && (kind === 'hat' || kind === 'ride') && pos % 4 !== 0)))
        continue;
      const drum = bar.lift && kind === 'hat' && pos === 14 ? 'open' : kind;
      const looseness = kind === 'hat' || kind === 'ride' || kind === 'pedal' ? 0.5 : 1;
      out.push({
        part: 'drums',
        drum,
        midis: [],
        len: 1,
        velocity: this.velocity(DRUM_VELOCITY[ch]!, plan.energy),
        cut: false,
        delayMs: this.delay(kind, looseness),
      });
    }
    // Big fills: quiet ghost notes on the snare between the beats.
    if (
      opt === 'busy' &&
      !filling &&
      plan.energy > 0 &&
      pos % 2 === 1 &&
      lines.snare &&
      !isNote(steps(lines.snare)[input.step % 16]) &&
      this.random() < 0.16
    )
      out.push({
        part: 'drums',
        drum: 'snare',
        midis: [],
        len: 1,
        velocity: this.velocity(30, plan.energy),
        cut: false,
        delayMs: this.delay('snare'),
      });
    if (plan.crash && pos === 0) {
      out.push({ part: 'drums', drum: 'crash', midis: [], len: 1, velocity: 108, cut: false, delayMs: 0 });
      if (!out.some((n) => n.drum === 'kick'))
        out.push({ part: 'drums', drum: 'kick', midis: [], len: 1, velocity: 108, cut: false, delayMs: 0 });
    }
  }

  private perc(input: StepInput, out: BandNote[]): void {
    for (const [kind, raw] of Object.entries(this.bar!.perc) as [string, string][]) {
      const ch = steps(raw)[input.step % 16];
      if (!ch || !(ch in DRUM_VELOCITY)) continue;
      out.push({
        part: 'perc',
        drum: kind,
        midis: [],
        len: 1,
        velocity: this.velocity(DRUM_VELOCITY[ch]! * 0.9, input.plan.energy),
        cut: false,
        delayMs: this.delay(kind, 0.8),
      });
    }
  }

  private part(part: Part, input: StepInput, pos: number, changed: boolean, out: BandNote[]): void {
    const p = this.bar!.patterns[part];
    if (!p) return;
    const i = input.step % p.length;
    const ch = p[i]!;
    // The bass always plays (short while the band listens, so a change can follow at once).
    const waits = part !== 'bass' && input.tentative;
    if (isNote(ch)) {
      if (waits) {
        this.skipped[part] = { ch, len: holds(p, i), from: pos };
        return;
      }
      const note = this.note(part, ch, holds(p, i), input, pos, p, i);
      if (note)
        out.push(part === 'bass' && input.tentative && pos % 4 === 0 ? { ...note, len: Math.min(note.len, 2) } : note);
      delete this.skipped[part];
      return;
    }
    // The chord is settled: play the hit that was waiting, for what's left of it.
    const waiting = this.skipped[part];
    if (!input.tentative && waiting) {
      delete this.skipped[part];
      // Only if it's still soon after (a late strum sounds right; a very late one doesn't).
      if (pos - waiting.from <= 4) {
        const note = this.note(part, waiting.ch, Math.max(1, waiting.len - (pos - waiting.from)), input, pos, p, i);
        if (note) out.push({ ...note, cut: true });
      }
      return;
    }
    if (changed && !waits) {
      // The chord changed under a held note: play the new chord for the rest of it.
      const from = heldFrom(p, i);
      if (from !== null) {
        const note = this.note(part, p[from]!, holds(p, from) - (i - from), input, pos, p, from);
        if (note) out.push({ ...note, velocity: Math.round(note.velocity * 0.85), cut: true });
      } else if (part === 'bass') {
        const note = this.note(part, 'R', Math.max(1, 4 - (pos % 4)), input, pos, p, i);
        if (note) out.push(note);
      }
    }
  }

  private range(part: Part, fallback: [number, number]): [number, number] {
    return this.ranges[part] ?? fallback;
  }

  private note(
    part: Part,
    ch: string,
    len: number,
    input: StepInput,
    pos: number,
    p: string,
    i: number,
  ): BandNote | null {
    const open = input.chord!.quality === '5' || input.confidence < 0.4;
    const chord = open ? openChord(input.chord!) : input.chord!;
    const energy = input.plan.energy;
    const big = energy === 2 || input.plan.chorus;
    if (part === 'bass') {
      const midi = this.bassNote(ch, input, pos, p, i);
      if (midi === null) return null;
      return {
        part,
        midis: [midi],
        len,
        velocity: this.velocity(pos % 4 === 0 ? 100 : 86, energy),
        cut: true,
        delayMs: this.delay('bass', 0.5),
      };
    }
    let voicing: number[];
    switch (part) {
      case 'guitar':
        voicing = (this.last.guitar = guitarChord(chord, open ? 'power' : this.style.guitar.voicing, this.last.guitar))
          .notes;
        break;
      case 'keys':
        voicing = this.last.keys = keysChord(chord, this.style.keys.voicing, this.last.keys);
        break;
      case 'strings':
        voicing = this.last.strings = stringsChord(chord, this.last.strings, big);
        break;
      case 'horns':
        if (open) return null;
        voicing = this.last.horns = hornChord(chord, this.last.horns);
        break;
      case 'sparkle': {
        if (open) return null;
        const [lo, hi] = this.range('sparkle', [72, 96]);
        voicing = this.last.sparkle = leadVoicing(chordPcs(chord), this.last.sparkle, Math.max(lo, hi - 19), hi);
        break;
      }
      default: {
        const [lo, hi] = this.range('singers', [55, 79]);
        voicing = this.last.singers = leadVoicing(chordPcs(chord).slice(0, 3), this.last.singers, lo, hi);
      }
    }
    const note = comp(part, ch, len, voicing);
    if (!note) return null;
    const soft = part === 'strings' || part === 'singers' ? Math.min(note.velocity, big ? 80 : 68) : note.velocity;
    const swell = part === 'strings' && this.option(input, 'strings') === 'swell';
    const short = note.short || (part === 'strings' && this.option(input, 'strings') === 'pulse');
    return { ...note, short, swell, velocity: this.velocity(soft, energy), delayMs: this.delay('chords', 0.6) };
  }

  /** The bass line: pattern notes on a smoothly chosen root, walking lines, and steps into chords it knows are coming. */
  private bassNote(ch: string, input: StepInput, pos: number, p: string, i: number): number | null {
    const chord = input.chord!;
    const [lo, hi] = this.range('bass', BASS_RANGE);
    const prevRoot = this.last.root ?? 36;
    if (this.last.root === null || pc(this.last.root) !== chord.root || pos === 0)
      this.last.root =
        ch === 'W' && this.last.bass !== null
          ? nearest(chord.root, this.last.bass, lo, hi)
          : nearest(chord.root, prevRoot, lo, Math.min(hi, lo + 14));
    const root = this.last.root;
    let midi: number | null;
    if (ch === 'W') midi = this.walk(input, pos, lo, hi);
    else if (ch === 'a') midi = input.nextChord ? nearest(input.nextChord.root, root, lo, hi) - 1 : root;
    else {
      const iv = interval(chord, ch);
      midi = iv === null ? null : root + iv;
      const lastInBar = !p
        .slice(i + 1, 16)
        .split('')
        .some(isNote);
      const next = input.nextChord;
      if (
        midi !== null &&
        pos >= 12 &&
        lastInBar &&
        next &&
        !sameChord(next, chord) &&
        this.random() < this.approach(input)
      ) {
        const target = nearest(next.root, root, lo, hi);
        const r = this.random();
        midi = r < 0.6 ? target - 1 : r < 0.85 ? target + 1 : target + 7 <= hi ? target + 7 : target - 5;
      }
    }
    if (midi !== null) {
      while (midi < lo) midi += 12;
      while (midi > hi) midi -= 12;
      this.last.bass = midi;
    }
    return midi;
  }

  private approach(input: StepInput): number {
    const opt = this.option(input, 'bass');
    return opt === 'long' ? 0 : opt === 'walking' ? 1 : this.style.bass.approach;
  }

  /** One beat of a walking bass line: root on a new chord, a step into a known next chord, chord notes between. */
  private walk(input: StepInput, pos: number, lo: number, hi: number): number {
    const chord = input.chord!;
    const prev = this.last.bass ?? this.last.root!;
    if (pos === 0 || this.last.bass === null) return this.last.root!;
    const next = input.nextChord;
    if (pos === 12 && next && !sameChord(next, chord)) {
      const target = nearest(next.root, prev, lo, hi);
      if (this.random() < 0.2) return target + 7 <= hi ? target + 7 : target - 5;
      return prev > target ? target + 1 : target - 1;
    }
    const tones = [...INTERVALS[chord.quality], 9, 14].map((x) => pc(chord.root + x));
    const options: number[] = [];
    for (let m = lo; m <= hi; m++) if (tones.includes(pc(m)) && m !== prev) options.push(m);
    if (prev >= hi - 4) this.walkUp = false;
    if (prev <= lo + 4) this.walkUp = true;
    const ahead = options.filter((m) => (this.walkUp ? m > prev : m < prev));
    const pool = ahead.length ? ahead : options;
    return pool.reduce((best, m) => (Math.abs(m - prev) < Math.abs(best - prev) ? m : best));
  }

  /**
   * "Answer me": when the player stops, parts set to answer play a short
   * phrase back on the chord (aligned to the next eighth note), and stop as
   * soon as the player starts again.
   */
  private answer(input: StepInput, out: BandNote[]): void {
    const { rest } = input.player;
    if (rest < 0.5) {
      this.answers = [];
      this.answeredRest = false;
    }
    const answering = PITCHED.filter((p) => input.parts.has(p) && this.option(input, p) === 'answer');
    if (
      answering.length &&
      !this.answeredRest &&
      rest >= ANSWER_AFTER &&
      rest < 16 &&
      input.step % 2 === 0 &&
      !input.tentative
    ) {
      this.answeredRest = true;
      answering.forEach((part, k) => this.answers.push(this.phrase(part, input, input.step + k * 8)));
    }
    for (const a of this.answers) {
      const n = a.notes.get(input.step);
      if (n)
        out.push({
          part: a.part,
          midis: n.midis,
          len: n.len,
          velocity: this.velocity(88, input.plan.energy),
          short: n.short,
          cut: true,
          delayMs: this.delay('chords', 0.6),
        });
    }
    this.answers = this.answers.filter((a) => a.end > input.step);
  }

  private phrase(part: Part, input: StepInput, start: number): Answer {
    const chord = input.chord!;
    const notes = new Map<number, { midis: number[]; len: number; short: boolean }>();
    if (part === 'horns') {
      const rhythm = HORN_RHYTHMS[Math.floor(this.random() * HORN_RHYTHMS.length)]!;
      const v = (this.last.horns = hornChord(chord, this.last.horns));
      for (const [at, len] of rhythm) notes.set(start + at, { midis: v, len, short: len <= 1 });
      return { part, notes, end: start + 8 };
    }
    if (part === 'singers') {
      const [lo, hi] = this.range('singers', [55, 79]);
      const v = (this.last.singers = leadVoicing(chordPcs(chord).slice(0, 3), this.last.singers, lo, hi));
      notes.set(start, { midis: v, len: 8, short: false });
      return { part, notes, end: start + 8 };
    }
    // A little tune from the chord's notes and the steps between (major or minor pentatonic around the root).
    const [lo, hi] = this.range(part, part === 'sparkle' ? [72, 96] : [60, 84]);
    const scale = (isMinorish(chord) ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]).map((x) => pc(chord.root + x));
    const pool: number[] = [];
    for (let m = Math.max(lo, hi - 17); m <= hi; m++) if (scale.includes(pc(m))) pool.push(m);
    const rhythm = ANSWER_RHYTHMS[Math.floor(this.random() * ANSWER_RHYTHMS.length)]!;
    let at = Math.floor(this.random() * pool.length);
    const up = this.random() < 0.5;
    rhythm.forEach(([s, len], k) => {
      // The last note lands on a chord note.
      let m = pool[Math.max(0, Math.min(pool.length - 1, at))]!;
      if (k === rhythm.length - 1) m = nearest(chordPcs(chord)[Math.floor(this.random() * 3)]!, m, lo, hi);
      notes.set(start + s, { midis: [m], len, short: false });
      at += up ? 1 : -1;
      if (at >= pool.length || at < 0) at = Math.floor(pool.length / 2);
    });
    return { part, notes, end: start + 8 };
  }

  /** The last chord, held: crash, bass and everyone ringing out. */
  ending(chord: Chord | null, parts: ReadonlySet<Part>): BandNote[] {
    const out: BandNote[] = [];
    if (parts.has('drums')) {
      out.push({ part: 'drums', drum: 'crash', midis: [], len: 1, velocity: 118, cut: false, delayMs: 0 });
      out.push({ part: 'drums', drum: 'kick', midis: [], len: 1, velocity: 116, cut: false, delayMs: 0 });
    }
    if (!chord) return out;
    const ring = 40;
    const hit = (part: Part, midis: number[], velocity: number, strum?: 'down') =>
      out.push({ part, midis, len: ring, velocity, strum, cut: true, delayMs: 0 });
    if (parts.has('bass')) {
      const [lo, hi] = this.range('bass', BASS_RANGE);
      hit('bass', [nearest(chord.root, this.last.root ?? 36, lo, Math.min(hi, lo + 14))], 108);
    }
    if (parts.has('guitar'))
      hit(
        'guitar',
        guitarChord(chord, this.style.guitar.voicing === 'power' ? 'power' : 'open', this.last.guitar).notes,
        108,
        'down',
      );
    if (parts.has('keys')) hit('keys', keysChord(chord, 'close', this.last.keys), 100);
    if (parts.has('strings')) hit('strings', stringsChord(chord, this.last.strings, true), 84);
    if (parts.has('horns')) hit('horns', hornChord(chord, this.last.horns), 96);
    if (parts.has('singers')) {
      const [lo, hi] = this.range('singers', [55, 79]);
      hit('singers', leadVoicing(chordPcs(chord).slice(0, 3), this.last.singers, lo, hi), 80);
    }
    if (parts.has('sparkle')) {
      const [, hi] = this.range('sparkle', [72, 96]);
      hit('sparkle', [nearest(chord.root, hi - 6, hi - 18, hi)], 80);
    }
    return out;
  }
}

function comp(part: Part, ch: string, len: number, voicing: number[]): Omit<BandNote, 'delayMs'> | null {
  if (/[1-6]/.test(ch)) {
    const midi = voicing[(Number(ch) - 1) % voicing.length]!;
    return { part, midis: [midi], len, velocity: 92, cut: false };
  }
  const root = voicing[0]!;
  switch (ch) {
    case 'X':
      return { part, midis: voicing, len, velocity: 100, strum: 'down', cut: true };
    case 'x':
      return { part, midis: voicing, len, velocity: 84, strum: 'down', cut: true };
    case 'u':
      return { part, midis: voicing.slice(-3), len, velocity: 64, strum: 'up', cut: true };
    case 'c':
      return { part, midis: voicing, len, velocity: 86, strum: 'down', short: true, cut: true };
    case 'r':
      return { part, midis: [root, root + 7], len, velocity: 88, strum: 'down', cut: true };
    case 'p':
      return { part, midis: [root, root + 9], len, velocity: 82, strum: 'down', cut: true };
    default:
      return null;
  }
}

// ---------------------------------------------------------------- following the player's energy

/**
 * How much the player is playing: notes per second (recent ones count most)
 * and how hard. Turned into three levels, with some stickiness so the band
 * doesn't flip back and forth. Times in seconds.
 */
export class EnergyMeter {
  private rate = 0;
  private loud = 0.6;
  private last = 0;
  private lastNote = -Infinity;

  /** Seconds over which playing is averaged. */
  constructor(private window = 4) {}

  private decay(t: number): void {
    const dt = Math.max(0, t - this.last);
    this.last = Math.max(this.last, t);
    this.rate *= Math.exp(-dt / this.window);
  }

  noteOn(velocity: number, t: number): void {
    this.decay(t);
    this.rate += 1 / this.window;
    this.loud = this.loud * 0.85 + (velocity / 127) * 0.15;
    this.lastNote = t;
  }

  /** Recent notes per second. */
  notesPerSecond(t: number): number {
    this.decay(t);
    return this.rate;
  }

  /** Recent notes per second, nudged by how hard they're played. */
  score(t: number): number {
    this.decay(t);
    return this.rate * (0.75 + (this.loud - 0.6) * 1.2);
  }

  /** The level to play at, given the current one. */
  level(t: number, current: Energy): Energy {
    const s = this.score(t);
    if (t - this.lastNote > 6) return 0;
    if (current === 0) return s > 0.9 ? (s > 3.4 ? 2 : 1) : 0;
    if (current === 1) return s > 3.4 ? 2 : s < 0.35 ? 0 : 1;
    return s < 2.4 ? (s < 0.35 ? 0 : 1) : 2;
  }

  reset(): void {
    this.rate = 0;
    this.loud = 0.6;
    this.lastNote = -Infinity;
  }
}
