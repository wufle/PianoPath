import { describe, expect, it } from 'vitest';
import {
  BATTERIES,
  FRIGHT_TIME,
  GHOST_LEVELS,
  GhostGame,
  STREAK_STEP,
  WALK_TIME,
  example,
  ghostStars,
  isGhostRecords,
  targetZone,
  withGhostBest,
  type Encounter,
  type GhostLevel,
} from './ghosthouse';
import { pitchClass } from './notes';

const room = (encounters: Encounter[], extra: Partial<GhostLevel> = {}): GhostLevel => ({
  ...GHOST_LEVELS[0]!,
  reach: undefined,
  encounters,
  ...extra,
});
const wait = (g: GhostGame, s: number) => {
  const out = [];
  for (let t = 0; t < s; t += 0.05) out.push(...g.update(0.05));
  return out;
};
/** Play one note after a breath, and say how it went. */
const hit = (g: GhostGame, level: number, midi = 60) => {
  wait(g, 0.3);
  const r = g.play(level, midi);
  return r?.type === 'played' ? r : null;
};

/** The loudness a careful player aims for. */
function ideal(g: GhostGame): number {
  const e = g.encounter!;
  const along = g.done / Math.max(1, e.count - 1);
  return { soft: 0.12, medium: 0.5, loud: 0.92, grow: 0.08 + 0.88 * along, fade: 0.92 - 0.88 * along, still: 0 }[e.ask];
}

function playThrough(level: GhostLevel, wobble: number, seed = 1) {
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const g = new GhostGame(level);
  for (let i = 0; i < 2000 && !g.over; i++) {
    wait(g, 0.4);
    if (!g.over && !g.waiting && g.encounter!.ask !== 'still')
      g.play(Math.max(0, Math.min(1, ideal(g) + rand() * wobble)), g.want ?? 60);
  }
  return g;
}

describe('Ghost House levels', () => {
  it('has a note for every step of a tune, on the keys shown', () => {
    for (const l of GHOST_LEVELS)
      for (const e of l.encounters) {
        expect(!!e.notes, l.id).toBe(!!l.tune);
        if (!e.notes) continue;
        expect(e.notes.length).toBe(e.count);
        expect(e.names?.length).toBe(e.count);
        if (e.bass) expect(e.bass.length, `${l.id} bass`).toBe(e.count);
        for (const n of e.notes) {
          expect(n).toBeGreaterThanOrEqual(l.keys.low);
          expect(n).toBeLessThanOrEqual(l.keys.high);
        }
      }
  });

  it('gives every level its own id and resident, and a big finish', () => {
    expect(new Set(GHOST_LEVELS.map((l) => l.id)).size).toBe(GHOST_LEVELS.length);
    expect(new Set(GHOST_LEVELS.map((l) => l.resident.hat)).size).toBe(GHOST_LEVELS.length);
    for (const l of GHOST_LEVELS) expect(l.encounters.at(-1)!.boss).toBe(true);
  });

  it.each(GHOST_LEVELS.map((l) => [l.id, l] as const))('%s: careful playing wins three stars', (_, l) => {
    const g = playThrough(l, 0);
    expect(g.won).toBe(true);
    expect(g.stars).toBe(3);
  });

  it.each(GHOST_LEVELS.map((l) => [l.id, l] as const))('%s: a slightly wobbly hand still gets through', (_, l) => {
    const wins = Array.from({ length: 40 }, (_, i) => playThrough(l, 0.2, i + 11)).filter((g) => g.won).length;
    expect(wins).toBeGreaterThanOrEqual(34);
  });

  it.each(GHOST_LEVELS.map((l) => [l.id, l] as const))('%s: one loudness for everything loses', (_, l) => {
    for (const v of [0.05, 0.5, 0.95]) {
      const g = new GhostGame(l);
      for (let i = 0; i < 3000 && !g.over; i++) {
        wait(g, 0.4);
        g.play(v, g.want ?? 60);
      }
      expect(g.won).toBe(false);
    }
  });
});

