/**
 * The band's musicianship: given the chord and the moment, decide what every
 * band member plays on each 16th-note step.
 *
 * Beyond reading the genre's patterns it:
 *  - picks a pattern variation per bar, fills at the ends of sections, and
 *    hi-hat lifts, so the groove doesn't loop like a machine
 *  - voice-leads: each chord moves to the nearest shape from the last one
 *  - walks the jazz bass line beat by beat, and steps into chord changes
 *  - plays bigger or gentler with the player's energy (0 gentle, 1 normal, 2 big)
 *  - adds the genre's timing feel (laid-back snares, loose timing)
 *  - adds more or fewer extras per band member ("flair": simple, normal,
 *    fancy): fills and ghost notes, steps into chords, off-beat strums
 *
 * Randomness is seeded, so tests (and a given jam) are repeatable.
 */
import {
  FILLS,
  TIMEKEEPERS,
  steps,
  variants,
  type BassSound,
  type DrumKind,
  type DrumLines,
  type Genre,
  type GuitarVoicing,
  type Instrument,
  type KeysVoicing,
} from './genres';
import { INTERVALS, chordPcs, pc, sameChord, type Flair, type JamChord } from './jam';

export type Energy = 0 | 1 | 2;

export interface BandNote {
  inst: Instrument;
  /** For drums. */
  drum?: DrumKind;
  midis: number[];
  /** Length in 16th-note steps. */
  len: number;
  /** 0–127. */
  velocity: number;
  /** Order to sound the notes of a chord, like a guitar strum. */
  strum?: 'down' | 'up';
  /** A short, muted hit. */
  short?: boolean;
  /** Stop this instrument's earlier notes when this one starts. */
  cut: boolean;
  /** Timing feel: play this many milliseconds late (negative = early). */
  delayMs: number;
}

/** What the band knows about the bar it's in. */
export interface BarPlan {
  energy: Energy;
  /** A chorus section: the bigger groove. */
  chorus: boolean;
  /** Last bar of a section: fill in the second half. */
  fill: boolean;
  /** A one-beat fill at the end of this bar. */
  miniFill: boolean;
  /** Crash cymbal on the downbeat. */
  crash: boolean;
}

