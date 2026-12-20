import { describe, expect, it } from 'vitest';
import { ATTACK_MS, RELEASE_MS, settleDelay } from './settle';

describe('settleDelay', () => {
  it('waits briefly when notes are added (rolled chord)', () => {
    expect(settleDelay([60], [60, 64])).toBe(ATTACK_MS);
    expect(settleDelay([], [60])).toBe(ATTACK_MS);
  });

  it('waits longer when notes are only released', () => {
    expect(settleDelay([60, 64, 67], [60, 67])).toBe(RELEASE_MS);
    expect(settleDelay([60, 64, 67], [])).toBe(RELEASE_MS);
  });

  it('treats a changed chord as an attack', () => {
    expect(settleDelay([60, 64, 67], [60, 65, 69])).toBe(ATTACK_MS);
  });

  it('does not wait when nothing changed', () => {
    expect(settleDelay([60, 64], [60, 64])).toBe(0);
  });

  it('keeps release slower than attack', () => {
    expect(RELEASE_MS).toBeGreaterThan(ATTACK_MS);
    expect(ATTACK_MS).toBeGreaterThanOrEqual(40);
    expect(ATTACK_MS).toBeLessThanOrEqual(60);
  });
});
