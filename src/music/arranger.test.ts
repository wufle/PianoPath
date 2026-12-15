import { describe, expect, it } from 'vitest';
import {
  Arranger,
  EnergyMeter,
  guitarChord,
  leadVoicing,
  sparse,
  type BandNote,
  type BarPlan,
  type Energy,
  type StepInput,
} from './arranger';
import { GENRES, INSTRUMENTS, getGenre, type Genre } from './genres';
import { chordPcs, parseRoman, pc, type JamChord } from './jam';

const C = { tonic: 0, minor: false };
const chord = (t: string): JamChord => parseRoman(t, C);
const all = new Set(INSTRUMENTS);
const plan = (over: Partial<BarPlan> = {}): BarPlan => ({
  energy: 1,
  chorus: false,
  fill: false,
  miniFill: false,
  crash: false,
  ...over,
});

/** Play a list of one-chord bars through an arranger, returning every step's notes. */
function playBars(
  genre: Genre,
  bars: string[],
  p: Partial<BarPlan> = {},
  parts: ReadonlySet<(typeof INSTRUMENTS)[number]> = all,
  flair: StepInput['flair'] = undefined,
  seed = 7,
): BandNote[][] {
  const a = new Arranger(genre, seed);
  const out: BandNote[][] = [];
  let last: JamChord | null = null;
  for (let step = 0; step < bars.length * 16; step++) {
    const b = Math.floor(step / 16);
    const now = chord(bars[b]!);
    const nextBar = bars[b + 1] ? chord(bars[b + 1]!) : now;
    const input: StepInput = {
      step,
      chord: now,
      nextBeat: step % 16 >= 12 ? nextBar : now,
      nextBar,
      changed: !!last && (last.root !== now.root || last.quality !== now.quality),
      parts,
      plan: plan(p),
      flair,
    };
    out.push(a.step(input));
    last = now;
  }
  return out;
}

describe('voice leading', () => {
  it('moves to the nearest inversion', () => {
    // C (C E G) to F: keep C, move E up to F and G up to A.
    expect(leadVoicing(chordPcs(chord('IV')), [60, 64, 67], 52, 74)).toEqual([60, 65, 69]);
    // G after C: B D G is closer than G B D.
    expect(leadVoicing(chordPcs(chord('V')), [60, 64, 67], 52, 74)).toEqual([59, 62, 67]);
  });

  it('starts near the middle of the range', () => {
    const v = leadVoicing(chordPcs(chord('I')), null, 52, 74);
    expect(v.every((m) => m >= 52 && m <= 74)).toBe(true);
    expect(Math.abs(v[1]! - 63)).toBeLessThan(6);
  });

  it('guitar chords stay in one place on the neck', () => {
    let prev: ReturnType<typeof guitarChord> | null = null;
    for (const t of ['I', 'V', 'vi', 'IV', 'I', 'bVII', 'ii']) {
      const v = guitarChord(chord(t), 'open', prev);
      if (prev) expect(Math.abs(v.fret - prev.fret)).toBeLessThanOrEqual(3);
      expect(pc(v.notes[0]!)).toBe(chord(t).root);
      prev = v;
    }
  });

  it('F at the 1st fret, then C on the A string at the 3rd', () => {
    const f = guitarChord(chord('IV'), 'open', { notes: [], fret: 1 });
    expect(f.fret).toBe(1);
    expect(f.notes[0]).toBe(41);
    const c = guitarChord(chord('I'), 'open', f);
    expect(c.fret).toBe(3);
    expect(c.notes[0]).toBe(48);
  });
});

describe('gentle patterns', () => {
  it('keeps the first hit of each half bar, ringing', () => {
    expect(sparse('X...x.u...u.x.u.')).toBe('X-------..u-----');
  });
  it('keeps chops short', () => {
    expect(sparse('..c.c.c...c.c.cc')).toBe('..c.......c.....');
  });
  it('keeps one picked note per beat', () => {
    expect(sparse('1.2.3.2.1.2.3.4.')).toBe('1---3---1---3---');
  });
  it('slows a walking bass to half notes', () => {
    expect(sparse('W---W---W---W---')).toBe('W-------W-------');
  });
});

