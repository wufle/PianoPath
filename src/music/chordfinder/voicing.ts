import { pitchClass } from '../notes';

/** Voicings around middle C when nothing is held. */
const DEFAULT_CENTRE = 60;

function cost(from: readonly number[], to: readonly number[]): number {
  // Symmetric nearest-note distance: every old note finds a new home and vice versa.
  const nearest = (n: number, set: readonly number[]) => Math.min(...set.map((m) => Math.abs(m - n)));
  return from.reduce((s, n) => s + nearest(n, to), 0) + to.reduce((s, n) => s + nearest(n, from), 0);
}

/** Every inversion of `pcs` stacked upward from a bass placed near `near`. */
function inversions(pcs: readonly number[], near: number): number[][] {
  const unique = [...new Set(pcs.map(pitchClass))].sort((a, b) => a - b);
  const result: number[][] = [];
  for (let i = 0; i < unique.length; i++) {
    const order = [...unique.slice(i), ...unique.slice(0, i)];
    for (const shift of [-12, 0, 12]) {
      const notes = [near - pitchClass(near) + order[0]! + shift];
      for (const pc of order.slice(1)) {
        let n = notes.at(-1)! + 1;
        while (pitchClass(n) !== pc) n++;
        notes.push(n);
      }
      result.push(notes);
    }
  }
  return result;
}

/**
 * The voicing of a chord (given as pitch classes) closest to the notes held
 * now, so the hands move as little as possible. G7 after C E G B → D F G B.
 */
export function closestVoicing(held: readonly number[], pcs: readonly number[]): number[] {
  if (pcs.length === 0) return [];
  if (held.length === 0) {
    // Root position around middle C.
    const root = pitchClass(pcs[0]!);
    const ordered = [root, ...pcs.map(pitchClass).filter((pc) => pc !== root)];
    return (
      inversions(ordered, DEFAULT_CENTRE).find((v) => pitchClass(v[0]!) === root && v[0]! >= 55 && v[0]! < 67) ?? []
    );
  }
  const low = Math.min(...held);
  let best: number[] = [];
  let bestCost = Infinity;
  for (const v of inversions(pcs, low)) {
    const c = cost(held, v);
    if (c < bestCost) {
      best = v;
      bestCost = c;
    }
  }
  return best;
}

export interface VoiceMove {
  from: number;
  to: number;
}

/**
 * Pair each held note with where it goes in the next voicing, nearest first,
 * for "C steps up to D" style hints.
 */
export function voiceMoves(held: readonly number[], next: readonly number[]): VoiceMove[] {
  const remainingFrom = [...held].sort((a, b) => a - b);
  const remainingTo = [...next].sort((a, b) => a - b);
  const moves: VoiceMove[] = [];
  while (remainingFrom.length && remainingTo.length) {
    let bi = 0;
    let bj = 0;
    let bd = Infinity;
    remainingFrom.forEach((f, i) =>
      remainingTo.forEach((t, j) => {
        const d = Math.abs(t - f);
        if (d < bd) {
          bd = d;
          bi = i;
          bj = j;
        }
      }),
    );
    moves.push({ from: remainingFrom[bi]!, to: remainingTo[bj]! });
    remainingFrom.splice(bi, 1);
    remainingTo.splice(bj, 1);
  }
  return moves.sort((a, b) => a.from - b.from);
}
