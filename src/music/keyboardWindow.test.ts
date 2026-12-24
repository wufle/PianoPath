import { describe, expect, it } from 'vitest';
import { keyboardWindow } from './keyboardLayout';

describe('keyboardWindow', () => {
  it('starts around middle C', () => {
    expect(keyboardWindow(2, 0)).toMatchObject({ low: 48, high: 72, base: 48 });
    expect(keyboardWindow(4, 0)).toMatchObject({ low: 36, high: 84, base: 48 });
  });
  for (const octaves of [2, 3, 4])
    it(`moves on every press until the end of the piano (${octaves} octaves)`, () => {
      for (const dir of [1, -1]) {
        let w = keyboardWindow(octaves, 0);
        while (dir > 0 ? w.canHigher : w.canLower) {
          const next = keyboardWindow(octaves, w.shift + dir);
          expect(next.low).toBe(w.low + dir * 12);
          w = next;
          expect(w.low).toBeGreaterThanOrEqual(21);
          expect(w.high).toBeLessThanOrEqual(108);
          expect(w.base).toBeGreaterThanOrEqual(w.low);
          expect(w.base + 16).toBeLessThanOrEqual(w.high);
        }
        expect(dir > 0 ? w.high : w.low).toBe(dir > 0 ? 108 : 24);
      }
    });
  it('stays movable when the screen gets wider', () => {
    const w = keyboardWindow(4, keyboardWindow(2, 99).shift);
    expect(w.high).toBe(108);
    expect(keyboardWindow(4, w.shift - 1).low).toBe(w.low - 12);
  });
});