describe('the arranger', () => {
  it('walks a jazz bass line: roots on new chords, steps into the next', () => {
    const notes = playBars(getGenre('jazz'), ['ii7', 'V7', 'Imaj7', 'Imaj7'], {}, new Set(['bass'] as const));
    const bass = notes.map((n) => n.find((x) => x.inst === 'bass')?.midis[0]);
    const beats = bass.filter((_, i) => i % 4 === 0) as number[];
    expect(beats.length).toBe(16);
    expect(pc(beats[0]!)).toBe(2); // D
    expect(pc(beats[4]!)).toBe(7); // G
    expect(pc(beats[8]!)).toBe(0); // C
    // Beat 4 of bar 1 leads into G: a half step away, or its fifth.
    expect([6, 8, 2]).toContain(pc(beats[3]!));
    for (let i = 1; i < beats.length; i++) expect(Math.abs(beats[i]! - beats[i - 1]!)).toBeLessThanOrEqual(7);
    for (const m of beats) expect(m >= 28 && m <= 50).toBe(true);
  });

  it('steps into a chord change on the last bass note of the bar', () => {
    const genre: Genre = { ...getGenre('pop'), bass: { pattern: 'R... .... .... R...', sound: 'finger', approach: 1 } };
    const notes = playBars(genre, ['I', 'V'], {}, new Set(['bass'] as const));
    const first = notes[0]!.find((n) => n.inst === 'bass')!.midis[0]!;
    const lead = notes[12]!.find((n) => n.inst === 'bass')!.midis[0]!;
    expect(pc(first)).toBe(0);
    // G is the target: F♯ or A♭ next to it, or D (its fifth).
    expect([6, 8, 2]).toContain(pc(lead));
  });

  it('plays gently, normally or big', () => {
    const pop = getGenre('pop');
    const kinds = (e: Energy, chorus = false) =>
      new Set(
        playBars(pop, ['I'], { energy: e, chorus }, new Set(['drums'] as const))
          .flat()
          .map((n) => n.drum),
      );
    expect(kinds(0).has('cross')).toBe(true); // soft: cross-stick instead of snare
    expect(kinds(0).has('snare')).toBe(false);
    expect(kinds(1).has('snare')).toBe(true);
    expect(kinds(1, true).has('open')).toBe(true); // chorus groove
    expect(kinds(2).has('open')).toBe(true); // big moments use the chorus groove

    const loudness = (e: Energy) => {
      const v = playBars(pop, ['I', 'V', 'vi', 'IV'], { energy: e })
        .flat()
        .map((n) => n.velocity);
      return v.reduce((s, x) => s + x, 0) / v.length;
    };
    expect(loudness(0)).toBeLessThan(loudness(1));
    expect(loudness(1)).toBeLessThan(loudness(2));
  });

  it('gentle bars have fewer notes', () => {
    const count = (e: Energy) =>
      playBars(getGenre('pop'), ['I', 'V'], { energy: e }, new Set(['guitar'] as const)).flat().length;
    expect(count(0)).toBeLessThan(count(1));
  });

  it('fills the end of a section and crashes into the next', () => {
    const rock = getGenre('rock');
    const bar = playBars(rock, ['I'], { fill: true }, new Set(['drums'] as const));
    const second = bar.slice(8).flat();
    expect(second.some((n) => n.drum === 'snare' || n.drum === 'tomHi' || n.drum === 'tomLo')).toBe(true);
    expect(second.some((n) => n.drum === 'hat')).toBe(false); // rock fills take over the whole kit
    const first = playBars(rock, ['I'], { crash: true }, new Set(['drums'] as const))[0]!;
    expect(first.some((n) => n.drum === 'crash')).toBe(true);
    expect(first.some((n) => n.drum === 'kick')).toBe(true);
  });

  it('every style, at every energy, stays in range', () => {
    for (const g of GENRES)
      for (const e of [0, 1, 2] as Energy[])
        for (const chorus of [false, true]) {
          const notes = playBars(g, ['I', 'IV', 'V7', 'vi'], { energy: e, chorus, fill: true }).flat();
          expect(notes.length).toBeGreaterThan(0);
          for (const n of notes) {
            expect(n.velocity >= 1 && n.velocity <= 127).toBe(true);
            for (const m of n.midis) expect(m >= 24 && m <= 96).toBe(true);
            expect(Math.abs(n.delayMs)).toBeLessThan(40);
          }
        }
  });

  it('ends on a held chord with a crash', () => {
    const a = new Arranger(getGenre('pop'), 1);
    const end = a.ending(chord('I'), all);
    expect(end.some((n) => n.drum === 'crash')).toBe(true);
    for (const inst of ['bass', 'guitar', 'keys', 'strings'] as const) {
      const n = end.find((x) => x.inst === inst)!;
      expect(n.len).toBeGreaterThan(16);
      expect(n.midis.every((m) => chordPcs(chord('I')).includes(pc(m)))).toBe(true);
    }
  });
});

