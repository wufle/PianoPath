import { describe, expect, it } from 'vitest';
import {
  PARROT_LEVELS,
  START_FEATHERS,
  isParrotBest,
  nextNote,
  noteGap,
  parrotHear,
  parrotLevel,
  parrotNextRound,
  parrotRetry,
  parrotSang,
  sameNote,
  startParrot,
  type ParrotGame,
} from './parrot';

/** Small seeded random numbers, so tests repeat. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Play the whole tune correctly. */
const copyAll = (g: ParrotGame) => g.tune.reduce(parrotHear, g);

describe('Echo Parrot tunes', () => {
  it.each(PARROT_LEVELS.map((l) => [l.id, l] as const))('%s tunes stay in the pool and move by small jumps', (_, level) => {
    const rng = seeded(7);
    for (let run = 0; run < 50; run++) {
      const tune: number[] = [];
      for (let i = 0; i < 20; i++) tune.push(nextNote(rng, level, tune));
      tune.forEach((n, i) => {
        expect(level.pool).toContain(n);
        if (i > 0) expect(Math.abs(level.pool.indexOf(n) - level.pool.indexOf(tune[i - 1]!))).toBeLessThanOrEqual(level.maxLeap);
        if (i > 1) expect(n === tune[i - 1] && n === tune[i - 2]).toBe(false);
      });
    }
  });

  it('mostly moves by step', () => {
    const rng = seeded(3);
    const level = parrotLevel('eagle');
    const tune: number[] = [];
    for (let i = 0; i < 2000; i++) tune.push(nextNote(rng, level, tune));
    let steps = 0;
    for (let i = 1; i < tune.length; i++)
      if (Math.abs(level.pool.indexOf(tune[i]!) - level.pool.indexOf(tune[i - 1]!)) === 1) steps++;
    expect(steps / tune.length).toBeGreaterThan(0.4);
  });

  it('sings a little faster as tunes grow, but never too fast', () => {
    expect(noteGap(2)).toBeCloseTo(0.7);
    expect(noteGap(8)).toBeLessThan(noteGap(4));
    expect(noteGap(40)).toBe(0.42);
  });

  it('counts the same note in another octave', () => {
    expect(sameNote(60, 72)).toBe(true);
    expect(sameNote(60, 48)).toBe(true);
    expect(sameNote(60, 62)).toBe(false);
  });
});

describe('Echo Parrot game', () => {
  it('starts with the level’s first tune and three feathers', () => {
    const g = startParrot('eagle', seeded(1));
    expect(g.tune).toHaveLength(3);
    expect(g.feathers).toBe(START_FEATHERS);
    expect(g.phase).toBe('listen');
  });

  it('ignores keys while the parrot sings', () => {
    const g = startParrot('chick', seeded(1));
    expect(parrotHear(g, 61)).toBe(g);
  });

  it('grows the tune by one note after a perfect copy, keeping the old notes', () => {
    const rng = seeded(2);
    let g = parrotSang(startParrot('parrot', rng));
    g = copyAll(g);
    expect(g.phase).toBe('right');
    expect(g.score).toBe(2);
    const before = g.tune;
    g = parrotNextRound(g, rng);
    expect(g.tune).toHaveLength(3);
    expect(g.tune.slice(0, 2)).toEqual(before);
    expect(g.phase).toBe('listen');
    expect(g.played).toEqual([]);
  });

  it('a wrong note costs a feather and the parrot sings it again with lit keys', () => {
    let g = parrotSang(startParrot('chick', seeded(4)));
    const wrong = g.tune[0] === 60 ? 62 : 60;
    g = parrotHear(g, wrong);
    expect(g.phase).toBe('wrong');
    expect(g.feathers).toBe(START_FEATHERS - 1);
    expect(g.wrongNote).toBe(wrong);
    const tune = g.tune;
    g = parrotRetry(g);
    expect(g.tune).toEqual(tune);
    expect(g.showKeys).toBe(true);
    expect(g.phase).toBe('listen');
    // Next right answer hides the keys again.
    g = parrotNextRound(copyAll(parrotSang(g)), seeded(5));
    expect(g.showKeys).toBe(false);
  });

  it('ends when the feathers run out, keeping the best tune copied', () => {
    const rng = seeded(9);
    let g = parrotNextRound(copyAll(parrotSang(startParrot('chick', rng))), rng);
    for (let i = 0; i < START_FEATHERS; i++) {
      g = parrotSang(g);
      g = parrotHear(g, g.tune[0]! + 1);
      if (g.phase === 'wrong') g = parrotRetry(g);
    }
    expect(g.phase).toBe('over');
    expect(g.feathers).toBe(0);
    expect(g.score).toBe(2);
  });

  it('checks saved best scores', () => {
    expect(isParrotBest({ chick: 4, eagle: 9 })).toBe(true);
    expect(isParrotBest({ owl: 4 })).toBe(false);
    expect(isParrotBest([])).toBe(false);
  });
});
