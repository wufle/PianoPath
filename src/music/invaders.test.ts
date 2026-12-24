import { describe, expect, it } from 'vitest';
import {
  ICE_TIME,
  INVADER_LEVELS,
  InvaderGame,
  JAM_TIME,
  MAX_MULTIPLIER,
  PERFECT_BONUS,
  SHIELDS,
  STREAK_STEP,
  WAVE_BREAK,
  invaderName,
  isEndless,
  isInvaderRecords,
  marchGap,
  multiplierFor,
  singLoudness,
  staffFor,
  starsFor,
  whereOnStaff,
  withBest,
  type Invader,
  type InvaderEvent,
  type InvaderLevel,
} from './invaders';
import { pitchClass } from './notes';

const level = (over: Partial<InvaderLevel> = {}): InvaderLevel => ({ ...INVADER_LEVELS[1]!, ...over });

/** Run the game in small steps until `until` says stop (or ten minutes pass). */
function run(game: InvaderGame, until: (events: InvaderEvent[]) => boolean, dt = 0.05): InvaderEvent[] {
  const all: InvaderEvent[] = [];
  for (let t = 0; t < 600; t += dt) {
    const ev = game.update(dt);
    all.push(...ev);
    if (until(ev) || game.over) break;
  }
  return all;
}

/** A player who reads every note right the moment it arrives. */
function perfect(game: InvaderGame, stop: (events: InvaderEvent[]) => boolean = () => false): InvaderEvent[] {
  return run(game, (ev) => {
    for (const e of ev) {
      const targets = e.type === 'spawn' ? [e.invader] : e.type === 'boss' ? e.tune : [];
      for (const t of targets) game.press(t.midi);
    }
    return stop(ev);
  });
}

const wait = (game: InvaderGame, s: number) => {
  for (let t = 0; t < s; t += 0.05) game.update(0.05);
};

describe('Note Invaders levels', () => {
  it('have unique ids, notes that fit the keyboard, and a staff for every note', () => {
    const ids = new Set(INVADER_LEVELS.map((l) => l.id));
    expect(ids.size).toBe(INVADER_LEVELS.length);
    for (const l of INVADER_LEVELS) {
      expect(l.notes.length).toBeGreaterThan(1);
      for (const m of l.notes) {
        expect(m).toBeGreaterThanOrEqual(l.keys.low);
        expect(m).toBeLessThanOrEqual(l.keys.high);
      }
    }
  });

  it('has one endless level, last', () => {
    expect(INVADER_LEVELS.filter(isEndless)).toHaveLength(1);
    expect(isEndless(INVADER_LEVELS.at(-1)!)).toBe(true);
  });

  it('puts middle C and up on the top staff of a grand staff', () => {
    expect(staffFor('grand', 60)).toBe('treble');
    expect(staffFor('grand', 59)).toBe('bass');
    expect(staffFor('bass', 64)).toBe('bass');
  });
});

describe('invaderName', () => {
  it('writes white keys, sharps and flats', () => {
    expect(invaderName(60, false)).toBe('C');
    expect(invaderName(66, false)).toBe('F♯');
    expect(invaderName(70, true)).toBe('B♭');
    expect(invaderName(61, true)).toBe('D♭');
  });
});

