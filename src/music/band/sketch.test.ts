import { describe, expect, it } from 'vitest';
import type { Chord } from './chords';
import { SketchArranger, type SketchPart } from './sketch';

const ALL = new Set<SketchPart>(['drums', 'bass', 'keys']);
const C: Chord = { root: 0, quality: 'maj' };
const G: Chord = { root: 7, quality: 'maj' };

describe('SketchArranger', () => {
  it('plays a beat, bass on the beat and keys on beats 1 and 3', () => {
    const a = new SketchArranger();
    const bar = Array.from({ length: 16 }, (_, pos) => a.step(pos, C, false, ALL));
    expect(bar[0]!.map((n) => n.part)).toEqual(expect.arrayContaining(['drums', 'bass', 'keys']));
    expect(bar[4]!.some((n) => n.part === 'bass')).toBe(true);
    expect(bar[8]!.some((n) => n.part === 'keys')).toBe(true);
    expect(bar[2]!.some((n) => n.part === 'keys')).toBe(false);
  });

  it('keeps the keys waiting while the band is still listening, then plays the settled chord', () => {
    const a = new SketchArranger();
    a.step(0, C, false, ALL);
    // New bar: still listening (carrying on with C)…
    const first = a.step(0, C, true, ALL);
    expect(first.some((n) => n.part === 'keys')).toBe(false);
    // …then the first note says G.
    const settled = a.step(2, G, false, ALL);
    const keys = settled.find((n) => n.part === 'keys')!;
    expect(keys.midis.map((m) => m % 12).sort((a, b) => a - b)).toEqual([2, 7, 11]);
    expect(settled.find((n) => n.part === 'bass')!.midis[0]! % 12).toBe(7);
  });

  it('only plays drums before there is a chord', () => {
    const a = new SketchArranger();
    expect(a.step(0, null, false, ALL).every((n) => n.part === 'drums')).toBe(true);
  });
});
