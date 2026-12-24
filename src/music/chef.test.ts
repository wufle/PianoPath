import { describe, expect, it } from 'vitest';
import {
  CHEF_LEVELS,
  ChefGame,
  HEARTS,
  accepted,
  chefChord,
  chefStars,
  clash,
  cooks,
  isChefRecords,
  named,
  orderOf,
  recipeKeys,
  withChefBest,
  type ChefEvent,
  type ChefLevel,
  type Order,
} from './chef';
import { pitchClass } from './notes';

const BASE: ChefLevel = { ...CHEF_LEVELS[0]!, showNew: false, showNotes: false };
const spelled = (root: string, q?: Parameters<typeof chefChord>[1]) => chefChord(root, q).notes.map((n) => n.name);

/** Run the clock until something is waiting (or for `seconds`). */
function run(game: ChefGame, seconds: number, stop?: () => boolean): ChefEvent[] {
  const events: ChefEvent[] = [];
  for (let t = 0; t < seconds && !stop?.(); t += 0.05) events.push(...game.update(0.05));
  return events;
}

/** A game with exactly these orders waiting. */
function kitchen(orders: Order[], level: Partial<ChefLevel> = {}): ChefGame {
  const game = new ChefGame({ ...BASE, orders, seats: orders.length, customers: 50, gap: 0.1, ...level }, 1);
  run(game, 20, () => game.waiting.length === orders.length);
  expect(game.waiting).toHaveLength(orders.length);
  run(game, 0.6);
  return game;
}

const play = (game: ChefGame, keys: number[], opts = {}) => keys.flatMap((k) => game.press(k, opts));
const lift = (game: ChefGame, keys: number[]) => keys.flatMap((k) => game.release(k));
const types = (events: ChefEvent[]) => events.map((e) => e.type);

const byName = (kind: Order['kind'], root: string, q: 'major' | 'minor' = 'major'): Order => ({
  kind,
  chord: chefChord(root, q),
});
const cOverE: Order = { ...byName('bottom', 'C'), bass: chefChord('C').notes[1]! };

describe('chords', () => {
  it('spells every note a skip apart', () => {
    expect(spelled('C')).toEqual(['C', 'E', 'G']);
    expect(spelled('C', 'minor')).toEqual(['C', 'E♭', 'G']);
    expect(spelled('B♭')).toEqual(['B♭', 'D', 'F']);
    expect(spelled('A♭')).toEqual(['A♭', 'C', 'E♭']);
    expect(spelled('E')).toEqual(['E', 'G♯', 'B']);
    expect(spelled('F', 'dom7')).toEqual(['F', 'A', 'C', 'E♭']);
    expect(spelled('A', 'min7')).toEqual(['A', 'C', 'E', 'G']);
  });

  it('never needs a double sharp or flat, whatever a customer accepts', () => {
    for (const level of CHEF_LEVELS)
      for (const o of [...level.orders, ...level.menu])
        for (const c of accepted(o)) for (const n of c.notes) expect(n.name).toMatch(/^[A-G][♯♭]?$/);
  });
});

describe('levels', () => {
  it.each(CHEF_LEVELS.map((l) => [l.id, l] as const))('%s: every recipe fits on its keys', (_, level) => {
    for (const o of [...level.orders, ...level.menu, level.example]) {
      const keys = recipeKeys(o, level.keys.low);
      expect(Math.max(...keys)).toBeLessThanOrEqual(level.keys.high);
      expect([...keys].sort((a, b) => a - b)).toEqual(keys);
      expect(pitchClass(keys[0]!)).toBe(o.bass?.pc ?? o.chord.notes[0]!.pc);
      expect(new Set(keys.map(pitchClass))).toEqual(new Set(o.chord.notes.map((n) => n.pc)));
    }
  });

  it.each(CHEF_LEVELS.map((l) => [l.id, l] as const))(
    '%s: someone who plays the recipes gets three stars',
    (_, level) => {
      for (let seed = 1; seed <= 5; seed++) {
        const game = new ChefGame(level, seed);
        let most = 0;
        for (let t = 0; t < 600 && !game.over; t += 0.1) {
          game.update(0.1);
          most = Math.max(most, game.waiting.length);
          // Nothing hides inside anything else on the counter.
          const w = game.waiting.map(orderOf);
          w.forEach((a, i) => w.slice(i + 1).forEach((b) => expect(clash(a, b)).toBe(false)));
          // Takes about three seconds a dish.
          if (game.focus && Math.round(t * 10) % 30 === 0) {
            const keys = recipeKeys(orderOf(game.focus), level.keys.low);
            const events = play(game, keys, { clock: t });
            expect(types(events)).toContain('serve');
            lift(game, keys);
          }
        }
        expect(game.won).toBe(true);
        expect(game.stars).toBe(3);
        expect(game.served).toBe(game.total);
        expect(game.progress).toBe(1);
        expect(most).toBeLessThanOrEqual(level.seats);
      }
    },
  );
});