describe('following the player', () => {
  const run = (m: EnergyMeter, perSecond: number, seconds: number, start = 0, velocity = 90) => {
    let t = start;
    for (let i = 0; i < perSecond * seconds; i++) {
      m.noteOn(velocity, t);
      t += 1 / perSecond;
    }
    return t;
  };

  it('nothing played: gentle', () => {
    expect(new EnergyMeter().level(10, 1)).toBe(0);
  });

  it('a steady tune: normal; lots of notes: big', () => {
    const m = new EnergyMeter();
    let t = run(m, 2, 8);
    expect(m.level(t, 1)).toBe(1);
    t = run(m, 6, 8, t);
    expect(m.level(t, 1)).toBe(2);
  });

  it('stays big unless the player really slows down', () => {
    const m = new EnergyMeter();
    let t = run(m, 6, 8);
    t = run(m, 3, 4, t);
    expect(m.level(t, 2)).toBe(2);
  });

  it('long silence calms the band', () => {
    const m = new EnergyMeter();
    const t = run(m, 4, 6);
    expect(m.level(t + 7, 2)).toBe(0);
  });

  it('playing hard counts for more', () => {
    const soft = new EnergyMeter();
    const hard = new EnergyMeter();
    const t = run(soft, 3, 6, 0, 30);
    run(hard, 3, 6, 0, 127);
    expect(hard.score(t)).toBeGreaterThan(soft.score(t));
  });
});

describe('flair', () => {
  const bars = ['I', 'V', 'vi', 'IV', 'I', 'V', 'vi', 'IV'];
  const count = (steps: BandNote[][], inst: string, drum?: string) =>
    steps.flat().filter((n) => n.inst === inst && (!drum || n.drum === drum)).length;
  const level = (f: 0 | 1 | 2) => ({ drums: f, bass: f, guitar: f, keys: f, strings: f });

  it('simple drums never fill; fancy drums fill more and add ghost notes', () => {
    const g = getGenre('pop');
    const fillBars = (f: 0 | 1 | 2) => {
      let n = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const steps = playBars(g, bars, {}, all, level(f), seed);
        const normal = playBars(g, bars, {}, all, level(0), seed);
        // A fill shows up as toms or extra snares compared with the plain groove.
        n += count(steps, 'drums', 'tomHi') + count(steps, 'drums', 'tomLo') + count(steps, 'drums', 'snare');
        n -= count(normal, 'drums', 'snare');
      }
      return n;
    };
    const simple = playBars(g, bars, { miniFill: true, fill: true }, all, level(0));
    expect(count(simple, 'drums', 'tomHi') + count(simple, 'drums', 'tomLo')).toBe(0);
    expect(fillBars(2)).toBeGreaterThan(fillBars(1));
    // Ghost notes are quiet.
    const fancy = playBars(g, bars, {}, all, level(2)).flat();
    expect(fancy.some((n) => n.drum === 'snare' && n.velocity < 45)).toBe(true);
  });

  it('simple parts play fewer notes, fancy ones more', () => {
    const g = getGenre('pop');
    const total = (inst: string, f: 0 | 1 | 2) => {
      let n = 0;
      for (let seed = 1; seed <= 8; seed++) n += count(playBars(g, bars, {}, all, level(f), seed), inst);
      return n;
    };
    for (const inst of ['guitar', 'keys'] as const) expect(total(inst, 0)).toBeLessThan(total(inst, 1));
    // Pop guitar leaves room for extra strums.
    expect(total('guitar', 2)).toBeGreaterThan(total('guitar', 1));
  });

  it('fancy keys add an octave on top', () => {
    const g = getGenre('pop');
    const top = (f: 0 | 1 | 2) =>
      Math.max(
        ...playBars(g, bars, {}, all, level(f))
          .flat()
          .filter((n) => n.inst === 'keys')
          .map((n) => n.midis.length),
      );
    expect(top(2)).toBeGreaterThan(top(1));
  });

  it('a simple bass never steps into the next chord, a fancy one often does', () => {
    const g = getGenre('pop');
    const approaches = (f: 0 | 1 | 2) =>
      playBars(g, bars, {}, all, level(f))
        .flatMap((s, i) => s.filter((n) => n.inst === 'bass').map((n) => ({ n, pos: i % 16, bar: Math.floor(i / 16) })))
        .filter(({ n, pos, bar }) => pos >= 12 && !chordPcs(chord(bars[bar]!)).includes(pc(n.midis[0]!))).length;
    expect(approaches(0)).toBe(0);
    expect(approaches(2)).toBeGreaterThan(approaches(1));
  });

  it('normal flair is the same as no flair setting', () => {
    const g = getGenre('rock');
    const strip = (s: BandNote[][]) => JSON.stringify(s);
    expect(strip(playBars(g, bars, { fill: true }, all, level(1)))).toBe(strip(playBars(g, bars, { fill: true })));
  });
});
