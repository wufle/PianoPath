import { describe, expect, it } from 'vitest';
import {
  FROG_LEVELS,
  FrogGame,
  HELP_AFTER,
  SPLASH_LOCK,
  EMPTY_STASH,
  TOO_CLOSE,
  WRONG_GAIN,
  endlessRank,
  frogRank,
  hopName,
  hopSize,
  hopWords,
  hopsOnSign,
  isFrogRecords,
  isFrogStash,
  makePath,
  multiplierFor,
  newSkins,
  padsFor,
  rng,
  withFrogBest,
} from './frog';
import { isBlack } from './notes';

const level = (id: string) => FROG_LEVELS.find((l) => l.id === id)!;
const wait = (g: FrogGame, s: number) => {
  const out = [];
  for (let t = 0; t < s; t += 0.05) out.push(...g.update(0.05));
  return out;
};
const begin = (id: string, seed = 5) => {
  const g = new FrogGame(level(id), seed);
  g.press(g.level.start);
  return g;
};
/** A white key that is neither the target nor the frog's own pad (any octave). */
const wrongKey = (g: FrogGame) => g.pads.find((p) => (p - g.hop!.to) % 12 !== 0 && (p - g.hop!.from) % 12 !== 0)!;

describe('intervals', () => {
  it('counts both ends on white keys, and every key for half steps', () => {
    expect(hopSize(60, 62, 'white')).toBe(2);
    expect(hopSize(64, 60, 'white')).toBe(3);
    expect(hopSize(60, 67, 'white')).toBe(5);
    expect(hopSize(60, 72, 'white')).toBe(8);
    expect(hopSize(64, 65, 'half')).toBe(1);
  });
  it('names them', () => {
    expect(hopWords({ size: 3, up: true }, 'white')).toBe('Skip up');
    expect(hopWords({ size: 1, up: false }, 'half')).toBe('Half step down');
    expect(hopName(9, 'white')).toBeNull();
  });
});

describe('paths', () => {
  it.each(FROG_LEVELS.map((l) => [l.id, l] as const))(
    '%s: always joined up, on the pads, and home at the end',
    (_, l) => {
      const pads = padsFor(l);
      for (let seed = 1; seed <= (l.endless ? 3 : 200); seed++) {
        const path = makePath(l, rng(seed));
        expect(path).toHaveLength(l.hops + l.run);
        let at = l.start;
        for (const h of path) {
          expect(h.from).toBe(at);
          expect(pads).toContain(h.to);
          expect(l.sizes).toContain(h.size);
          expect(hopSize(h.from, h.to, l.unit)).toBe(h.size);
          expect(h.up).toBe(h.to > h.from);
          expect(h.golden || l.cues.includes(h.cue)).toBe(true);
          at = h.to;
        }
        expect(at).toBe(l.start);
        if (!l.endless) expect(path.filter((h) => h.golden)).toHaveLength(l.run);
      }
    },
  );
  it('uses every size and cue a level has, nearly always', () => {
    for (const l of FROG_LEVELS.filter((x) => !x.endless)) {
      let all = 0;
      for (let seed = 1; seed <= 100; seed++) {
        const path = makePath(l, rng(seed * 77));
        if (l.sizes.every((s) => path.some((h) => h.size === s)) && l.cues.every((c) => path.some((h) => h.cue === c)))
          all++;
      }
      expect(all, l.id).toBeGreaterThanOrEqual(85);
    }
  });
  it('starts on a pad, and the keys fit an on-screen keyboard', () => {
    for (const l of FROG_LEVELS) {
      expect(padsFor(l)).toContain(l.start);
      expect(isBlack(l.low) || isBlack(l.high)).toBe(false);
    }
  });
});