export interface StepInput {
  /** Step counted in 16ths from the first bar. */
  step: number;
  /** Chord at this step; null keeps everyone but the drums quiet. */
  chord: JamChord | null;
  /** Chord one beat later (walking bass aims for it). */
  nextBeat: JamChord | null;
  /** Chord at the start of the next bar (for stepping into changes). */
  nextBar: JamChord | null;
  /** The chord is different from the step before. */
  changed: boolean;
  parts: ReadonlySet<Instrument>;
  plan: BarPlan;
  /** Extras per band member (missing = normal). */
  flair?: Partial<Record<Instrument, Flair>>;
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

/** Chord notes stacked upwards from the first one at or above `low`. */
export function closeVoicing(pcs: readonly number[], low: number): number[] {
  return pcs.map((p) => low + pc(p - low)).sort((a, b) => a - b);
}

/** The pitch with class `p` nearest to `target` (ties go down), kept inside lo–hi. */
export function nearest(p: number, target: number, lo: number, hi: number): number {
  let best = lo + pc(p - lo);
  for (let m = best; m <= hi; m += 12) if (Math.abs(m - target) < Math.abs(best - target)) best = m;
  return best;
}

function movement(a: readonly number[], b: readonly number[]): number {
  if (a.length === b.length) return a.reduce((s, x, i) => s + Math.abs(x - b[i]!), 0);
  // Different sizes: each new note to its closest old note.
  return a.reduce((s, x) => s + Math.min(...b.map((y) => Math.abs(x - y))), 0) + 2;
}

/**
 * The inversion of a chord, inside lo–hi, that moves least from the last
 * chord, like a pianist who keeps their hand in one place. With no last
 * chord, the one nearest the middle of the range.
 */
export function leadVoicing(pcs: readonly number[], prev: readonly number[] | null, lo: number, hi: number): number[] {
  const seen = new Set<string>();
  const options: number[][] = [];
  for (let start = lo; start < lo + 12; start++) {
    const v = closeVoicing(pcs, start);
    const id = v.join();
    if (v[v.length - 1]! <= hi && !seen.has(id)) {
      seen.add(id);
      options.push(v);
    }
  }
  if (options.length === 0) return closeVoicing(pcs, lo);
  const centre = (lo + hi) / 2;
  const mid = (v: readonly number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const cost = (v: number[]) =>
    (prev?.length ? movement(v, prev) : 0) + Math.abs(mid(v) - centre) * (prev?.length ? 0.15 : 1);
  return options.reduce((best, v) => (cost(v) < cost(best) ? v : best));
}

// Guitar chord shapes: barre chords with the root on the low E string ("E shape") or the A string ("A shape").
const E_SHAPE: Record<JamChord['quality'], number[]> = {
  maj: [0, 7, 12, 16, 19, 24],
  min: [0, 7, 12, 15, 19, 24],
  '7': [0, 7, 10, 16, 19, 24],
  m7: [0, 7, 10, 15, 19, 24],
  maj7: [0, 7, 11, 16, 19],
  m7b5: [0, 6, 10, 15],
  '5': [0, 7, 12],
};
const A_SHAPE: Record<JamChord['quality'], number[]> = {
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
 * A guitar chord near where the hand already is on the neck. Barre chords
 * can have the root on the low E string or the A string; the one with the
 * closest fret wins, like F (1st fret, E string) to C (3rd fret, A string).
 */
export function guitarChord(c: JamChord, voicing: GuitarVoicing, prev: GuitarChord | null): GuitarChord {
  if (voicing === 'high')
    return { notes: leadVoicing(chordPcs(c), prev?.notes ?? null, 62, 79), fret: prev?.fret ?? 3 };
  const fret = prev?.fret ?? 3;
  // Root fret on the E string (open E = 40) and the A string (open A = 45), within the first 11 frets.
  const onE = pc(c.root - 40);
  const onA = pc(c.root - 45);
  const useA = Math.abs(onA - fret) < Math.abs(onE - fret);
  const root = useA ? 45 + onA : 40 + onE;
  const f = useA ? onA : onE;
  if (voicing === 'power') return { notes: [root, root + 7, root + 12], fret: f };
  return { notes: (useA ? A_SHAPE : E_SHAPE)[c.quality].map((i) => root + i), fret: f };
}

// Jazz piano "shell" voicings: third, seventh and ninth, leaving the root to the bass.
const SHELLS: Record<JamChord['quality'], number[]> = {
  maj: [4, 7, 14],
  min: [3, 7, 14],
  '7': [4, 10, 14],
  m7: [3, 10, 14],
  maj7: [4, 11, 14],
  m7b5: [3, 6, 10],
  '5': [7, 12, 14],
};

export function keysChord(c: JamChord, voicing: KeysVoicing, prev: number[] | null): number[] {
  const pcs = voicing === 'shell' ? SHELLS[c.quality].map((i) => c.root + i) : chordPcs(c);
  return voicing === 'shell' ? leadVoicing(pcs, prev, 50, 72) : leadVoicing(pcs, prev, 52, 74);
}

/** Strings: a low root, and the chord moving smoothly on top. */
export function stringsChord(c: JamChord, prev: number[] | null, big: boolean): number[] {
  const low = nearest(c.root, prev?.[0] ?? 48, 43, 55);
  const top = leadVoicing(chordPcs(c), prev ? prev.slice(1, 4) : null, 60, 79);
  const out = [low, ...top];
  if (big && top[top.length - 1]! + 12 <= 88) out.push(top[top.length - 1]! + 12);
  return out;
}

const BASS_RANGE: Record<BassSound, [number, number]> = {
  finger: [28, 52],
  upright: [28, 50],
  synth: [33, 55],
  sub: [28, 45],
};

function interval(c: JamChord, ch: string): number | null {
  const iv = INTERVALS[c.quality];
  switch (ch) {
    case 'R':
      return 0;
    case '3':
      return iv[1] === 7 ? 4 : iv[1]!;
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
 * each beat, for picked notes), held on. A walking bass slows to half notes.
 */
export function sparse(p: string): string {
  const block = /[1-6]/.test(p) ? 4 : 8;
  const out = Array.from(p, () => '.');
  for (let b = 0; b < p.length; b += block) {
    for (let i = b; i < Math.min(b + block, p.length); i++) {
      if (!isNote(p[i])) continue;
      out[i] = p[i]!;
      // Chops stay short; everything else rings to the end of the block.
      if (p[i] !== 'c') for (let j = i + 1; j < Math.min(b + block, p.length); j++) out[j] = '-';
      break;
    }
  }
  return out.join('');
}

function pickLines(lines: DrumLines, keep: readonly DrumKind[]): DrumLines {
  const out: DrumLines = {};
  for (const k of keep) if (lines[k]) out[k] = lines[k];
  return out;
}

const ENERGY_VELOCITY = [0.74, 0.9, 1.06];

type Melodic = Exclude<Instrument, 'drums'>;

interface BarState {
  drums: DrumLines;
  fill: DrumLines | null;
  /** Step the fill starts on. */
  fillFrom: number;
  parts: Record<Melodic, string>;
  lift: boolean;
  flair: Record<Instrument, Flair>;
}

// ---------------------------------------------------------------- the arranger

export class Arranger {
  private random: () => number;
  private bar: BarState | null = null;
  private barIndex = -1;
  /** Last notes per part, for voice leading. */
  private last: {
    bass: number | null;
    root: number | null;
    guitar: GuitarChord | null;
    keys: number[] | null;
    strings: number[] | null;
  } = { bass: null, root: null, guitar: null, keys: null, strings: null };
  private walkUp = true;

  constructor(
    private genre: Genre,
    seed = 1,
  ) {
    this.random = seeded(seed);
  }

  setGenre(genre: Genre): void {
    this.genre = genre;
    this.bar = null;
    this.barIndex = -1;
  }

  reset(): void {
    this.bar = null;
    this.barIndex = -1;
    this.last = { bass: null, root: null, guitar: null, keys: null, strings: null };
  }

  /** Choose this bar's grooves, variations and fill. */
  private planBar(index: number, plan: BarPlan, given: StepInput['flair']): BarState {
    const g = this.genre;
    const flair = {} as Record<Instrument, Flair>;
    for (const inst of ['drums', 'bass', 'guitar', 'keys', 'strings'] as const) flair[inst] = given?.[inst] ?? 1;
    const drums = plan.energy === 0 ? g.drums.soft : plan.chorus || plan.energy === 2 ? g.drums.chorus : g.drums.verse;
    const pick = (list: string[]) =>
      list.length === 1 || index % 2 === 0 ? list[0]! : list[Math.floor(this.random() * list.length)]!;
    const parts = {} as Record<Melodic, string>;
    for (const inst of ['bass', 'guitar', 'keys', 'strings'] as const) {
      const p = pick(variants(g[inst].pattern));
      // Simple: just the first note of each half bar, held on.
      parts[inst] = plan.energy === 0 || flair[inst] === 0 ? sparse(p) : p;
    }
    // Simple drums never fill; fancy drums also fill at the end of most other bars.
    const fancyFill = flair.drums === 2 && !plan.fill && !plan.miniFill && index % 2 === 1 && this.random() < 0.5;
    const filling = flair.drums > 0 && (plan.fill || plan.miniFill || fancyFill);
    const fills = FILLS[g.fills];
    const fill = filling ? fills[Math.floor(this.random() * fills.length)]! : null;
    const fillFrom = plan.fill ? (g.fills === 'dance' ? 0 : 8) : 12;
    const lift =
      g.lift &&
      flair.drums > 0 &&
      plan.energy >= 1 &&
      index % 2 === 1 &&
      !!drums.hat &&
      !drums.open &&
      this.random() < (flair.drums === 2 ? 0.9 : 0.6);
    return { drums, fill, fillFrom, parts, lift, flair };
  }

  /** Everything the band plays on one step. */
  step(input: StepInput): BandNote[] {
    const pos = ((input.step % 16) + 16) % 16;
    const index = Math.floor(input.step / 16);
    if (!this.bar || index !== this.barIndex) {
      this.bar = this.planBar(index, input.plan, input.flair);
      this.barIndex = index;
    }
    const out: BandNote[] = [];
    if (input.parts.has('drums')) this.drums(input, pos, out);
    if (!input.chord) return out;
    for (const inst of ['bass', 'guitar', 'keys', 'strings'] as const) {
      if (input.parts.has(inst)) this.part(inst, input, pos, out);
    }
    return out;
  }

  private delay(kind: DrumKind | 'bass' | 'chords', looseness = 1): number {
    const g = this.genre;
    return (g.feel[kind] ?? 0) + (this.random() - 0.5) * 2 * g.loose * looseness;
  }

  private velocity(base: number, energy: Energy): number {
    const v = base * ENERGY_VELOCITY[energy]! * (0.94 + this.random() * 0.12);
    return Math.max(1, Math.min(127, Math.round(v)));
  }

  private drums(input: StepInput, pos: number, out: BandNote[]): void {
    const bar = this.bar!;
    const { plan } = input;
    const style = this.genre.fills;
    const filling = !!bar.fill && pos >= bar.fillFrom;
    let lines = bar.drums;
    if (filling) {
      const keep = style === 'rock' ? [] : TIMEKEEPERS;
      lines = { ...pickLines(bar.drums, keep), ...bar.fill! };
    }
    for (const [kind, raw] of Object.entries(lines) as [DrumKind, string][]) {
      const p = steps(raw);
      const ch = p[input.step % p.length];
      if (!ch || !(ch in DRUM_VELOCITY)) continue;
      const drum: DrumKind = bar.lift && kind === 'hat' && pos === 14 ? 'open' : kind;
      // Timekeepers wander less than hands on drums.
      const looseness = kind === 'hat' || kind === 'ride' || kind === 'pedal' ? 0.5 : 1;
      out.push({
        inst: 'drums',
        drum,
        midis: [],
        len: 1,
        velocity: this.velocity(DRUM_VELOCITY[ch]!, plan.energy),
        cut: false,
        delayMs: this.delay(kind, looseness),
      });
    }
    // Fancy: quiet ghost notes on the snare between the beats.
    if (
      bar.flair.drums === 2 &&
      !filling &&
      plan.energy > 0 &&
      pos % 2 === 1 &&
      lines.snare &&
      !isNote(steps(lines.snare)[input.step % 16]) &&
      this.random() < 0.16
    ) {
      out.push({
        inst: 'drums',
        drum: 'snare',
        midis: [],
        len: 1,
        velocity: this.velocity(30, plan.energy),
        cut: false,
        delayMs: this.delay('snare'),
      });
    }
    if (plan.crash && pos === 0) {
      out.push({ inst: 'drums', drum: 'crash', midis: [], len: 1, velocity: 108, cut: false, delayMs: 0 });
      if (!out.some((n) => n.drum === 'kick'))
        out.push({ inst: 'drums', drum: 'kick', midis: [], len: 1, velocity: 108, cut: false, delayMs: 0 });
    }
  }

  private part(inst: Melodic, input: StepInput, pos: number, out: BandNote[]): void {
    const p = this.bar!.parts[inst];
    const i = input.step % p.length;
    const ch = p[i]!;
    if (isNote(ch)) {
      const note = this.note(inst, ch, holds(p, i), input, pos, p, i);
      if (note) out.push(note);
    } else if (ch === '.' && this.bar!.flair[inst] === 2 && this.extraHit(inst, p, pos)) {
      // Fancy: a light up-strum or stab on an empty off-beat.
      const note = this.note(inst, 'u', 1, input, pos, p, i);
      if (note) out.push({ ...note, velocity: Math.round(note.velocity * 0.8) });
    } else if (input.changed) {
      // The chord changed under a held note: play the new chord for the rest of it.
      const from = heldFrom(p, i);
      if (from !== null) {
        const note = this.note(inst, p[from]!, holds(p, from) - (i - from), input, pos, p, from);
        if (note) out.push({ ...note, velocity: Math.round(note.velocity * 0.85), cut: true });
      }
    }
  }

  /** Room for a fancy extra hit here: an empty off-beat in a strummed (not picked) part. */
  private extraHit(inst: Melodic, p: string, pos: number): boolean {
    if (inst !== 'guitar' && inst !== 'keys') return false;
    if (pos % 4 !== 2 || /[1-6]/.test(p)) return false;
    return this.random() < 0.5;
  }

  private note(
    inst: Melodic,
    ch: string,
    len: number,
    input: StepInput,
    pos: number,
    p: string,
    i: number,
  ): BandNote | null {
    const chord = input.chord!;
    const energy = input.plan.energy;
    const big = energy === 2 || input.plan.chorus;
    if (inst === 'bass') {
      const midi = this.bassNote(ch, input, pos, p, i);
      if (midi === null) return null;
      const base = pos % 4 === 0 ? 100 : 86;
      return {
        inst,
        midis: [midi],
        len,
        velocity: this.velocity(base, energy),
        cut: true,
        delayMs: this.delay('bass', 0.5),
      };
    }
    let voicing: number[];
    if (inst === 'guitar')
      voicing = (this.last.guitar = guitarChord(chord, this.genre.guitar.voicing, this.last.guitar)).notes;
    else if (inst === 'keys') voicing = this.last.keys = keysChord(chord, this.genre.keys.voicing, this.last.keys);
    else voicing = this.last.strings = stringsChord(chord, this.last.strings, big);
    // Fancy keys and strings double the top note an octave up.
    if (this.bar!.flair[inst] === 2 && inst !== 'guitar' && !(inst === 'strings' && big)) {
      const top = voicing[voicing.length - 1]!;
      if (top + 12 <= 88) voicing = [...voicing, top + 12];
    }
    const note = comp(inst, ch, len, voicing);
    if (!note) return null;
    const base = inst === 'strings' ? Math.min(note.velocity, big ? 78 : 66) : note.velocity;
    return { ...note, velocity: this.velocity(base, energy), delayMs: this.delay('chords', 0.6) };
  }

  /** The bass line: pattern notes on a smoothly chosen root, walking lines, and steps into new chords. */
  private bassNote(ch: string, input: StepInput, pos: number, p: string, i: number): number | null {
    const chord = input.chord!;
    const [lo, hi] = BASS_RANGE[this.genre.bass.sound];
    const prevRoot = this.last.root ?? 36;
    // A new chord: put its root as near as possible to the last one. A walking
    // line instead lands near the note it just played.
    if (input.changed || this.last.root === null || pc(this.last.root) !== chord.root || pos === 0)
      this.last.root =
        ch === 'W' && this.last.bass !== null
          ? nearest(chord.root, this.last.bass, lo, hi)
          : nearest(chord.root, prevRoot, lo, Math.min(hi, lo + 14));
    const root = this.last.root;

    let midi: number | null;
    if (ch === 'W') midi = this.walk(input, pos, lo, hi);
    else if (ch === 'a') midi = nearest(input.nextBar?.root ?? chord.root, root, lo, hi) - 1;
    else {
      const iv = interval(chord, ch);
      midi = iv === null ? null : root + iv;
      // Step into the next chord on the last note of the bar.
      const lastInBar = !p
        .slice(i + 1, 16)
        .split('')
        .some(isNote);
      const next = input.nextBar;
      if (
        midi !== null &&
        pos >= 12 &&
        lastInBar &&
        next &&
        !sameChord(next, chord) &&
        this.random() < this.approach()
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

  /** How often the bass steps into a new chord: never when simple, much more when fancy. */
  private approach(): number {
    const f = this.bar!.flair.bass;
    return f === 0 ? 0 : f === 2 ? Math.min(1, this.genre.bass.approach + 0.5) : this.genre.bass.approach;
  }

  /** One beat of a walking bass line: root on a new chord, a step into the next one, chord notes between. */
  private walk(input: StepInput, pos: number, lo: number, hi: number): number {
    const chord = input.chord!;
    const prev = this.last.bass ?? this.last.root!;
    if (input.changed || pos === 0 || this.last.bass === null) return this.last.root!;
    const next = input.nextBeat;
    if (next && !sameChord(next, chord)) {
      const target = nearest(next.root, prev, lo, hi);
      if (this.random() < 0.2) return target + 7 <= hi ? target + 7 : target - 5;
      return prev > target ? target + 1 : target - 1;
    }
    // Chord notes (plus the sixth and ninth), moving on in the same direction.
    const tones = [...INTERVALS[chord.quality], 9, 14].map((x) => pc(chord.root + x));
    const options: number[] = [];
    for (let m = lo; m <= hi; m++) if (tones.includes(pc(m)) && m !== prev) options.push(m);
    if (prev >= hi - 4) this.walkUp = false;
    if (prev <= lo + 4) this.walkUp = true;
    const ahead = options.filter((m) => (this.walkUp ? m > prev : m < prev));
    const pool = ahead.length ? ahead : options;
    return pool.reduce((best, m) => (Math.abs(m - prev) < Math.abs(best - prev) ? m : best));
  }

  /** The last chord, held: crash, bass and everyone ringing out. */
  ending(chord: JamChord | null, parts: ReadonlySet<Instrument>): BandNote[] {
    const out: BandNote[] = [];
    if (parts.has('drums')) {
      out.push({ inst: 'drums', drum: 'crash', midis: [], len: 1, velocity: 118, cut: false, delayMs: 0 });
      out.push({ inst: 'drums', drum: 'kick', midis: [], len: 1, velocity: 116, cut: false, delayMs: 0 });
    }
    if (!chord) return out;
    const ring = 40;
    if (parts.has('bass')) {
      const [lo, hi] = BASS_RANGE[this.genre.bass.sound];
      out.push({
        inst: 'bass',
        midis: [nearest(chord.root, this.last.root ?? 36, lo, Math.min(hi, lo + 14))],
        len: ring,
        velocity: 108,
        cut: true,
        delayMs: 0,
      });
    }
    if (parts.has('guitar')) {
      const v = guitarChord(chord, this.genre.guitar.voicing === 'power' ? 'power' : 'open', this.last.guitar).notes;
      out.push({ inst: 'guitar', midis: v, len: ring, velocity: 108, strum: 'down', cut: true, delayMs: 0 });
    }
    if (parts.has('keys'))
      out.push({
        inst: 'keys',
        midis: keysChord(chord, 'close', this.last.keys),
        len: ring,
        velocity: 100,
        cut: true,
        delayMs: 0,
      });
    if (parts.has('strings'))
      out.push({
        inst: 'strings',
        midis: stringsChord(chord, this.last.strings, true),
        len: ring,
        velocity: 84,
        cut: true,
        delayMs: 0,
      });
    return out;
  }
}

function comp(inst: Instrument, ch: string, len: number, voicing: number[]): Omit<BandNote, 'delayMs'> | null {
  if (/[1-6]/.test(ch)) {
    const midi = voicing[(Number(ch) - 1) % voicing.length]!;
    return { inst, midis: [midi], len, velocity: 92, cut: false };
  }
  const root = voicing[0]!;
  switch (ch) {
    case 'X':
      return { inst, midis: voicing, len, velocity: 100, strum: 'down', cut: true };
    case 'x':
      return { inst, midis: voicing, len, velocity: 84, strum: 'down', cut: true };
    case 'u':
      return { inst, midis: voicing.slice(-3), len, velocity: 64, strum: 'up', cut: true };
    case 'c':
      return { inst, midis: voicing, len, velocity: 86, strum: 'down', short: true, cut: true };
    case 'r':
      return { inst, midis: [root, root + 7], len, velocity: 88, strum: 'down', cut: true };
    case 'p':
      return { inst, midis: [root, root + 9], len, velocity: 82, strum: 'down', cut: true };
    default:
      return null;
  }
}

// ---------------------------------------------------------------- following the player's energy

/**
 * How much the player is playing: notes per second (recent ones count most)
 * and how hard. Turned into three levels, with some stickiness so the band
 * doesn't flip back and forth.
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
