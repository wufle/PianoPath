import { Note } from '@tonaljs/tonal';
import { describe, expect, it } from 'vitest';
import { describeInKey, describeMoves, fifthsDistance } from './describe';
import { DEFAULT_KEY } from './key';
import { voiceMoves } from './voicing';

const C = DEFAULT_KEY;
const ch = (root: string, type: string) => ({ rootPc: Note.chroma(root)!, type });
const midi = (s: string) => s.split(' ').map((n) => Note.midi(n)!);

describe('describeInKey', () => {
  it('names diatonic roles', () => {
    expect(describeInKey(C, ch('C', 'maj7'))).toBe('The home chord of C major.');
    expect(describeInKey(C, ch('G', '7'))).toMatch(/dominant/);
  });
  it('spots secondary dominants', () => {
    expect(describeInKey(C, ch('A', '7'))).toBe('A secondary dominant, it leans toward Dm.');
  });
  it('spots borrowed chords', () => {
    expect(describeInKey(C, ch('Bb', 'M'))).toBe('Borrowed from C minor for extra colour.');
    expect(describeInKey(C, ch('F', 'm'))).toBe('Borrowed from C minor for extra colour.');
  });
});

describe('describeMoves', () => {
  it('matches the mockup for Cmaj7 to G7', () => {
    const moves = voiceMoves(midi('C4 E4 G4 B4'), midi('D4 F4 G4 B4'));
    expect(describeMoves(moves, C)).toEqual(['G and B stay put', 'C steps up to D', 'E steps up to F']);
  });
});

describe('fifthsDistance', () => {
  it('counts steps around the circle', () => {
    expect(fifthsDistance(0, 7)).toBe(1);
    expect(fifthsDistance(0, 5)).toBe(1);
    expect(fifthsDistance(0, 6)).toBe(6);
    expect(fifthsDistance(0, 0)).toBe(0);
  });
});