describe('FrogGame', () => {
  it('waits for the first pad', () => {
    const g = new FrogGame(level('steps'), 3);
    expect(g.press(62)?.type).toBe('wrong');
    expect(g.splashes).toBe(0);
    expect(g.press(60)?.type).toBe('start');
    expect(g.hop).toBe(g.path[0]);
  });

  it('a perfect run is an S with every firefly', () => {
    const g = begin('mix');
    for (const h of g.path) expect(g.press(h.to)).toMatchObject({ type: 'hop', clean: true });
    expect(g.finished).toBe(true);
    expect(g.rank).toBe('S');
    expect(g.flies).toBe(12 + 4 * 2);
    expect(g.press(60)).toBeNull();
    expect(g.tune).toHaveLength(17);
  });

  it('a wrong hop splashes, says what it was, and stays put', () => {
    const g = begin('steps');
    // The first step can only go up to D from C at the bottom.
    expect(g.press(64)).toMatchObject({ type: 'wrong', played: 'Skip up', tries: 1 });
    expect(g.done).toBe(0);
    expect(g.help).toBe(true);
    expect(g.press(65)).toBeNull(); // still splashing
    wait(g, SPLASH_LOCK + 0.1);
    expect(g.press(62)).toMatchObject({ type: 'hop', clean: false });
    expect(g.flies).toBe(0);
    expect(g.score).toBeLessThan(50);
    expect(g.help).toBe(false);
  });

  it('black keys are water when hopping on white ones', () => {
    const g = begin('steps');
    expect(g.press(61)).toMatchObject({ type: 'wrong', played: null });
  });

  it('own pad croaks, and the right letter in another octave costs nothing', () => {
    const g = begin('steps');
    expect(g.press(60)).toEqual({ type: 'croak' });
    expect(g.press(74)).toEqual({ type: 'far', midi: 74 });
    expect(g.splashes).toBe(0);
  });

  it('a MIDI player can start in any octave and stay there', () => {
    const g = new FrogGame(level('steps'), 3);
    expect(g.press(48)).toMatchObject({ type: 'far' });
    expect(g.press(48, { mayShift: true })?.type).toBe('start');
    expect(g.press(62, { mayShift: true })?.type).toBe('far');
    expect(g.press(50, { mayShift: true })).toMatchObject({ type: 'hop', clean: true });
  });

  it('the microphone may hear another octave', () => {
    const g = new FrogGame(level('steps'), 3);
    expect(g.press(72, { anyOctave: true })?.type).toBe('start');
    expect(g.press(50, { anyOctave: true })?.type).toBe('hop');
  });

  it('an octave hop counts through the microphone even though the letter is the same', () => {
    const g = begin('wide');
    g.path[0] = { from: 60, to: 72, size: 8, up: true, cue: 'words', golden: false };
    expect(g.press(60, { anyOctave: true })?.type).toBe('hop');
  });

  it('helps after a while, at no cost', () => {
    const g = begin('skips');
    expect(wait(g, HELP_AFTER + 0.2).map((e) => e.type)).toEqual(['help']);
    expect(g.press(g.hop!.to)).toMatchObject({ clean: true });
  });

  it('the gator waits for the start, then closes in and eats you', () => {
    const g = new FrogGame(level('bass'), 9);
    expect(wait(g, 30)).toEqual([]);
    g.press(48);
    const events = wait(g, g.hunt).map((e) => e.type);
    expect(events).toEqual(['help', 'close', 'caught']);
    expect(g.rank).toBe('D');
    expect(g.press(g.target)).toBeNull();
  });

  it('wrong notes let it gain, clean hops shake it off, quick ones more', () => {
    const g = begin('mix');
    const start = g.danger;
    g.press(wrongKey(g));
    expect(g.danger).toBeCloseTo(start + WRONG_GAIN);
    wait(g, SPLASH_LOCK + 0.1);
    g.press(g.hop!.to);
    const slow = begin('mix');
    const quick = begin('mix');
    slow.danger = quick.danger = 0.5;
    wait(slow, 5);
    slow.danger = 0.5;
    slow.press(slow.hop!.to);
    quick.press(quick.hop!.to);
    expect(quick.danger).toBeLessThan(slow.danger);
    expect(quick.score).toBeGreaterThan(slow.score);
  });

  it('a slow but careful beginner gets across every swamp', () => {
    for (const l of FROG_LEVELS.filter((x) => !x.endless)) {
      const g = begin(l.id, 11);
      while (!g.over) {
        wait(g, 2.4);
        g.press(g.hop!.to);
      }
      expect(g.finished, l.id).toBe(true);
      expect(g.danger, l.id).toBeLessThan(TOO_CLOSE);
    }
  });

  it('too many wrong notes and it is over', () => {
    const g = begin('steps');
    for (let i = 0; i < 4; i++) {
      const r = g.press(wrongKey(g));
      expect(r).toMatchObject({ type: 'wrong', caught: i === 3 });
      if (!g.over) wait(g, SPLASH_LOCK + 0.1);
    }
    expect(g.caught).toBe(true);
  });

  it('endless speeds up and hides a golden run now and then', () => {
    const g = begin('endless');
    const before = g.hunt;
    for (let i = 0; i < 45; i++) g.press(g.hop!.to);
    expect(g.hunt).toBeCloseTo(before / 2);
    g.done = 13;
    expect(hopsOnSign(g)).toMatchObject({ index: 1 });
    expect(hopsOnSign(g).hops).toHaveLength(4);
    expect(g.tune).toHaveLength(14);
  });

  it('a run of clean hops builds and breaks', () => {
    const g = begin('mix');
    g.press(g.hop!.to);
    g.press(g.hop!.to);
    expect(g.combo).toBe(2);
    g.press(wrongKey(g));
    expect(g.combo).toBe(0);
    expect(g.bestCombo).toBe(2);
  });

  it('shows the golden run all at once', () => {
    const g = begin('mix');
    expect(hopsOnSign(g).hops).toHaveLength(1);
    for (let i = 0; i < 13; i++) g.press(g.hop!.to);
    expect(hopsOnSign(g)).toMatchObject({ index: 1 });
    expect(hopsOnSign(g).hops).toHaveLength(4);
  });
});

