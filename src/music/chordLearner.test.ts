import { describe, expect, it } from 'vitest';
import { ChordLearner, chordFromChroma, heardBars, loopBars, sameHarmony, type LearnEvent } from './chordLearner';
import { chordName, parseRoman, type JamChord } from './jam';

const C = { tonic: 0, minor: false };
const Am = { tonic: 9, minor: true };
const chord = (t: string, key = C): JamChord => parseRoman(t, key);

/** Pitch-class weights from a list of MIDI notes, one beat each. */
function chroma(midis: number[]): number[] {
  const w = new Array<number>(12).fill(0);
  for (const m of midis) w[m % 12]! += 1;
  return w;
}

const SHAPES: Record<string, number[]> = {
  C: [48, 52, 55],
  G: [43, 47, 50],
  Am: [45, 48, 52],
  F: [41, 45, 48],
  Dm: [50, 53, 57],
  E: [40, 44, 47],
  G7: [43, 47, 50, 53],
};

/**
 * Play one block chord per bar (held for most of the bar), bar after bar,
 * through a learner. `early` plays each chord that many beats before the bar.
 * Returns what happened at the end of each bar.
 */
function playBars(l: ChordLearner, bars: string[], opts: { from?: number; early?: number; key?: typeof C } = {}) {
  const events: LearnEvent[] = [];
  const from = opts.from ?? 0;
  bars.forEach((name, i) => {
    const bar = from + i;
    const t = bar * 4 - (opts.early ?? 0);
    const notes = name === '-' ? [] : SHAPES[name]!;
    for (const m of notes) l.noteOn(m, Math.max(0, t));
    for (const m of notes) l.noteOff(m, bar * 4 + 3.5);
    events.push(l.advance((bar + 1) * 4, opts.key ?? C));
  });
  return events;
}

const names = (cs: (JamChord | null)[]) => cs.map((c) => (c ? chordName(c) : '-'));

describe('chordFromChroma', () => {
  it('names block chords', () => {
    expect(chordName(chordFromChroma(chroma([60, 64, 67]), null, null)!.chord)).toBe('C');
    expect(chordName(chordFromChroma(chroma([57, 60, 64]), 9, null)!.chord)).toBe('Am');
    expect(chordName(chordFromChroma(chroma([43, 47, 50, 53]), 7, C)!.chord)).toBe('G7');
  });

  it('uses the bass note to tell inversions apart from other chords', () => {
    // A and C with E: A minor with A in the bass, but C and E alone are C major.
    expect(chordName(chordFromChroma(chroma([45, 60, 64]), 9, C)!.chord)).toBe('Am');
    expect(chordName(chordFromChroma(chroma([48, 64]), 0, C)!.chord)).toBe('C');
  });

  it('turns a single note into the key’s chord on that note', () => {
    expect(chordName(chordFromChroma(chroma([62]), null, C)!.chord)).toBe('Dm');
    expect(chordName(chordFromChroma(chroma([67]), null, C)!.chord)).toBe('G');
    expect(chordName(chordFromChroma(chroma([64]), null, Am)!.chord)).toBe('E');
  });

  it('lets a fifth take major or minor from the key', () => {
    expect(chordName(chordFromChroma(chroma([45, 52]), 9, Am)!.chord)).toBe('Am');
    expect(chordName(chordFromChroma(chroma([48, 55]), 0, C)!.chord)).toBe('C');
  });

  it('finds the chord under a broken-chord tune', () => {
    // C E G E C with a passing D: still C.
    const w = chroma([60, 64, 67, 64, 60, 62]);
    expect(chordName(chordFromChroma(w, null, C)!.chord)).toBe('C');
  });

  it('hears nothing in silence', () => {
    expect(chordFromChroma(new Array(12).fill(0), null, C)).toBeNull();
  });
});

describe('sameHarmony', () => {
  it('treats C and C7 as the same, C and Cm as different', () => {
    expect(sameHarmony(chord('I'), chord('I7'))).toBe(true);
    expect(sameHarmony(chord('ii'), chord('ii7'))).toBe(true);
    expect(sameHarmony(chord('I'), chord('i'))).toBe(false);
    expect(sameHarmony(null, null)).toBe(true);
    expect(sameHarmony(chord('I'), null)).toBe(false);
  });
});

