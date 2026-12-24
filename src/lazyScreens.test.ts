import { describe, expect, it } from 'vitest';
import { shouldReload } from './lazyScreens';

describe('shouldReload', () => {
  it('reloads once for a new version, never in a loop, and not offline', () => {
    expect(shouldReload(true, 0, 1e12)).toBe(true);
    expect(shouldReload(true, 1e12 - 5_000, 1e12)).toBe(false);
    expect(shouldReload(false, 0, 1e12)).toBe(false);
  });
});