describe('InvaderGame', () => {
  it('lands invaders nobody zaps, and ends when the shields are gone', () => {
    const game = new InvaderGame(level(), 7);
    const events = run(game, () => false);
    expect(events.filter((e) => e.type === 'land')).toHaveLength(SHIELDS);
    expect(game.over).toBe(true);
    expect(game.won).toBe(false);
    expect(game.stars).toBe(0);
    expect(game.topMixups()[0]!.played).toBeNull();
  });

  it('zaps the closest invader with that letter, in any octave', () => {
    const game = new InvaderGame(level({ notes: [60, 62], gap: 1 }), 3);
    run(game, () => game.invaders.filter((i) => i.state === 'marching').length === 2);
    const [first, second] = game.invaders;
    expect(first!.x).toBeLessThan(second!.x);
    const ev = game.press(first!.midi + 12);
    expect(ev?.type).toBe('hit');
    expect(first!.state).toBe('zapped');
    expect(second!.state).toBe('marching');
  });

  it('a wrong key breaks the streak, shows the closest name and remembers the mix-up', () => {
    const game = new InvaderGame(level({ notes: [60, 62] }), 1);
    run(game, (ev) => ev.some((e) => e.type === 'spawn'));
    const want = game.invaders[0]!;
    const ev = game.press(65); // F: never in this level
    expect(ev?.type).toBe('wrong');
    expect(game.combo).toBe(0);
    expect(game.strikes).toBe(1);
    if (ev?.type === 'wrong') expect(ev.hint!.hintUntil).toBeGreaterThan(game.time);
    expect(game.topMixups()[0]).toEqual({ want: invaderName(want.midi, false), played: 'F', times: 1 });
  });

  it('three wrong keys break a shield, and the cannon jams after each', () => {
    const game = new InvaderGame(level({ notes: [60, 64], cross: 60 }), 1);
    run(game, (ev) => ev.some((e) => e.type === 'spawn'));
    expect(game.press(62)).toMatchObject({ type: 'wrong', strikes: 1, shieldLost: false });
    expect(game.press(60)).toEqual({ type: 'jammed' });
    expect(game.wrong).toBe(1);
    wait(game, JAM_TIME + 0.05);
    expect(game.press(62)).toMatchObject({ strikes: 2, shieldLost: false });
    wait(game, JAM_TIME + 0.05);
    expect(game.press(62)).toMatchObject({ strikes: 0, shieldLost: true });
    expect(game.shields).toBe(SHIELDS - 1);
  });

  it('ignores keys when nothing is on screen', () => {
    const game = new InvaderGame(level(), 1);
    expect(game.press(60)).toBeNull();
    expect(game.wrong).toBe(0);
  });

  it('plays every wave and its formation, with a breather between, and wins with three stars', () => {
    const game = new InvaderGame(level(), 42);
    const events = perfect(game);
    expect(game.won).toBe(true);
    expect(events.filter((e) => e.type === 'wave').map((e) => e.type === 'wave' && e.wave)).toEqual([2, 3]);
    const formations = events.filter((e) => e.type === 'boss').map((e) => (e.type === 'boss' ? e.tune.length : 0));
    expect(formations).toEqual([2, 2, 3]);
    expect(game.hits).toBe(game.total);
    expect(game.bestCombo).toBe(game.total);
    expect(game.stars).toBe(3);
    const bonus = events.filter((e) => e.type === 'cleared').map((e) => e.type === 'cleared' && e.bonus);
    expect(bonus).toEqual([PERFECT_BONUS, PERFECT_BONUS * 2, PERFECT_BONUS * 3]);
  });

  it('sends nothing during the breather', () => {
    const game = new InvaderGame(level(), 5);
    perfect(game, (ev) => ev.some((e) => e.type === 'wave'));
    expect(game.resting).toBe(true);
    const start = game.time;
    const during = run(game, () => !game.resting);
    expect(during.some((e) => e.type === 'spawn' || e.type === 'march')).toBe(false);
    expect(game.time - start).toBeGreaterThan(WAVE_BREAK - 0.2);
  });

  it('gets faster each wave', () => {
    const game = new InvaderGame(level(), 2);
    const start = game.speed;
    perfect(game, (ev) => ev.some((e) => e.type === 'wave' && e.wave === 3));
    expect(game.speed).toBeGreaterThan(start * 1.25);
  });

  it('formation notes must be played in order, and only the front one sings', () => {
    const game = new InvaderGame(level({ notes: [60, 62, 64, 65, 67], count: 2, waves: 1, boss: 3, cross: 20 }), 8);
    let tune: Invader[] = [];
    run(game, (ev) => {
      for (const e of ev) {
        if (e.type === 'spawn') game.press(e.invader.midi);
        if (e.type === 'boss') tune = e.tune;
      }
      return tune.length > 0;
    });
    expect(tune).toHaveLength(3);
    const marches = run(game, (ev) => ev.some((e) => e.type === 'march' && e.singer)).filter((e) => e.type === 'march');
    expect(marches.every((e) => e.type === 'march' && (e.singer === null || e.singer === tune[0]))).toBe(true);
    if (pitchClass(tune[1]!.midi) !== pitchClass(tune[0]!.midi)) {
      expect(game.press(tune[1]!.midi)?.type).toBe('wrong');
      wait(game, JAM_TIME + 0.1);
    }
    for (const n of tune) expect(game.press(n.midi)?.type).toBe('hit');
    game.update(0.05);
    expect(game.won).toBe(true);
  });

  it('never sends the same note three times running', () => {
    const game = new InvaderGame(level({ notes: [60, 62], count: 40, waves: 1, gap: 0.3, cross: 30 }), 9);
    const notes: number[] = [];
    run(game, (ev) => {
      for (const e of ev) if (e.type === 'spawn') notes.push(e.invader.midi), game.press(e.invader.midi);
      return false;
    });
    expect(notes).toHaveLength(40);
    for (let i = 2; i < notes.length; i++) expect(notes[i] === notes[i - 1] && notes[i] === notes[i - 2]).toBe(false);
  });

  it('writes some black keys as flats in the sharps and flats level', () => {
    const sharps = INVADER_LEVELS.find((l) => l.id === 'sharps')!;
    const game = new InvaderGame({ ...sharps, count: 60, waves: 1, gap: 0.2, cross: 60 }, 5);
    const black: boolean[] = [];
    run(game, (ev) => {
      for (const e of ev) {
        if (e.type !== 'spawn') continue;
        if ([1, 3, 6, 8, 10].includes(pitchClass(e.invader.midi))) black.push(e.invader.flat);
        game.press(e.invader.midi);
      }
      return false;
    });
    expect(black.some((f) => f)).toBe(true);
    expect(black.some((f) => !f)).toBe(true);
  });
});