describe('score, ranks and unlocks', () => {
  it('builds a multiplier and says when it goes up', () => {
    expect([0, 4, 5, 10, 18].map(multiplierFor)).toEqual([1, 1, 2, 3, 4]);
    const g = begin('mix');
    const ups = g.path.slice(0, 5).map((h) => {
      const r = g.press(h.to);
      return r?.type === 'hop' && r.levelUp;
    });
    expect(ups).toEqual([false, false, false, false, true]);
  });
  it('ranks', () => {
    expect([frogRank(14, 14), frogRank(13, 14), frogRank(10, 14), frogRank(2, 14)]).toEqual(['S', 'A', 'B', 'C']);
    expect([endlessRank(3), endlessRank(60)]).toEqual(['D', 'S']);
  });
  it('keeps the best of each, and forgets the old firefly records', () => {
    let r = withFrogBest({}, 'steps', { score: 900, rank: 'A', hops: 14 });
    r = withFrogBest(r, 'steps', { score: 1200, rank: 'C', hops: 12 });
    expect(r).toEqual({ steps: { score: 1200, rank: 'A', hops: 14 } });
    expect(isFrogRecords(r)).toBe(true);
    expect(isFrogRecords({ steps: { stars: 3, flies: 16 } })).toBe(false);
  });
  it('fireflies open frogs', () => {
    expect(newSkins(30, 105).map((k) => k.id)).toEqual(['toxic', 'ninja']);
    expect(newSkins(40, 60)).toEqual([]);
    expect(isFrogStash(EMPTY_STASH)).toBe(true);
    expect(isFrogStash({ flies: 3, skin: 'nope' })).toBe(false);
  });
});
