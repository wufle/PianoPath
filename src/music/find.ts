/** The "Press a C" games: which keys to show, and how many finds finish a prompt. */
import type { FindPrompt } from '../content/course';
import { pitchClass } from './notes';

export interface KeyRange {
  low: number;
  high: number;
}

/**
 * Keys to show for a set of prompts: three octaves on a wide screen, two on a
 * narrow one, always with every exact note that's asked for.
 */
export function findRange(prompts: readonly FindPrompt[], wide: boolean): KeyRange {
  if (wide) return { low: 48, high: 84 };
  const exact = prompts.flatMap((p) => (p.exact ? p.accept : []));
  for (const low of [48, 60]) if (exact.every((m) => m >= low && m <= low + 24)) return { low, high: low + 24 };
  return { low: 48, high: 84 };
}

/** Finds needed for a prompt. Never more different keys than there are on the screen. */
export function promptNeed(p: FindPrompt, range: KeyRange): number {
  if (p.chord) return p.accept.length;
  const count = p.count ?? 1;
  if (!p.distinct) return count;
  let there = 0;
  for (let m = range.low; m <= range.high; m++) if (p.accept.includes(p.exact ? m : pitchClass(m))) there++;
  return Math.min(count, there);
}
