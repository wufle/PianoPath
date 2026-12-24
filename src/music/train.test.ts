import { describe, expect, it } from 'vitest';
import {
  MAX_SPEAKERS,
  TRAIN_LEVELS,
  TrainGame,
  countIn,
  habitOf,
  isTrainRecords,
  stretches,
  targetsOf,
  trackPosition,
  withBestRide,
  type TrainEvent,
  type TrainLevel,
} from './train';

const level = (id: string) => TRAIN_LEVELS.find((l) => l.id === id)!;

/** Ride a level with a player who presses at `when(beat, index)` seconds (null = no press). */
function ride(l: TrainLevel, when: (beat: number, i: number, spb: number) => number | null, lag = 0) {
  const game = new TrainGame(l, lag);
  const events: TrainEvent[] = [];
  const presses = targetsOf(l)
    .map((t, i) => when(t.beat, i, game.spb))
    .filter((t): t is number => t !== null)
    .sort((a, b) => a - b);
  for (let t = -2; t < (game.length + 1) * game.spb; t += 1 / 60) {
    while (presses.length && presses[0]! <= t) game.press(presses.shift()!);
    events.push(...game.update(t));
  }
  return { game, events };
}

/** A small, repeatable wobble. */
const wobble = (i: number, size: number) => Math.sin(i * 12.9898) * size;

describe('train levels', () => {
  it('have unique ids and whole bars in every stretch', () => {
    expect(new Set(TRAIN_LEVELS.map((l) => l.id)).size).toBe(TRAIN_LEVELS.length);
    for (const l of TRAIN_LEVELS)
      for (const s of stretches(l)) {
        expect(s.from % l.beatsPerBar).toBe(0);
        expect((s.to - s.from) % s.every).toBe(0);
      }
  });

  it('start and end on open track, and join up station to station', () => {
    TRAIN_LEVELS.forEach((l, i) => {
      expect(l.track[0]!.kind).toBe('open');
      expect(l.track.at(-1)!.kind).toBe('open');
      if (i > 0) expect(l.from).toBe(TRAIN_LEVELS[i - 1]!.to);
    });
  });

  it('show every ring on open track, only beat 1 in mist and none in tunnels', () => {
    const ts = targetsOf(level('mist'));
    expect(ts.filter((t) => t.kind === 'open').every((t) => t.ring)).toBe(true);
    expect(ts.filter((t) => t.kind === 'mist' && t.ring).every((t) => t.beat % 4 === 0)).toBe(true);
    expect(ts.filter((t) => t.kind === 'mist' && t.ring)).toHaveLength(8);
    expect(ts.some((t) => t.kind === 'tunnel' && t.ring)).toBe(false);
  });
});

describe('riding', () => {
  it.each(TRAIN_LEVELS.map((l) => l.id))('%s gives three stars to a steady player', (id) => {
    const { game, events } = ride(level(id), (b, i, spb) => b * spb + wobble(i, 0.035));
    expect(game.won).toBe(true);
    expect(game.stars).toBe(3);
    expect(game.extras).toBe(0);
    expect(game.speakers).toBeGreaterThan(2);
    expect(game.speakers).toBeLessThanOrEqual(MAX_SPEAKERS);
    expect(habitOf(game)).toBe('steady');
    expect(events.at(-1)!.type).toBe('arrive');
    expect(game.tunnels.every((t) => t.result === 'onTime')).toBe(true);
  });

  it.each(TRAIN_LEVELS.map((l) => l.id))('%s gets caught when nobody drives', (id) => {
    const { game, events } = ride(level(id), () => null);
    expect(game.won).toBe(false);
    expect(game.stars).toBe(0);
    expect(events.at(-1)!.type).toBe('caught');
  });

  it('a slow connection is learnt, not punished', () => {
    const { game } = ride(level('meadow'), (b, i, spb) => b * spb + 0.1 + wobble(i, 0.02));
    expect(game.stars).toBe(3);
    expect(game.lag).toBeGreaterThan(0.07);
  });

  it('always pressing far too early stays early', () => {
    const { game } = ride(level('meadow'), (b, _i, spb) => b * spb - 0.22);
    expect(game.targets.at(-1)!.rating).toBe('early');
    expect(game.stars).toBeLessThan(3);
    expect(habitOf(game)).toBe('rushes');
  });

  it('counts a chord as one hit', () => {
    const game = new TrainGame(level('meadow'));
    expect(game.press(0).type).toBe('hit');
    expect(game.press(0.02).type).toBe('free');
    expect(game.press(0.04).type).toBe('free');
    expect(game.extras).toBe(0);
  });

  it('ignores presses in the count-in and counts presses between rings as extra', () => {
    const game = new TrainGame(level('snow'));
    expect(game.press(-1.5).type).toBe('free');
    expect(game.press(0.01).type).toBe('hit');
    expect(game.press(0.5).type).toBe('extra');
  });

  it('blasts the monster back after every run of hits', () => {
    const game = new TrainGame(level('meadow'));
    const blasts: number[] = [];
    for (let b = 0; b < 13; b++) {
      const r = game.press(b * game.spb);
      if (r.type === 'hit' && r.blast) blasts.push(b);
      game.update(b * game.spb);
    }
    expect(blasts).toEqual([5, 11]);
    expect(game.speakers).toBe(2);
    expect(game.gap).toBe(1);
  });

  it('hammering the keys does not earn three stars', () => {
    const l = level('meadow');
    const game = new TrainGame(l);
    for (let t = -1; t < 40 * game.spb && !game.over; t += 0.01) {
      if (Math.round(t * 100) % 16 === 0) game.press(t);
      game.update(t);
    }
    expect(game.stars).toBeLessThan(2);
  });

  it('lets the monster closer more slowly on easier levels', () => {
    const gapAfter = (id: string) => {
      const g = new TrainGame(level(id));
      g.update(g.spb * 1.6);
      return g.gap;
    };
    expect(gapAfter('meadow')).toBeGreaterThan(gapAfter('night'));
  });
});

