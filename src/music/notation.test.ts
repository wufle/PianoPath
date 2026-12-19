import { describe, expect, it } from 'vitest';
import { SONGS } from '../content/songs';
import { restsFor } from './notation';
import { buildSong } from './song';

const rests = (notes: string, extra: { beatsPerBar?: number; pickup?: number; left?: string } = {}) =>
  restsFor(
    buildSong({
      id: 't',
      title: 't',
      bpm: 80,
      beatsPerBar: extra.beatsPerBar,
      pickup: extra.pickup,
      parts: [{ hand: 'R', notes }, ...(extra.left ? [{ hand: 'L' as const, notes: extra.left }] : [])],
    }),
  ).map((r) => [r.hand, r.start, r.dur, !!r.bar]);

describe('restsFor', () => {
  it('finds a quarter rest at the start and in the middle', () => {
    expect(rests('r C E F | G--- | C C C r | C---')).toEqual([
      ['R', 0, 1, false],
      ['R', 11, 1, false],
    ]);
  });

  it('uses half rests on beats 1 and 3, quarters elsewhere', () => {
    expect(rests('C- r r | C r r r | C---')).toEqual([
      ['R', 2, 2, false],
      ['R', 5, 1, false],
      ['R', 6, 2, false],
    ]);
  });

  it('writes a whole-bar rest for an empty bar, in any time signature', () => {
    expect(rests('C D E- | r--- | C---')).toEqual([['R', 4, 4, true]]);
    expect(rests('C D E | r-- | C--', { beatsPerBar: 3 })).toEqual([['R', 3, 3, true]]);
  });

  it('splits a long silence at the bar lines', () => {
    expect(rests('C r r r | r r C-')).toEqual([
      ['R', 1, 1, false],
      ['R', 2, 2, false],
      ['R', 4, 2, false],
    ]);
  });

  it('gives each hand its own rests', () => {
    expect(rests('C D E- | r--- | C---', { left: 'r--- | C D E- | C---' })).toEqual([
      ['L', 0, 4, true],
      ['R', 4, 4, true],
    ]);
  });

  it('handles eighth rests and a pickup bar', () => {
    expect(rests('C/ r/ D E- | C---')).toEqual([['R', 0.5, 0.5, false]]);
    expect(rests('G | C-- | C r C', { beatsPerBar: 3, pickup: 1, left: 'r | C3-- | C3--' })).toEqual([
      ['L', 0, 1, false],
      ['R', 5, 1, false],
    ]);
  });

  it('finds the rests already in the course songs', () => {
    const saints = restsFor(SONGS['saints']!);
    expect(saints.map((r) => r.start)).toEqual([0, 8, 16, 32, 48]);
    expect(restsFor(SONGS['mary']!)).toEqual([]);
  });
});
