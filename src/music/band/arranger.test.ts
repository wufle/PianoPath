import { describe, expect, it } from 'vitest';
import {
  ANSWER_AFTER,
  Arranger,
  EnergyMeter,
  guitarChord,
  hornChord,
  sparse,
  type BandNote,
  type BarPlan,
  type PlayerState,
  type StepInput,
} from './arranger';
import { chordPcs, parseRoman, pc, type Chord } from './chords';
import { PARTS, STYLES, getStyle, steps, type Part } from './styles';

const C_MAJOR = { tonic: 0, minor: false };
const chord = (t: string): Chord => parseRoman(t, C_MAJOR);
const ALL = new Set<Part>(PARTS);
const plan = (over: Partial<BarPlan> = {}): BarPlan => ({
  energy: 1,
  chorus: false,
  fill: false,
  miniFill: false,
  crash: false,
  ...over,
});
const QUIET: PlayerState = { rate: 1, rest: 0.2 };

interface Run {
  style?: string;
  bars: string[];
  parts?: ReadonlySet<Part>;
  options?: StepInput['options'];
  plan?: Partial<BarPlan>;
  player?: (step: number) => PlayerState;
  tentative?: (step: number) => boolean;
  confidence?: number;
}

/** Play bars of chords through an arranger, returning every step's notes. */
function play(r: Run): BandNote[][] {
  const a = new Arranger(getStyle((r.style ?? 'pop') as never), 7);
  const out: BandNote[][] = [];
  for (let step = 0; step < r.bars.length * 16; step++) {
    const b = Math.floor(step / 16);
    out.push(
      a.step({
        step,
        chord: chord(r.bars[b]!),
        tentative: r.tentative?.(step) ?? false,
        confidence: r.confidence ?? 0.9,
        nextChord: null,
        parts: r.parts ?? ALL,
        options: r.options ?? {},
        plan: plan(r.plan),
        player: r.player?.(step) ?? QUIET,
      }),
    );
  }
  return out;
}

const of = (notes: BandNote[][], part: Part) => notes.flat().filter((n) => n.part === part);

describe('voicings', () => {
  it('plays guitar chords near where the hand already is', () => {
    const f = guitarChord(chord('IV'), 'open', null);
    const c = guitarChord(chord('I'), 'open', f);
    expect(Math.abs(c.fret - f.fret)).toBeLessThanOrEqual(3);
    expect(new Set(c.notes.map(pc))).toEqual(new Set(chordPcs(chord('I'))));
  });

  it('puts the horn section in trombone and trumpet ranges', () => {
    const v = hornChord(chord('I'), null);
    expect(v[0]!).toBeLessThan(62);
    expect(v.slice(1).every((m) => m >= 62)).toBe(true);
  });

  it('makes gentler patterns', () => {
    expect(sparse(steps('X... x.u. ..u. x.u.'))).toBe('X-------..u-----');
  });
});