describe('the march', () => {
  it('speeds up as the front invader gets closer, and the singer gets louder', () => {
    expect(marchGap(0, 1)).toBeLessThan(marchGap(1, 1));
    expect(marchGap(1, 4)).toBeLessThan(marchGap(1, 1));
    expect(singLoudness(1)).toBeCloseTo(0.25);
    expect(singLoudness(0)).toBeCloseTo(1);
    const game = new InvaderGame(level({ notes: [60, 62], count: 1, waves: 1, cross: 10 }), 3);
    const marches = run(game, () => false).filter((e) => e.type === 'march');
    expect(marches.length).toBeGreaterThan(8);
    const louds = marches.map((e) => (e.type === 'march' ? e.loudness : 0));
    expect(louds.at(-1)!).toBeGreaterThan(louds[0]!);
    expect(marches.map((e) => (e.type === 'march' ? e.beat : -1)).slice(0, 5)).toEqual([0, 1, 2, 3, 0]);
  });
});

describe('streaks and specials', () => {
  it('the multiplier goes up every few zaps in a row, to a top', () => {
    expect(multiplierFor(0)).toBe(1);
    expect(multiplierFor(STREAK_STEP - 1)).toBe(1);
    expect(multiplierFor(STREAK_STEP)).toBe(2);
    expect(multiplierFor(100)).toBe(MAX_MULTIPLIER);
    const game = new InvaderGame(level({ count: 12, waves: 1, boss: 2 }), 11);
    const ups: number[] = [];
    run(game, (ev) => {
      for (const e of ev) {
        if (e.type !== 'spawn') continue;
        const hit = game.press(e.invader.midi);
        if (hit?.type === 'hit' && hit.levelUp) ups.push(hit.combo);
      }
      return false;
    });
    expect(ups).toEqual([STREAK_STEP, STREAK_STEP * 2]);
  });

  it('gold is worth triple, repair gives a shield back, ice slows everything', () => {
    const game = new InvaderGame(level({ notes: [60, 62, 64], cross: 60 }), 4);
    const next = () => {
      run(game, (ev) => ev.some((e) => e.type === 'spawn'));
      return game.invaders.find((i) => i.state === 'marching')!;
    };
    const gold = next();
    gold.kind = 'gold';
    gold.x = 0.001;
    expect(game.press(gold.midi)).toMatchObject({ type: 'hit', points: 300 });

    game.shields = 1;
    const fix = next();
    fix.kind = 'repair';
    game.press(fix.midi);
    expect(game.shields).toBe(2);

    const ice = next();
    const fast = game.speed;
    ice.kind = 'ice';
    game.press(ice.midi);
    expect(game.speed).toBeLessThan(fast * 0.5);
    wait(game, ICE_TIME + 0.1);
    expect(game.iced).toBe(false);
  });

  it('sends specials now and then, but no repair while every shield is up, and no ice in wave 1', () => {
    const game = new InvaderGame(level({ count: 200, waves: 1, gap: 0.2, cross: 40 }), 13);
    const kinds: string[] = [];
    run(game, (ev) => {
      for (const e of ev) if (e.type === 'spawn') kinds.push(e.invader.kind), game.press(e.invader.midi);
      return false;
    });
    expect(kinds.filter((k) => k === 'gold').length).toBeGreaterThan(5);
    expect(kinds.includes('repair')).toBe(false);
    expect(kinds.includes('ice')).toBe(false);
  });
});