describe('ChordLearner', () => {
  it('hears one chord per bar', () => {
    const l = new ChordLearner();
    playBars(l, ['C', 'G', 'Am', 'F']);
    expect(names(heardBars(l.slots, 8).map((b) => b[0]!))).toEqual(['C', 'G', 'Am', 'F']);
  });

  it('learns a four-chord pattern once it has been played twice', () => {
    const l = new ChordLearner();
    const events = playBars(l, ['C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F']);
    // Not before the second time through is complete.
    expect(events.slice(0, 7)).toEqual([null, null, null, null, null, null, null]);
    expect(events[7]).toBe('learned');
    expect(loopBars(l.loop!).map((b) => names(b).join(' '))).toEqual(['C', 'G', 'Am', 'F']);
    // It predicts what comes next: bar 9 (slots 16, 17) is C again, bar 10 is G.
    expect(chordName(l.chordAt(16)!)).toBe('C');
    expect(chordName(l.chordAt(18)!)).toBe('G');
    expect(chordName(l.chordAt(23)!)).toBe('F');
  });

  it('learns a two-chord pattern faster than a long one', () => {
    const l = new ChordLearner();
    const events = playBars(l, ['C', 'G', 'C', 'G', 'C', 'G']);
    const at = events.indexOf('learned');
    expect(at).toBeGreaterThan(2);
    expect(at).toBeLessThan(6);
    expect(names(l.loop!.chords)).toEqual(['C', 'C', 'G', 'G']);
  });

  it('needs a few bars before learning one chord played over and over', () => {
    const l = new ChordLearner();
    const events = playBars(l, ['C', 'C', 'C', 'C', 'C']);
    expect(events.indexOf('learned')).toBe(3);
    expect(names(l.loop!.chords)).toEqual(['C', 'C']);
  });

  it('copes with chords played a little early', () => {
    const l = new ChordLearner();
    const events = playBars(l, ['C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F'], { early: 0.2 });
    expect(events[7]).toBe('learned');
    expect(chordName(l.chordAt(16)!)).toBe('C');
  });

  it('carries a chord on through a quiet half bar', () => {
    const l = new ChordLearner();
    // A short stab at the start of each bar, let go straight away.
    for (const [bar, name] of ['C', 'F'].entries()) {
      for (const m of SHAPES[name]!) l.noteOn(m, bar * 4);
      for (const m of SHAPES[name]!) l.noteOff(m, bar * 4 + 0.3);
    }
    l.advance(8, C);
    expect(names(l.slots.map((s) => s.chord))).toEqual(['C', 'C', 'F', 'F']);
  });

  it('hears two chords in a bar', () => {
    const l = new ChordLearner();
    const play = (name: string, at: number) => {
      for (const m of SHAPES[name]!) l.noteOn(m, at);
      for (const m of SHAPES[name]!) l.noteOff(m, at + 1.8);
    };
    for (let bar = 0; bar < 6; bar++) {
      play(bar % 2 ? 'Am' : 'C', bar * 4);
      play(bar % 2 ? 'F' : 'G', bar * 4 + 2);
    }
    l.advance(24, C);
    expect(l.loop).not.toBeNull();
    expect(loopBars(l.loop!).map((b) => names(b).join(' '))).toEqual(['C G', 'Am F']);
  });

  it('keeps the pattern while the player plays a tune over it', () => {
    const l = new ChordLearner();
    playBars(l, ['C', 'G', 'C', 'G', 'C', 'G']);
    expect(l.loop).not.toBeNull();
    // Now just a melody: notes from the chords plus passing notes.
    const tune = [
      [64, 62, 60, 62],
      [67, 65, 62, 59],
      [64, 64, 64, 65],
      [62, 62, 67, 65],
    ];
    tune.forEach((notes, i) => {
      const bar = 6 + i;
      notes.forEach((m, b) => {
        l.noteOn(m, bar * 4 + b);
        l.noteOff(m, bar * 4 + b + 0.9);
      });
      expect(l.advance((bar + 1) * 4, C)).toBeNull();
    });
    expect(l.loop).not.toBeNull();
  });

  it('shrugs off one wrong chord', () => {
    const l = new ChordLearner();
    playBars(l, ['C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F']);
    const events = playBars(l, ['C', 'Dm', 'Am', 'F', 'C', 'G'], { from: 8 });
    expect(events).not.toContain('lost');
    expect(l.loop).not.toBeNull();
  });

  it('forgets the pattern when the player clearly changes it, then learns the new one', () => {
    const l = new ChordLearner();
    playBars(l, ['C', 'G', 'C', 'G', 'C', 'G']);
    const events = playBars(l, ['Am', 'E', 'Am', 'E', 'Am', 'E', 'Am', 'E'], { from: 6, key: Am });
    expect(events).toContain('lost');
    expect(events.indexOf('lost')).toBeLessThan(3);
    expect(events.lastIndexOf('learned')).toBeGreaterThan(events.indexOf('lost'));
    expect(names(l.loop!.chords)).toEqual(['Am', 'Am', 'E', 'E']);
  });

  it('starts fresh after a reset', () => {
    const l = new ChordLearner();
    playBars(l, ['C', 'C', 'C', 'C', 'C']);
    l.reset();
    expect(l.loop).toBeNull();
    expect(l.slots).toHaveLength(0);
  });
});