describe('Arranger', () => {
  it('gives every style a full band', () => {
    for (const s of STYLES) {
      const notes = play({ style: s.id, bars: ['I', 'IV', 'V', 'I'], plan: { chorus: true, energy: 2 } });
      for (const part of ['drums', 'bass', 'guitar', 'keys'] as Part[])
        expect(of(notes, part).length, `${s.id} ${part}`).toBeGreaterThan(0);
    }
  });

  it('keeps the chord players waiting while the band listens, then plays the settled chord', () => {
    // Bar 2 starts tentative for its first two steps (still carrying on with C), then settles on G.
    const a = new Arranger(getStyle('pop'), 1);
    const step = (s: number, c: string, tentative: boolean) =>
      a.step({
        step: s,
        chord: chord(c),
        tentative,
        confidence: 0.9,
        nextChord: null,
        parts: ALL,
        options: {},
        plan: plan(),
        player: QUIET,
      });
    for (let s = 0; s < 16; s++) step(s, 'I', false);
    const first = step(16, 'I', true);
    expect(first.some((n) => n.part === 'guitar' || n.part === 'keys')).toBe(false);
    expect(first.find((n) => n.part === 'bass')!.len).toBeLessThanOrEqual(2);
    step(17, 'I', true);
    const settled = step(18, 'V', false);
    const guitar = settled.find((n) => n.part === 'guitar');
    expect(guitar).toBeDefined();
    expect(new Set(guitar!.midis.map(pc))).toEqual(new Set(chordPcs(chord('V'))));
    expect(settled.find((n) => n.part === 'bass')!.midis[0]! % 12).toBe(7);
  });

  it('plays open chords (no third) while the band is unsure', () => {
    const notes = play({ bars: ['I'], confidence: 0.2 });
    for (const n of of(notes, 'guitar').concat(of(notes, 'keys'))) expect(n.midis.map(pc)).not.toContain(4);
    expect(of(notes, 'horns')).toHaveLength(0);
  });

  it('makes room when the player is busy', () => {
    const calm = play({ bars: ['I', 'IV'], plan: { chorus: true } });
    const busy = play({ bars: ['I', 'IV'], plan: { chorus: true }, player: () => ({ rate: 5, rest: 0 }) });
    expect(of(busy, 'guitar').length).toBeLessThan(of(calm, 'guitar').length);
    expect(of(busy, 'sparkle')).toHaveLength(0);
    expect(of(calm, 'sparkle').length).toBeGreaterThan(0);
  });

  it('answers when the player stops', () => {
    const options = { horns: 'answer', sparkle: 'answer' };
    // Playing for a bar, then quiet.
    const player = (s: number): PlayerState => ({ rate: 2, rest: s < 16 ? 0 : (s - 16) / 4 });
    const notes = play({ bars: ['I', 'I', 'I'], options, player });
    const firstAnswer = notes.findIndex((n) => n.some((x) => x.part === 'sparkle' || x.part === 'horns'));
    expect(firstAnswer).toBeGreaterThanOrEqual(16 + ANSWER_AFTER * 4);
    expect(firstAnswer).toBeLessThan(32);
    // Nothing while the player is still playing.
    const playing = play({ bars: ['I', 'I'], options, player: () => ({ rate: 2, rest: 0.1 }) });
    expect(of(playing, 'sparkle')).toHaveLength(0);
  });

  it('follows the playing style switches', () => {
    const walking = of(play({ bars: ['I', 'IV'], options: { bass: 'walking' } }), 'bass');
    // A new note on every beat.
    expect(walking.length).toBe(8);
    const broken = of(play({ bars: ['I'], options: { keys: 'broken' } }), 'keys');
    expect(broken.every((n) => n.midis.length === 1)).toBe(true);
    const simple = play({ bars: ['I', 'I'], options: { drums: 'simple' }, plan: { fill: true } });
    expect(of(simple, 'drums').some((n) => n.drum === 'tomLo' || n.drum === 'tomHi')).toBe(false);
    const congas = of(play({ bars: ['I'], options: { perc: 'congas' } }), 'perc');
    expect(congas.some((n) => n.drum?.startsWith('conga'))).toBe(true);
  });

  it('brings the extras in for the big moments only', () => {
    const verse = play({ bars: ['I', 'IV'] });
    const chorus = play({ bars: ['I', 'IV'], plan: { chorus: true } });
    expect(of(verse, 'strings')).toHaveLength(0);
    expect(of(chorus, 'strings').length).toBeGreaterThan(0);
  });

  it('ends on a held chord', () => {
    const a = new Arranger(getStyle('rock'), 3);
    const end = a.ending(chord('I'), ALL);
    expect(end.some((n) => n.drum === 'crash')).toBe(true);
    expect(end.find((n) => n.part === 'bass')!.len).toBeGreaterThan(16);
  });
});

describe('EnergyMeter', () => {
  it('rises with lots of notes and settles when the player stops', () => {
    const m = new EnergyMeter();
    for (let i = 0; i < 40; i++) m.noteOn(100, i * 0.15);
    expect(m.level(6, 1)).toBe(2);
    expect(m.level(20, 2)).toBe(0);
  });
});
