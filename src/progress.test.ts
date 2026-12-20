import { describe, expect, it } from 'vitest';
import { ALL_LESSONS, COURSE } from './content/course';
import {
  PASS_STARS,
  currentUnitIndex,
  hasPassed,
  isUnlocked,
  newProfile,
  nextLessonId,
  unitProgress,
  withStars,
} from './progress';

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

describe('unit progress on Home', () => {
  it('opens the unit with the next lesson and counts what is done', () => {
    let p = newProfile('Test', 'fox');
    expect(currentUnitIndex(p)).toBe(0);
    expect(unitProgress(p, 0, false)).toMatchObject({ done: 0, stars: 0, started: true, finished: false });
    expect(unitProgress(p, 1, false).started).toBe(false);
    expect(unitProgress(p, 1, true).started).toBe(true);
    for (const l of COURSE[0]!.lessons) p = withStars(p, l.id, 3);
    const u0 = unitProgress(p, 0, false);
    expect(u0).toMatchObject({ done: u0.total, stars: u0.total * 3, finished: true });
    expect(currentUnitIndex(p)).toBe(1);
    expect(unitProgress(p, 1, false).started).toBe(true);
  });

  it('keeps the last unit open when everything is done', () => {
    let p = newProfile('Test', 'fox');
    for (const l of ALL_LESSONS) p = withStars(p, l.id, 2);
    expect(currentUnitIndex(p)).toBe(COURSE.length - 1);
  });
});
