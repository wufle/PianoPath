/**
 * Debounce rules for reading chords. Keys light instantly, but the chord name
 * waits for the notes to settle so a rolled chord is read once, not as three
 * partial chords, and letting go of a chord doesn't flash its fragments.
 */

/** Wait after a note is added: covers a rolled or slightly uneven chord. */
export const ATTACK_MS = 50;

/** Wait after notes are only released: fingers rarely leave together. */
export const RELEASE_MS = 120;

export function isSubset(a: readonly number[], b: readonly number[]): boolean {
  const set = new Set(b);
  return a.every((n) => set.has(n));
}

/** How long to wait before treating `next` as the settled set of notes. */
export function settleDelay(prev: readonly number[], next: readonly number[]): number {
  if (next.length === prev.length && isSubset(next, prev)) return 0; // unchanged
  return isSubset(next, prev) ? RELEASE_MS : ATTACK_MS;
}