describe('cooking', () => {
  it('serves a chord held together, in any octave, in any order, with doubled notes', () => {
    const game = kitchen([named('C')]);
    expect(types(play(game, [67, 36]))).toEqual(['add', 'add']);
    expect(types(play(game, [48]))).toEqual(['add']);
    const [, serve] = play(game, [76]);
    expect(serve).toMatchObject({ type: 'serve', together: true, finished: true });
    expect(game.served).toBe(1);
  });

  it('needs the notes at the same time: a note let go leaves the pan', () => {
    const game = kitchen([named('C')]);
    play(game, [60, 64]);
    expect(types(lift(game, [60]))).toEqual(['takeout']);
    expect(types(play(game, [67]))).toEqual(['add']);
    expect(game.served).toBe(0);
    expect(types(play(game, [60]))).toEqual(['add', 'serve']);
  });

  it('cooks one note at a time with the microphone or a mouse', () => {
    const game = kitchen([named('C')]);
    for (const k of [60, 64]) {
      game.press(k, { sticky: true });
      game.release(k);
    }
    const events = game.press(67, { sticky: true });
    expect(events[1]).toMatchObject({ type: 'serve', together: false });
    expect(game.pan).toEqual([]);
  });

  it('lets a mouse take a note out again, and start a different dish', () => {
    const game = kitchen([named('C'), named('F')]);
    game.press(60, { sticky: true, toggle: true });
    expect(types(game.press(60, { sticky: true, toggle: true }))).toEqual(['takeout']);
    play(game, [60, 64], { sticky: true });
    // F is not in C major but the other customer wants it: no mistake.
    expect(types(game.press(65, { sticky: true }))).toEqual(['add']);
    expect(game.wrong).toBe(0);
    expect(game.pan.map((n) => n.midi)).toEqual([65]);
  });

  it('counts a wrong note, helps, and waits until it is let go', () => {
    const game = kitchen([named('C')]);
    play(game, [60, 64]);
    const before = game.waiting[0]!.patience;
    const [wrong] = play(game, [66]);
    expect(wrong).toMatchObject({ type: 'wrong', reason: 'not-in-chord' });
    expect(game.waiting[0]!.patience).toBeLessThan(before);
    expect(game.waiting[0]!.help).toBe(1);
    expect(types(play(game, [67]))).toEqual(['add']);
    expect(types(lift(game, [66]))).toEqual(['serve']);
    expect(game.wrong).toBe(1);
  });

  it('notices when only the flavour is wrong', () => {
    expect(play(kitchen([named('C')]), [63])[0]).toMatchObject({ reason: 'too-sad' });
    expect(play(kitchen([named('A', 'minor')]), [61])[0]).toMatchObject({ reason: 'too-happy' });
  });

  it('ignores the tail of the last chord, and lets held notes count for the next', () => {
    const game = kitchen([named('C'), named('A', 'minor')]);
    play(game, [60, 64, 67], { clock: 100 });
    // The left hand lands late.
    expect(game.press(48, { clock: 100.3 })).toEqual([]);
    expect(game.wrong).toBe(0);
    lift(game, [67, 48]);
    // C and E are still down: only A is new.
    const events = game.press(69, { clock: 101 });
    expect(events[1]).toMatchObject({ type: 'serve', chord: { name: 'A minor' } });
  });

  it('does not serve the same held chord twice', () => {
    const game = kitchen([named('C')]);
    play(game, [60, 64, 67], { clock: 100 });
    run(game, 6, () => game.waiting.length > 0);
    expect(game.waiting).toHaveLength(1);
    expect(game.served).toBe(1);
    run(game, 1);
    expect(game.served).toBe(1);
  });

  it('takes any happy chord for something happy, and names it', () => {
    const game = kitchen([byName('mood', 'C')]);
    const events = play(game, [62, 66, 69]);
    expect(events[events.length - 1]).toMatchObject({ type: 'serve', chord: { name: 'D major' } });
    // The B in between fits no happy chord with D and F.
    const sad = kitchen([byName('mood', 'C')]);
    expect(types(play(sad, [62, 65, 69]))).toEqual(['add', 'add', 'wrong']);
  });

  it('gives the picky customer the dish before the easy one', () => {
    const game = kitchen([byName('mood', 'C'), named('F')]);
    const events = play(game, [65, 69, 72]);
    expect(events[events.length - 1]).toMatchObject({ type: 'serve', order: { kind: 'named' } });
  });

  it('asks for the right note at the bottom, without a penalty', () => {
    const game = kitchen([cOverE]);
    const events = play(game, [60, 64, 67]);
    expect(events[events.length - 1]).toMatchObject({ type: 'flip', bass: { name: 'E' } });
    expect(game.wrong).toBe(0);
    lift(game, [60]);
    expect(types(play(game, [72]))).toEqual(['add', 'serve']);
  });

  it('starts again after an upside-down mix-up when notes come one at a time', () => {
    const game = kitchen([cOverE]);
    expect(types(play(game, [60, 64, 67], { sticky: true })).pop()).toBe('flip');
    expect(game.pan).toEqual([]);
    expect(types(play(game, [64, 67, 72], { sticky: true })).pop()).toBe('serve');
  });

  it('ignores microphone strays right after another note', () => {
    const game = kitchen([named('C')]);
    game.press(60, { sticky: true, mic: true, clock: 50 });
    expect(game.press(61, { sticky: true, mic: true, clock: 50.1 })).toEqual([]);
    expect(types(game.press(61, { sticky: true, mic: true, clock: 52 }))).toEqual(['wrong']);
  });

  it('knows when a chord is right, bottom note included', () => {
    expect(cooks(named('C'), [60, 64, 67, 72])).toBe(true);
    expect(cooks(named('C'), [60, 64])).toBe(false);
    expect(cooks(named('C'), [60, 64, 67, 69])).toBe(false);
    expect(cooks(cOverE, [60, 64, 67])).toBe(false);
    expect(cooks(cOverE, [64, 67, 72])).toBe(true);
  });

  it('stacks the layers from the lowest note up', () => {
    const game = kitchen([named('C')]);
    play(game, [64, 60]);
    expect(game.layers.map((l) => l.ingredient.role)).toEqual(['root', 'third']);
    expect(game.layers.map((l) => l.ingredient.name)).toEqual(['C', 'E']);
  });
});

