/**
 * Where the notes of a chord go: inversions that move as little as possible
 * from the last chord (like a pianist keeping their hand in one place), and
 * the nearest note of a pitch class to a target.
 */
import { pc } from './chords';

/** Chord notes stacked upwards from the first one at or above `low`. */
export function closeVoicing(pcs: readonly number[], low: number): number[] {
  return pcs.map((p) => low + pc(p - low)).sort((a, b) => a - b);
}

/** The pitch with class `p` nearest to `target` (ties go down), kept inside lo–hi. */
export function nearest(p: number, target: number, lo: number, hi: number): number {
  let best = lo + pc(p - lo);
  for (let m = best; m <= hi; m += 12) if (Math.abs(m - target) < Math.abs(best - target)) best = m;
  return best;
}

function movement(a: readonly number[], b: readonly number[]): number {
  if (a.length === b.length) return a.reduce((s, x, i) => s + Math.abs(x - b[i]!), 0);
  // Different sizes: each new note to its closest old note.
  return a.reduce((s, x) => s + Math.min(...b.map((y) => Math.abs(x - y))), 0) + 2;
}

/**
 * The inversion of a chord, inside lo–hi, that moves least from the last
 * chord. With no last chord, the one nearest the middle of the range.
 */
export function leadVoicing(pcs: readonly number[], prev: readonly number[] | null, lo: number, hi: number): number[] {
  const seen = new Set<string>();
  const options: number[][] = [];
  for (let start = lo; start < lo + 12; start++) {
    const v = closeVoicing(pcs, start);
    const id = v.join();
    if (v[v.length - 1]! <= hi && !seen.has(id)) {
      seen.add(id);
      options.push(v);
    }
  }
  if (options.length === 0) return closeVoicing(pcs, lo);
  const centre = (lo + hi) / 2;
  const mid = (v: readonly number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const cost = (v: number[]) =>
    (prev?.length ? movement(v, prev) : 0) + Math.abs(mid(v) - centre) * (prev?.length ? 0.15 : 1);
  return options.reduce((best, v) => (cost(v) < cost(best) ? v : best));
}