describe('tunnels', () => {
  /** On the beat outside; in tunnels the pulse runs `rate` times as fast. */
  const drifting = (l: TrainLevel, rate: number) => {
    const all = stretches(l);
    return (b: number, _i: number, spb: number) => {
      const s = all.find((x) => b >= x.from && b < x.to)!;
      if (s.kind !== 'tunnel') return b * spb;
      return (s.from + (b - s.from) / rate) * spb;
    };
  };

  it('says when you sped up in the dark, without failing every beat', () => {
    const l = level('night');
    const { game } = ride(l, drifting(l, 1.05));
    expect(game.won).toBe(true);
    expect(game.tunnels.at(-1)!.result).toBe('early');
    expect(habitOf(game)).toBe('rushesInTunnels');
    const dark = game.targets.filter((t) => t.kind === 'tunnel');
    expect(dark.filter((t) => t.state === 'hit').length).toBe(dark.length);
    expect(game.steadiness).toBeGreaterThan(70);
  });

  it('says when you slowed down', () => {
    const l = level('night');
    const { game } = ride(l, drifting(l, 0.95));
    expect(game.tunnels.at(-1)!.result).toBe('late');
    expect(habitOf(game)).toBe('dragsInTunnels');
  });

  it('says when you stopped, and forgives the first ring outside', () => {
    const l = level('hills');
    const { game } = ride(l, (b, _i, spb) => (b >= 16 && b <= 20 ? null : b * spb));
    expect(game.tunnels[0]!.result).toBe('lost');
    expect(game.won).toBe(true);
    expect(game.stars).toBeGreaterThanOrEqual(2);
  });

  it('announces tunnels, mist and new note lengths', () => {
    const types = (id: string) => ride(level(id), (b, _i, spb) => b * spb).events.map((e) => e.type);
    expect(types('hills').filter((t) => t === 'tunnelIn')).toHaveLength(3);
    expect(types('hills').filter((t) => t === 'tunnelOut')).toHaveLength(3);
    expect(types('mist').filter((t) => t === 'mistIn')).toHaveLength(2);
    expect(types('harbour').filter((t) => t === 'sign')).toHaveLength(4);
  });
});

describe('moving the train', () => {
  it('is on the beat between the stations, never jumps and never rolls back', () => {
    for (const l of TRAIN_LEVELS) {
      const len = stretches(l).at(-1)!.to;
      const lead = countIn(l);
      expect(trackPosition(0, len, lead)).toBe(0);
      expect(trackPosition(7, len, lead)).toBe(7);
      let last = trackPosition(-20, len, lead);
      for (let b = -20; b < len + 10; b += 0.05) {
        const p = trackPosition(b, len, lead);
        expect(p - last).toBeGreaterThanOrEqual(0);
        expect(p - last).toBeLessThan(0.06);
        last = p;
      }
      expect(last).toBe(len + 2);
    }
  });
});

describe('best rides', () => {
  it('keep the better of each', () => {
    const r = withBestRide(withBestRide({}, 'meadow', 2, 90), 'meadow', 3, 86);
    expect(r).toEqual({ meadow: { stars: 3, steady: 90 } });
    expect(isTrainRecords(r)).toBe(true);
    expect(isTrainRecords({ meadow: { stars: 1 } })).toBe(false);
    expect(isTrainRecords([])).toBe(false);
  });
});