describe('endless', () => {
  it('keeps sending waves with longer formations, and stars come from waves cleared', () => {
    const endless = INVADER_LEVELS.find(isEndless)!;
    const game = new InvaderGame({ ...endless, count: 2 }, 6);
    expect(game.total).toBe(Infinity);
    perfect(game, () => game.cleared >= 6);
    expect(game.over).toBe(false);
    expect(game.bossLength).toBeGreaterThan(endless.boss);
    expect(game.stars).toBe(2);
  });
});

describe('spacing', () => {
  it('keeps invaders apart on a narrow screen', () => {
    const game = new InvaderGame(level({ count: 30, waves: 1, gap: 0.2 }), 4);
    game.minSpacing = 0.3;
    run(game, () => {
      const xs = game.invaders
        .filter((i) => i.state === 'marching' && !i.boss)
        .map((i) => i.x)
        .sort();
      for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(0.3 - 1e-9);
      return false;
    });
  });
});

describe('stars and records', () => {
  it('gives stars for shields kept and good aim', () => {
    expect(starsFor(false, 0, 1)).toBe(0);
    expect(starsFor(true, 0, 0.9)).toBe(3);
    expect(starsFor(true, 0, 0.7)).toBe(2);
    expect(starsFor(true, 1, 0.9)).toBe(2);
    expect(starsFor(true, 2, 1)).toBe(1);
  });

  it('keeps the best stars, score and waves, and still reads old records', () => {
    let r = withBest({}, 'cde', 2, 900);
    r = withBest(r, 'cde', 3, 500);
    expect(r.cde).toEqual({ stars: 3, score: 900 });
    r = withBest(r, 'endless', 1, 4000, 4);
    r = withBest(r, 'endless', 0, 3000, 2);
    expect(r.endless).toEqual({ stars: 1, score: 4000, waves: 4 });
    expect(isInvaderRecords(r)).toBe(true);
    expect(isInvaderRecords({ cde: { stars: 2, score: 10 } })).toBe(true);
    expect(isInvaderRecords({ cde: { stars: '3' } })).toBe(false);
    expect(isInvaderRecords([])).toBe(false);
  });

  it('says where a note sits on the staff', () => {
    const level = (id: string) => INVADER_LEVELS.find((l) => l.id === id)!;
    expect(whereOnStaff(level('cde'), 'C')).toBe('C sits on a little line below the staff.');
    expect(whereOnStaff(level('cde'), 'D')).toBe('D sits just under the staff.');
    expect(whereOnStaff(level('cde'), 'E')).toBe('E sits on the bottom line.');
    expect(whereOnStaff(level('treble'), 'B')).toBe('B sits on the middle line.');
    expect(whereOnStaff(level('treble'), 'A')).toBe('A sits in the second space.');
    expect(whereOnStaff(level('bass'), 'A')).toBe('A sits on the top line.');
    expect(whereOnStaff(level('sharps'), 'F♯')).toBe('F♯ sits in the bottom space, with a sharp in front.');
    expect(whereOnStaff(level('sharps'), 'B♭')).toBe('B♭ sits on the middle line, with a flat in front.');
    expect(whereOnStaff(level('endless'), 'D')).toBe('D sits on the middle line of the bass staff.');
    expect(whereOnStaff(level('cde'), 'G')).toBeNull();
  });
});
