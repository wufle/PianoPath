import { describe, expect, it } from 'vitest';
import {
  VENUES,
  applausePlan,
  getVenue,
  isVenueId,
  laughPlan,
  poissonTimes,
  reaction,
  talkerPlan,
  wavePlan,
  whoopPlan,
} from './ambience';
import { seeded } from './band/arranger';

describe('venues', () => {
  it('have unique ids and can be looked up', () => {
    const ids = VENUES.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(getVenue(id).id).toBe(id);
    expect(isVenueId('pub')).toBe(true);
    expect(isVenueId('moon')).toBe(false);
    expect(isVenueId(null)).toBe(false);
  });

  it('each has something to hear', () => {
    for (const v of VENUES) expect(!!v.crowd || v.roar || v.waves || v.fire).toBe(true);
  });
});

describe('talking', () => {
  it('fills the time with phrases and pauses, in order and without overlaps', () => {
    const plan = talkerPlan(seeded(3), 20);
    expect(plan.length).toBeGreaterThan(20);
    let last = -1;
    let talking = 0;
    for (const s of plan) {
      expect(s.t).toBeGreaterThanOrEqual(last);
      expect(s.t + s.dur).toBeLessThanOrEqual(20 + 1e-9);
      expect(s.level).toBeGreaterThan(0);
      expect(s.level).toBeLessThanOrEqual(1);
      last = s.t + s.dur;
      talking += s.dur;
    }
    // People listen as well as talk.
    expect(talking / 20).toBeGreaterThan(0.2);
    expect(talking / 20).toBeLessThan(0.85);
  });

  it('has low and high voices', () => {
    const low = talkerPlan(seeded(1), 10, true);
    const high = talkerPlan(seeded(1), 10, false);
    expect(Math.max(...low.map((s) => s.pitch))).toBeLessThan(Math.min(...high.map((s) => s.pitch)) * 1.3);
    expect(low[0]!.pitch).toBeLessThan(high[0]!.pitch);
  });

  it('is the same every time for the same seed', () => {
    expect(talkerPlan(seeded(9), 8)).toEqual(talkerPlan(seeded(9), 8));
  });

  it('laughs get lower and quieter; whoops slide up', () => {
    const laugh = laughPlan(seeded(4));
    expect(laugh.length).toBeGreaterThanOrEqual(3);
    expect(laugh.at(-1)!.pitch).toBeLessThan(laugh[0]!.pitch);
    expect(laugh.at(-1)!.level).toBeLessThan(laugh[0]!.level);
    const woo = whoopPlan(seeded(4));
    expect(woo[0]!.pitchEnd).toBeGreaterThan(woo[0]!.pitch);
  });
});

describe('timing', () => {
  it('spreads random events at about the asked rate', () => {
    const times = poissonTimes(seeded(5), 2, 200);
    expect(times.length).toBeGreaterThan(340);
    expect(times.length).toBeLessThan(460);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(times.every((t) => t >= 0 && t < 200)).toBe(true);
    expect(poissonTimes(seeded(5), 0, 10)).toEqual([]);
  });

  it('applause starts together and thins out at the end', () => {
    const people = applausePlan(seeded(6), 30, 5);
    expect(people).toHaveLength(30);
    const all = people.flat();
    expect(all.every((t) => t >= 0 && t < 5)).toBe(true);
    const count = (a: number, b: number) => all.filter((t) => t >= a && t < b).length;
    expect(count(1, 2)).toBeGreaterThan(count(4, 5) * 1.5);
    // Everyone is clapping within the first second.
    expect(people.every((c) => c[0]! < 1)).toBe(true);
  });

  it('waves come every few seconds', () => {
    const waves = wavePlan(seeded(7), 60);
    expect(waves.length).toBeGreaterThan(5);
    expect(waves.length).toBeLessThan(14);
    for (let i = 1; i < waves.length; i++) expect(waves[i]!.t - waves[i - 1]!.t).toBeGreaterThan(4);
  });
});

describe('reacting to the band', () => {
  it('everyone with an audience claps at the end, the stadium loudest', () => {
    for (const v of VENUES) expect(reaction(v, 'end')?.clappers).toBe(v.audience);
    expect(reaction(getVenue('stadium'), 'end')!.roar).toBe(1);
    expect(reaction(getVenue('restaurant'), 'end')!.whoops).toBe(0);
  });

  it('only lively places cheer when the band starts or goes big', () => {
    expect(reaction(getVenue('restaurant'), 'start')).toBeNull();
    expect(reaction(getVenue('beach'), 'big')).toBeNull();
    expect(reaction(getVenue('pub'), 'big')!.whoops).toBeGreaterThan(0);
    expect(reaction(getVenue('stadium'), 'start')!.roar).toBeGreaterThan(0);
  });
});
