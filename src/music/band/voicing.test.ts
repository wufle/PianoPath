import { describe, expect, it } from 'vitest';
import { closeVoicing, leadVoicing, nearest } from './voicing';

describe('voicing', () => {
  it('stacks chord notes upwards from a low note', () => {
    expect(closeVoicing([0, 4, 7], 60)).toEqual([60, 64, 67]);
    expect(closeVoicing([0, 4, 7], 62)).toEqual([64, 67, 72]);
  });

  it('finds the nearest note of a pitch class inside a range', () => {
    expect(nearest(0, 50, 28, 52)).toBe(48);
    expect(nearest(7, 40, 28, 52)).toBe(43);
  });

  it('moves to the nearest inversion, like a pianist', () => {
    const c = leadVoicing([0, 4, 7], null, 52, 74);
    const f = leadVoicing([5, 9, 0], c, 52, 74);
    // C (60 64 67) to F: C stays, E and G step up to F and A.
    expect(c).toEqual([60, 64, 67]);
    expect(f).toEqual([60, 65, 69]);
  });
});
