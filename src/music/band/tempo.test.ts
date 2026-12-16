import { describe, expect, it } from 'vitest';
import { safeNotes } from './chords';
import { MAX_TEMPO, MIN_TEMPO, tapTempo } from './tempo';

describe('tap tempo', () => {
  it('measures the speed of the last few taps', () => {
    expect(tapTempo([])).toBeNull();
    expect(tapTempo([1])).toBeNull();
    expect(tapTempo([1, 1.5])).toBe(120);
    expect(tapTempo([0, 0.6, 1.2, 1.8])).toBe(100);
    // Only the last five taps count, so it follows a change of speed.
    expect(tapTempo([0, 1, 2, 3, 3.5, 4, 4.5, 5, 5.5])).toBe(120);
  });

  it('starts again after a pause, and stays in range', () => {
    expect(tapTempo([0, 0.5, 10])).toBeNull();
    expect(tapTempo([0, 0.5, 10, 10.75])).toBe(80);
    expect(tapTempo([0, 0.1])).toBe(MAX_TEMPO);
    expect(tapTempo([0, 1.9])).toBe(MIN_TEMPO);
  });
});

describe('safe notes', () => {
  it('are the five-note scale of the key, plus the blue note in the blues', () => {
    expect(safeNotes({ tonic: 0, minor: false }, false)).toEqual([0, 2, 4, 7, 9]);
    expect(safeNotes({ tonic: 9, minor: true }, true)).toEqual([9, 0, 2, 4, 7, 3]);
  });
});
