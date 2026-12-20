import { describe, expect, it } from 'vitest';
import {
  INVADER_LEVELS,
  InvaderGame,
  SHIELDS,
  invaderName,
  isInvaderRecords,
  staffFor,
  starsFor,
  withBest,
  type InvaderEvent,
  type InvaderLevel,
} from './invaders';
import { pitchClass } from './notes';

const level = (over: Partial<InvaderLevel> = {}): InvaderLevel => ({ ...INVADER_LEVELS[1]!, ...over });

/** Run the game in small steps until `until` says stop (or a minute passes). */
function run(game: InvaderGame, until: (events: InvaderEvent[]) => boolean, dt = 0.05): InvaderEvent[] {
  const all: InvaderEvent[] = [];
  for (let t = 0; t < 600; t += dt) {
    const ev = game.update(dt);
    all.push(...ev);
    if (until(ev) || game.over) break;
  }
  return all;
}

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
  it('sends the whole wave, then lands invaders nobody zaps', () => {
    const game = new InvaderGame(level({ count: 4 }), 7);
    const events = run(game, () => false);
    expect(events.filter((e) => e.type === 'spawn').length).toBeGreaterThanOrEqual(SHIELDS);
    expect(events.filter((e) => e.type === 'land')).toHaveLength(SHIELDS);
    expect(game.landed).toBe(SHIELDS);
    expect(game.over).toBe(true);
    expect(game.won).toBe(false);
    expect(game.stars).toBe(0);
  });

  it('zaps the closest invader with that letter, in any octave', () => {
    const game = new InvaderGame(level({ notes: [60, 62], count: 2, gap: 1 }), 3);
    run(game, () => game.invaders.filter((i) => i.state === 'marching').length === 2);
    const [first, second] = game.invaders;
    expect(first!.x).toBeLessThan(second!.x);
    const ev = game.press(first!.midi + 12);
    expect(ev?.type).toBe('hit');
    expect(first!.state).toBe('zapped');
    expect(second!.state).toBe('marching');
  });

  it('a wrong key breaks the combo and shows the closest invader’s name', () => {
    const game = new InvaderGame(level({ notes: [60], count: 3 }), 1);
    run(game, (ev) => ev.some((e) => e.type === 'spawn'));
    expect(game.press(60)?.type).toBe('hit');
    run(game, (ev) => ev.some((e) => e.type === 'spawn'));
    const ev = game.press(65);
    expect(ev?.type).toBe('wrong');
    expect(game.combo).toBe(0);
    if (ev?.type === 'wrong') expect(ev.hint!.hintUntil).toBeGreaterThan(game.time);
  });

  it('ignores keys when nothing is on screen', () => {
    const game = new InvaderGame(level(), 1);
    expect(game.press(60)).toBeNull();
    expect(game.wrong).toBe(0);
  });

  it('wins with three stars when every invader is zapped first time', () => {
    const game = new InvaderGame(level(), 42);
    let combo = 0;
    run(game, (ev) => {
      for (const e of ev) {
        if (e.type !== 'spawn') continue;
        const hit = game.press(e.invader.midi);
        if (hit?.type === 'hit') combo = hit.combo;
      }
      return false;
    });
    expect(game.won).toBe(true);
    expect(game.hits).toBe(level().count);
    expect(combo).toBe(level().count);
    expect(game.stars).toBe(3);
  });

  it('never sends the same note three times running', () => {
    const game = new InvaderGame(level({ notes: [60, 62], count: 40, gap: 0.3, cross: 30 }), 9);
    const notes: number[] = [];
    run(game, (ev) => {
      for (const e of ev) if (e.type === 'spawn') (notes.push(e.invader.midi), game.press(e.invader.midi));
      return false;
    });
    expect(notes).toHaveLength(40);
    for (let i = 2; i < notes.length; i++) {
      expect(notes[i] === notes[i - 1] && notes[i] === notes[i - 2]).toBe(false);
    }
  });

  it('writes some black keys as flats in the sharps and flats level', () => {
    const sharps = INVADER_LEVELS.find((l) => l.id === 'sharps')!;
    const game = new InvaderGame({ ...sharps, count: 60, gap: 0.2, cross: 60 }, 5);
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

  it('gets faster through the wave', () => {
    const game = new InvaderGame(level({ count: 10 }), 2);
    const start = game.speed;
    run(game, (ev) => {
      for (const e of ev) if (e.type === 'spawn') game.press(e.invader.midi);
      return false;
    });
    expect(game.speed).toBeGreaterThan(start * 1.3);
  });
});

describe('spacing', () => {
  it('keeps invaders apart on a narrow screen', () => {
    const game = new InvaderGame(level({ count: 30, gap: 0.2 }), 4);
    game.minSpacing = 0.3;
    run(game, () => {
      const xs = game.invaders
        .filter((i) => i.state === 'marching')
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

  it('keeps the best stars and best score', () => {
    let r = withBest({}, 'cde', 2, 900);
    r = withBest(r, 'cde', 3, 500);
    expect(r.cde).toEqual({ stars: 3, score: 900 });
    expect(isInvaderRecords(r)).toBe(true);
    expect(isInvaderRecords({ cde: { stars: '3' } })).toBe(false);
    expect(isInvaderRecords([])).toBe(false);
  });
});
