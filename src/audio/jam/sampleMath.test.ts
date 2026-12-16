import { describe, expect, it } from 'vitest';
import { LOOP_SAFETY, layerFor, loopIn, nearestTakes, roundRobin, soundStart } from './sampleMath';

describe('layerFor', () => {
  it('spreads velocities over the layers', () => {
    expect(layerFor(1, 3).layer).toBe(0);
    expect(layerFor(64, 3).layer).toBe(1);
    expect(layerFor(127, 3).layer).toBe(2);
    expect(layerFor(127, 1).layer).toBe(0);
  });

  it('plays softer notes in a layer more quietly', () => {
    expect(layerFor(50, 3).gain).toBeLessThan(layerFor(80, 3).gain);
  });
});

describe('nearestTakes', () => {
  const s = [
    { m: 40, l: 0, f: 'a' },
    { m: 40, l: 0, f: 'b' },
    { m: 43, l: 0, f: 'c' },
    { m: 43, l: 1, f: 'd' },
    { m: 46, l: 1, f: 'e' },
  ];

  it('finds every take of the nearest note in the layer', () => {
    expect(nearestTakes(s, 41, 0).map((x) => x.f)).toEqual(['a', 'b']);
    expect(nearestTakes(s, 45, 1).map((x) => x.f)).toEqual(['e']);
  });

  it('prefers the recording above on a tie', () => {
    expect(nearestTakes(s, 44.5, 1).map((x) => x.f)).toEqual(['e']);
    expect(nearestTakes(s, 41.5, 0).map((x) => x.f)).toEqual(['c']);
  });

  it('falls back to the nearest layer that has recordings', () => {
    expect(nearestTakes(s, 46, 2).map((x) => x.f)).toEqual(['e']);
    expect(nearestTakes([], 60, 0)).toEqual([]);
  });
});

describe('roundRobin', () => {
  it('never repeats the last take when there is a choice', () => {
    for (let r = 0; r < 1; r += 0.05) {
      expect(roundRobin(3, 1, r)).not.toBe(1);
      expect(roundRobin(3, 1, r)).toBeGreaterThanOrEqual(0);
      expect(roundRobin(3, 1, r)).toBeLessThan(3);
    }
    expect(roundRobin(1, 0, 0.7)).toBe(0);
  });
});

describe('loopIn', () => {
  it('moves the loop by the MP3 offset, a little early', () => {
    const [a, b] = loopIn([1, 2.5], 0.02, 10)!;
    expect(a).toBeCloseTo(1.02 - LOOP_SAFETY);
    expect(b).toBeCloseTo(2.52 - LOOP_SAFETY);
  });

  it('gives up on loops that do not fit', () => {
    expect(loopIn([0.001, 0.02], 0, 1)).toBeNull();
  });
});

describe('soundStart', () => {
  it('skips silence before the sound', () => {
    const data = new Float32Array(1000);
    data[441] = 0.5;
    expect(soundStart(data, 44100)).toBeCloseTo(0.01 - 0.0015, 4);
  });
});
