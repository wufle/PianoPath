import { describe, expect, it } from 'vitest';
import { NEW_CHORD_AFTER_MS, NO_LATCHED, tapKey } from './latch';

const tap = (notes: number[], times: number[]) => notes.reduce((s, n, i) => tapKey(s, n, times[i]!), NO_LATCHED);

describe('tapKey', () => {
  it('builds a chord one key at a time', () => {
    expect([...tap([60, 64, 67], [0, 500, 900]).notes]).toEqual([60, 64, 67]);
  });

  it('lets a key go when it is tapped again', () => {
    expect([...tap([60, 64, 60], [0, 500, 900]).notes]).toEqual([64]);
  });

  it('starts a new chord after a pause, so old keys do not stay stuck', () => {
    const s = tap([60, 64, 67, 62], [0, 300, 600, 600 + NEW_CHORD_AFTER_MS]);
    expect([...s.notes]).toEqual([62]);
  });

  it('after a pause, tapping a key that was down plays it again rather than letting it go', () => {
    const s = tap([60, 64, 60], [0, 300, 300 + NEW_CHORD_AFTER_MS]);
    expect([...s.notes]).toEqual([60]);
  });
});
