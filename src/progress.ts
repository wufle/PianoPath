/** Player profiles and their stars, kept in this browser's localStorage. */
import { ALL_LESSONS, COURSE } from './content/course';

export interface Profile {
  id: string;
  name: string;
  avatar: string;
  /** Best stars per lesson id. */
  stars: Record<string, number>;
  /** Days (YYYY-MM-DD) with practice, for the streak. */
  days: string[];
  /** Skin id (see themes.ts). */
  theme?: string;
}

export interface ProgressData {
  profiles: Profile[];
  activeId: string | null;
}

export const EMPTY_PROGRESS: ProgressData = { profiles: [], activeId: null };

export function isProgress(v: unknown): v is ProgressData {
  return (
    typeof v === 'object' &&
    v !== null &&
    Array.isArray((v as ProgressData).profiles) &&
    (v as ProgressData).profiles.every((p) => typeof p.id === 'string' && typeof p.stars === 'object')
  );
}

export function newProfile(name: string, avatar: string): Profile {
  return { id: Math.random().toString(36).slice(2, 10), name: name.trim() || 'Player', avatar, stars: {}, days: [] };
}

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Record stars for a lesson, keeping the best result. */
export function withStars(p: Profile, lessonId: string, stars: number): Profile {
  const day = today();
  return {
    ...p,
    stars: { ...p.stars, [lessonId]: Math.max(p.stars[lessonId] ?? 0, stars) },
    days: p.days.includes(day) ? p.days : [...p.days.slice(-60), day],
  };
}

/** Consecutive days of practice ending today or yesterday. */
export function streak(p: Profile): number {
  const set = new Set(p.days);
  const d = new Date();
  const key = () =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (!set.has(key())) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(key())) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function totalStars(p: Profile): number {
  return Object.values(p.stars).reduce((a, b) => a + b, 0);
}

/** Stars a lesson needs before the next one opens. */
export const PASS_STARS = 2;

export function hasPassed(p: Profile, lessonId: string): boolean {
  return (p.stars[lessonId] ?? 0) >= PASS_STARS;
}

/** A lesson is open once the one before it has been passed (PASS_STARS). */
export function isUnlocked(p: Profile, lessonIndex: number, unlockAll: boolean): boolean {
  if (unlockAll || lessonIndex === 0) return true;
  // Lessons already played stay open, even if new lessons are added before them.
  const lesson = ALL_LESSONS[lessonIndex];
  if (lesson && (p.stars[lesson.id] ?? 0) > 0) return true;
  const prev = ALL_LESSONS[lessonIndex - 1];
  return !!prev && hasPassed(p, prev.id);
}

/** The first lesson not passed yet, to suggest next. */
export function nextLessonId(p: Profile): string | undefined {
  return ALL_LESSONS.find((l) => !hasPassed(p, l.id))?.id;
}

/** How far a player is through one unit, for its folded line on Home. */
export interface UnitProgress {
  done: number;
  total: number;
  stars: number;
  /** Some lesson in it can be played. */
  started: boolean;
  /** Every lesson passed. */
  finished: boolean;
}

export function unitProgress(p: Profile, unitIndex: number, unlockAll: boolean): UnitProgress {
  const lessons = COURSE[unitIndex]?.lessons ?? [];
  const done = lessons.filter((l) => hasPassed(p, l.id)).length;
  return {
    done,
    total: lessons.length,
    stars: lessons.reduce((a, l) => a + (p.stars[l.id] ?? 0), 0),
    started: lessons.some((l) => isUnlocked(p, ALL_LESSONS.indexOf(l), unlockAll)),
    finished: lessons.length > 0 && done === lessons.length,
  };
}

/** The unit Home opens by itself: the one holding the next lesson, or the last one when all are done. */
export function currentUnitIndex(p: Profile): number {
  const next = nextLessonId(p);
  const i = COURSE.findIndex((u) => u.lessons.some((l) => l.id === next));
  return i >= 0 ? i : COURSE.length - 1;
}
