import { describe, expect, it } from 'vitest';
import {
  CrowdFollower,
  STUDIO_ROOM,
  VENUES,
  applausePlan,
  clapPlan,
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

describe('acoustics', () => {
  it('every place has a sensible room sound', () => {
    for (const a of [STUDIO_ROOM, ...VENUES.map((v) => v.acoustics)]) {
      expect(a.tail).toBeGreaterThan(0.2);
      expect(a.tail).toBeLessThanOrEqual(6);
      expect(a.wet).toBeGreaterThanOrEqual(0);
      expect(a.wet).toBeLessThanOrEqual(0.6);
      expect(a.predelay).toBeGreaterThanOrEqual(0);
      expect(a.predelay).toBeLessThan(0.2);
      expect(a.plate).toBeGreaterThan(0);
      expect(a.plate).toBeLessThanOrEqual(1);
    }
  });

  it('a stadium echoes more than a pub, and outdoors hardly at all', () => {
    const a = (id: Parameters<typeof getVenue>[0]) => getVenue(id).acoustics;
    expect(a('stadium').tail).toBeGreaterThan(a('pub').tail);
    expect(a('stadium').predelay).toBeGreaterThan(a('pub').predelay);
    expect(a('beach').wet).toBeLessThan(a('restaurant').wet);
    expect(a('campfire').wet).toBeLessThan(a('pub').wet);
  });
});

describe('CrowdFollower', () => {
  const beats = (
    f: CrowdFollower,
    bars: number,
    opts: { energy?: number; chorus?: boolean; style?: string; from?: number; fillBar?: number },
  ) => {
    const out: { bar: number; beat: number; clap?: number; cheer?: boolean }[] = [];
    const from = opts.from ?? 0;
    for (let bar = from; bar < from + bars; bar++)
      for (let beat = 0; beat < 4; beat++) {
        const a = f.beat({
          bar,
          beat,
          energy: opts.energy ?? 1,
          chorus: opts.chorus ?? false,
          fill: bar === opts.fillBar,
          style: opts.style ?? 'pop',
          time: (bar * 4 + beat) * 0.5,
        });
        out.push({ bar, beat, ...a });
      }
    return out;
  };

  it('claps on 2 and 4 when the band goes big, a few people first', () => {
    const f = new CrowdFollower(getVenue('pub'));
    const claps = beats(f, 4, { energy: 2 }).filter((b) => b.clap);
    expect(claps.every((b) => b.beat === 1 || b.beat === 3)).toBe(true);
    expect(claps.length).toBe(8);
    expect(claps[0]!.clap).toBeCloseTo(0.2);
    expect(claps[claps.length - 1]!.clap).toBe(1);
  });

  it('joins in the chorus, and fades out when the music calms down', () => {
    const f = new CrowdFollower(getVenue('stadium'));
    expect(beats(f, 2, { energy: 1 }).some((b) => b.clap)).toBe(false);
    expect(beats(f, 4, { energy: 1, chorus: true, from: 2 }).filter((b) => b.clap).length).toBe(8);
    const after = beats(f, 2, { energy: 1, from: 6 }).filter((b) => b.clap);
    expect(after.length).toBe(2);
    expect(after[0]!.clap!).toBeLessThan(1);
  });

  it('stays quiet for quiet playing, ballads, and places where nobody claps along', () => {
    expect(beats(new CrowdFollower(getVenue('pub')), 4, { energy: 0, chorus: true }).some((b) => b.clap)).toBe(false);
    expect(beats(new CrowdFollower(getVenue('pub')), 4, { energy: 2, style: 'ballad' }).some((b) => b.clap)).toBe(
      false,
    );
    expect(beats(new CrowdFollower(getVenue('restaurant')), 4, { energy: 2 }).some((b) => b.clap)).toBe(false);
    expect(beats(new CrowdFollower(getVenue('beach')), 4, { energy: 2 }).some((b) => b.clap)).toBe(false);
  });

  it('cheers on the beat after a fill, but not too often', () => {
    const f = new CrowdFollower(getVenue('pub'));
    const first = beats(f, 9, { fillBar: 7 }).filter((b) => b.cheer);
    expect(first.map((b) => [b.bar, b.beat])).toEqual([[8, 0]]);
    // The next fill comes 8 bars (16 seconds here) later: cheer again. One straight after a big cheer: no.
    expect(beats(f, 8, { fillBar: 15, from: 9 }).filter((b) => b.cheer).length).toBe(1);
    f.cheered(24 * 2);
    expect(beats(f, 8, { fillBar: 23, from: 17 }).filter((b) => b.cheer).length).toBe(0);
  });

  it('no fill cheers where nobody joins in', () => {
    expect(beats(new CrowdFollower(getVenue('restaurant')), 9, { fillBar: 7 }).some((b) => b.cheer)).toBe(false);
    expect(reaction(getVenue('restaurant'), 'fill')).toBeNull();
    expect(reaction(getVenue('stadium'), 'fill')?.whoops).toBeGreaterThan(0);
  });
});

describe('clapPlan', () => {
  it('everyone claps within a few hundredths of a second of the beat', () => {
    const random = seeded(3);
    for (const people of [5, 40]) {
      const plan = clapPlan(random, people);
      expect(plan.length).toBe(people);
      for (const t of plan) {
        expect(t).toBeGreaterThanOrEqual(0);
        expect(t).toBeLessThanOrEqual(0.08);
      }
    }
  });
});
