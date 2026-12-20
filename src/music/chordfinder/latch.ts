/**
 * Keys tapped on the screen stay down until tapped again, so a chord can be
 * built one key at a time with a mouse or one finger. So that old taps don't
 * stay stuck, a tap after a pause starts a new chord: the keys from before
 * are let go first.
 */
export interface Latched {
  notes: ReadonlySet<number>;
  /** When the last tap happened (ms). */
  lastTap: number;
}

/** A pause this long between taps starts a new chord. */
export const NEW_CHORD_AFTER_MS = 4000;

export const NO_LATCHED: Latched = { notes: new Set(), lastTap: -Infinity };

/** Tap a key: it goes down, or comes up if it was down. After a pause, earlier keys are let go first. */
export function tapKey(state: Latched, note: number, now: number): Latched {
  const stale = now - state.lastTap >= NEW_CHORD_AFTER_MS;
  const notes = new Set(stale ? [] : state.notes);
  if (!stale && notes.has(note)) notes.delete(note);
  else notes.add(note);
  return { notes, lastTap: now };
}
