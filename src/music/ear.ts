/** Listening games: "higher or lower?" and "copy me". */

export type Rng = () => number;

const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;

/** Two different notes from `pool`, at least `minGap` semitones apart. */
export function higherLowerRound(rng: Rng, pool: readonly number[], minGap: number): [number, number] {
  for (let i = 0; i < 100; i++) {
    const a = pick(rng, pool);
    const b = pick(rng, pool);
    if (Math.abs(a - b) >= minGap) return [a, b];
  }
  throw new Error('Pool too small for that gap');
}

/** A short tune to copy: `length` notes from `pool`, never the same note three times running. */
export function copyRound(rng: Rng, pool: readonly number[], length: number): number[] {
  const out: number[] = [];
  while (out.length < length) {
    const n = pick(rng, pool);
    if (out.length >= 2 && out[out.length - 1] === n && out[out.length - 2] === n) continue;
    out.push(n);
  }
  return out;
}

export type CopyCheck = 'keep-going' | 'correct' | 'wrong';

/** Compare what has been played so far with the tune. */
export function checkCopy(target: readonly number[], played: readonly number[]): CopyCheck {
  for (let i = 0; i < played.length; i++) if (played[i] !== target[i]) return 'wrong';
  return played.length >= target.length ? 'correct' : 'keep-going';
}