describe('what to aim for', () => {
  it('always shows a zone where a note in the middle of it counts', () => {
    for (const l of GHOST_LEVELS) {
      const g = new GhostGame(l);
      for (let i = 0; i < 500 && !g.over; i++) {
        wait(g, 0.4);
        if (g.waiting || g.over) continue;
        const z = targetZone(g.encounter!, g.done, g.last);
        if (!z) continue; // silence has nowhere to land
        expect(z.to).toBeGreaterThan(z.from);
        // Aim low in the zone when growing, and high when fading, to leave room.
        const aim = { grow: 0.3, fade: 0.7 }[g.encounter!.ask as string] ?? 0.5;
        const r = g.play(z.from + (z.to - z.from) * aim, g.want ?? 60);
        if (r?.type === 'played') expect(r.verdict, `${l.id} ${g.at}`).toBe('good');
      }
      expect(g.won).toBe(true);
    }
  });

  it('has an example of every level to listen to', () => {
    for (const l of GHOST_LEVELS) expect(example(l).length, l.id).toBeGreaterThan(2);
  });
});

describe('GhostGame', () => {
  it('tiptoes on soft notes; a loud one wakes the ghost and costs a battery', () => {
    const g = new GhostGame(room([{ ask: 'soft', count: 3 }]));
    expect(hit(g, 0.1)).toMatchObject({ verdict: 'good', passed: false });
    expect(g.done).toBe(1);
    expect(hit(g, 0.95)).toMatchObject({ verdict: 'miss', fix: 'softer', batteryLost: true });
    expect(g.batteries).toBe(BATTERIES - 1);
    expect(g.done).toBe(1); // no steps lost
    expect(g.play(0.95, 60)).toBeNull(); // still frightened: nothing counts
    wait(g, FRIGHT_TIME);
    expect(hit(g, 0.1)?.verdict).toBe('good');
  });

  it('only stirs for a slightly loud note, and wakes on the second', () => {
    const g = new GhostGame(room([{ ask: 'soft', count: 3 }]));
    expect(hit(g, 0.55)).toMatchObject({ verdict: 'close', batteryLost: false });
    expect(hit(g, 0.55)).toMatchObject({ verdict: 'close', batteryLost: true });
  });

  it('needs a loud note to scare a ghost away', () => {
    const g = new GhostGame(room([{ ask: 'loud', count: 1 }]));
    expect(hit(g, 0.2)).toMatchObject({ verdict: 'miss', fix: 'louder' });
    expect(hit(g, 0.5)).toMatchObject({ verdict: 'close', fix: 'louder' });
    expect(hit(g, 0.9)).toMatchObject({ verdict: 'good', passed: true });
    expect(g.won).toBe(true);
  });

  it('lets a ghost in the way float up and blow out a battery', () => {
    const g = new GhostGame(room([{ ask: 'loud', count: 1 }], { reach: 3 }));
    const events = wait(g, 3.2);
    expect(events).toContainEqual({ type: 'caught', from: 'front' });
    expect(g.batteries).toBe(BATTERIES - 1);
    expect(g.near).toBeLessThan(0.2);
  });

  it('grabs you from behind if you stop, and a good note shakes it off', () => {
    const g = new GhostGame(room([{ ask: 'soft', count: 9 }], { stalk: 3 }));
    for (let i = 0; i < 4; i++) {
      wait(g, 2);
      hit(g, 0.1);
    }
    expect(g.batteries).toBe(BATTERIES);
    expect(wait(g, 3.2)).toContainEqual({ type: 'caught', from: 'behind' });
    expect(g.batteries).toBe(BATTERIES - 1);
  });

  it('wants silence while the eye is open, and any note at all costs a battery', () => {
    const g = new GhostGame(
      room([
        { ask: 'still', count: 1, hold: 2 },
        { ask: 'soft', count: 1 },
      ]),
    );
    wait(g, 1.5);
    expect(g.play(0.01, 60)).toMatchObject({ verdict: 'miss', batteryLost: true });
    expect(g.held).toBe(0);
    wait(g, FRIGHT_TIME);
    expect(wait(g, 2.2)).toContainEqual(expect.objectContaining({ type: 'survived', at: 0 }));
    expect(g.at).toBe(1);
  });

  it('pays more for a streak and for hitting it dead on, and a slip ends the streak', () => {
    const g = new GhostGame(room([{ ask: 'soft', count: 40 }]));
    expect(hit(g, 0.4)?.points).toBe(100);
    expect(hit(g, 0.1)).toMatchObject({ points: 150, sharp: true });
    for (let i = 0; i < STREAK_STEP; i++) hit(g, 0.1);
    expect(g.multiplier).toBe(2);
    expect(hit(g, 0.1)?.points).toBe(300);
    hit(g, 0.55);
    expect(g.multiplier).toBe(1);
    expect(g.bestStreak).toBe(STREAK_STEP + 3);
  });

  it('wants a knock that is neither soft nor loud', () => {
    const g = new GhostGame(room([{ ask: 'medium', count: 2 }]));
    expect(hit(g, 0.05)).toMatchObject({ verdict: 'close', fix: 'louder' });
    expect(hit(g, 0.95)).toMatchObject({ verdict: 'miss', fix: 'softer' });
    expect(hit(g, 0.5)?.verdict).toBe('good');
  });

  it('lights lamps while each note is louder than the last', () => {
    const g = new GhostGame(room([{ ask: 'grow', count: 3 }]));
    expect(hit(g, 0.8)).toMatchObject({ verdict: 'close', fix: 'softer' }); // no room to grow
    expect(hit(g, 0.1)?.verdict).toBe('good');
    expect(hit(g, 0.4)?.verdict).toBe('good');
    expect(hit(g, 0.41)).toMatchObject({ verdict: 'close', fix: 'louder', restarted: false });
    expect(g.done).toBe(2);
    expect(hit(g, 0.1)).toMatchObject({ verdict: 'miss', restarted: true });
    expect(g.done).toBe(0);
    for (const v of [0.1, 0.4, 0.8]) hit(g, v);
    expect(g.won).toBe(true);
  });

  it('sings a ghost to sleep while each note is softer than the last', () => {
    const g = new GhostGame(room([{ ask: 'fade', count: 3 }]));
    expect(hit(g, 0.1)).toMatchObject({ verdict: 'close', fix: 'louder' });
    expect(hit(g, 0.95)?.verdict).toBe('good');
    expect(hit(g, 0.5)?.verdict).toBe('good');
    expect(hit(g, 0.9)).toMatchObject({ verdict: 'miss', fix: 'softer', restarted: true });
    for (const v of [0.95, 0.5, 0.1]) hit(g, v);
    expect(g.won).toBe(true);
  });

  it('counts a chord as one note', () => {
    const g = new GhostGame(room([{ ask: 'soft', count: 3 }]));
    wait(g, 0.3);
    g.play(0.1, 60);
    expect(g.play(0.1, 64)).toBeNull();
    expect(g.done).toBe(1);
  });

  it('ignores keys while walking to the next thing, but never pauses a tune', () => {
    const two: Encounter[] = [
      { ask: 'soft', count: 1 },
      { ask: 'loud', count: 1 },
    ];
    const g = new GhostGame(room(two));
    hit(g, 0.1);
    expect(g.waiting).toBe(true);
    expect(hit(g, 0.1)).toBeNull();
    wait(g, WALK_TIME);
    expect(g.waiting).toBe(false);

    const t = new GhostGame(
      room(
        two.map((e) => ({ ...e, notes: [60] })),
        { tune: 'x' },
      ),
    );
    hit(t, 0.1);
    expect(t.waiting).toBe(false);
  });

  it('asks for the tune’s notes in any octave, and a wrong key costs no battery', () => {
    const g = new GhostGame(room([{ ask: 'soft', count: 2, notes: [60, 64] }], { tune: 'x' }));
    wait(g, 0.3);
    expect(g.play(0.9, 62)).toMatchObject({ type: 'wrongKey', want: 60 });
    expect(g.batteries).toBe(BATTERIES);
    expect(hit(g, 0.1, 72)?.verdict).toBe('good');
    expect(pitchClass(g.want!)).toBe(4);
  });

  it('ends when the last battery runs out', () => {
    const g = new GhostGame(room([{ ask: 'soft', count: 3 }]));
    for (let i = 0; i < BATTERIES; i++) {
      wait(g, FRIGHT_TIME);
      hit(g, 1);
    }
    expect(g.over).toBe(true);
    expect(g.won).toBe(false);
    expect(g.stars).toBe(0);
    expect(g.update(0.05)).toContainEqual({ type: 'end', won: false });
  });
});

describe('records', () => {
  it('gives stars for batteries kept and a good touch', () => {
    expect(ghostStars(true, 0, 0.9)).toBe(3);
    expect(ghostStars(true, 1, 0.9)).toBe(2);
    expect(ghostStars(true, 3, 0.9)).toBe(1);
    expect(ghostStars(true, 0, 0.5)).toBe(1);
    expect(ghostStars(false, 4, 1)).toBe(0);
  });

  it('keeps the better of each', () => {
    const r = withGhostBest({ hall: { stars: 3, touch: 70 } }, 'hall', 2, 90, 4000);
    expect(r).toEqual({ hall: { stars: 3, touch: 90, score: 4000 } });
    expect(isGhostRecords(r)).toBe(true);
    expect(isGhostRecords({ hall: { stars: 3 } })).toBe(false);
  });
});
