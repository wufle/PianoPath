import { describe, expect, it } from 'vitest';
import { ALL_LESSONS } from './content/course';
import { PASS_STARS, hasPassed, isUnlocked, newProfile, nextLessonId, withStars } from './progress';

const [first, second, third] = ALL_LESSONS;

describe('passing lessons', () => {
  it('needs two stars to open the next lesson', () => {
    expect(PASS_STARS).toBe(2);
    let p = newProfile('Test', 'fox');
    expect(isUnlocked(p, 0, false)).toBe(true);
    expect(isUnlocked(p, 1, false)).toBe(false);
    p = withStars(p, first!.id, 1);
    expect(hasPassed(p, first!.id)).toBe(false);
    expect(isUnlocked(p, 1, false)).toBe(false);
    p = withStars(p, first!.id, 2);
    expect(isUnlocked(p, 1, false)).toBe(true);
    expect(isUnlocked(p, 2, false)).toBe(false);
  });

  it('keeps the best result', () => {
    const p = withStars(withStars(newProfile('Test', 'fox'), first!.id, 3), first!.id, 1);
    expect(p.stars[first!.id]).toBe(3);
  });

  it('keeps lessons that were already played open', () => {
    // Played under the old one-star rule: still open.
    const p = { ...newProfile('Test', 'fox'), stars: { [first!.id]: 1, [second!.id]: 1 } };
    expect(isUnlocked(p, 1, false)).toBe(true);
    expect(isUnlocked(p, 2, false)).toBe(false);
  });

  it('suggests the first lesson not passed yet', () => {
    const p = { ...newProfile('Test', 'fox'), stars: { [first!.id]: 3, [second!.id]: 1 } };
    expect(nextLessonId(p)).toBe(second!.id);
    expect(nextLessonId({ ...p, stars: { ...p.stars, [second!.id]: 2 } })).toBe(third!.id);
  });

  it('opens everything when a grown-up asks', () => {
    expect(isUnlocked(newProfile('Test', 'fox'), 5, true)).toBe(true);
  });
});