describe('the shift', () => {
  it('helps more the longer someone waits, then they walk out', () => {
    const game = kitchen([named('C')]);
    const c = game.waiting[0]!;
    expect(c.help).toBe(0);
    run(game, 60, () => c.patience < 0.45);
    expect(c.help).toBe(1);
    run(game, 60, () => c.patience < 0.25);
    expect(c.help).toBe(2);
    expect(types(run(game, 60, () => c.state === 'left'))).toContain('lost');
    expect(game.hearts).toBe(HEARTS - 1);
  });

  it('closes early when three walk out', () => {
    const game = new ChefGame(BASE, 3);
    const events = run(game, 400, () => game.over);
    expect(game.won).toBe(false);
    expect(game.hearts).toBe(0);
    expect(events[events.length - 1]).toEqual({ type: 'end', won: false });
    expect(game.stars).toBe(0);
  });

  it('ends with the critic, who wants the whole menu in order', () => {
    const game = new ChefGame({ ...BASE, customers: 0 }, 1);
    run(game, 5, () => game.waiting.length > 0);
    const critic = game.waiting[0]!;
    expect(critic.guest).toBe('critic');
    const served = critic.courses.map((o, i) => {
      const keys = recipeKeys(o, 60);
      const event = play(game, keys, { clock: 10 + i * 2 }).pop();
      lift(game, keys);
      return event;
    });
    expect(served.map((e) => e?.type === 'serve' && e.finished)).toEqual([false, false, false, true]);
    run(game, 8);
    expect(game.won).toBe(true);
  });

  it('catches fire after five in a row: tips double until a slip', () => {
    const game = new ChefGame(CHEF_LEVELS[0]!, 3);
    const serveNext = () => {
      for (let i = 0; i < 200 && !game.focus; i++) game.update(0.05);
      game.update(0.05);
      const keys = recipeKeys(orderOf(game.focus!), 60);
      const events = keys.flatMap((k) => game.press(k));
      keys.forEach((k) => game.release(k));
      for (let i = 0; i < 12; i++) game.update(0.05);
      return events.find((e) => e.type === 'serve')!;
    };
    const dishes = Array.from({ length: 6 }, serveNext);
    expect(dishes.map((e) => e.type === 'serve' && e.ignited)).toEqual([false, false, false, false, true, false]);
    expect(game.onFire).toBe(true);
    const [fifth, sixth] = dishes.slice(4).map((e) => (e.type === 'serve' ? e.coins : 0));
    expect(sixth).toBeGreaterThan(fifth! * 1.5);
    expect(game.visits).toHaveLength(6);
    expect(game.visits.every((v) => v.outcome === 'great')).toBe(true);
    for (let i = 0; i < 200 && !game.focus; i++) game.update(0.05);
    game.press(61);
    expect(game.onFire).toBe(false);
    expect(game.heat).toBe(0);
  });

  it('gives stars for keeping customers and playing tidily', () => {
    expect(chefStars(false, 0, 1)).toBe(0);
    expect(chefStars(true, 0, 0.9)).toBe(3);
    expect(chefStars(true, 1, 0.9)).toBe(2);
    expect(chefStars(true, 0, 0.6)).toBe(2);
    expect(chefStars(true, 2, 1)).toBe(1);
  });

  it('keeps the best stars and coins', () => {
    const r = withChefBest(withChefBest({}, 'three', 2, 90), 'three', 1, 120);
    expect(r).toEqual({ three: { stars: 2, coins: 120 } });
    expect(isChefRecords(r)).toBe(true);
    expect(isChefRecords([1])).toBe(false);
  });
});
