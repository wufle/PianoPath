import { describe, expect, it } from 'vitest';
import {
  BIRDS,
  EMPTY_BATTLE_STASH,
  BattleGame,
  LADDER,
  LEAD_MAX,
  LEAD_SOUNDS,
  OUTFITS,
  RIVALS,
  START_FEATHERS,
  hasBird,
  isBattleRecords,
  isBattleStash,
  isOpen,
  makeTune,
  newLoot,
  oldLongest,
  rivalOf,
  sameNote,
  trickOf,
  withBattleBest,
  type BattleEvent,
  type Rival,
  type TuneNote,
} from './parrot';
import { BEATS, beatStep } from './parrotBeats';
import { TALK, lineFor } from './parrotTalk';

/** Small seeded random numbers, so tests repeat. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const tune = (...notes: (number | [number, number])[]): TuneNote[] => {
  let at = 0;
  return notes.map((n) => {
    const [midi, gap] = typeof n === 'number' ? [n, 1] : n;
    const note = { midi, at, gap };
    at += gap;
    return note;
  });
};

const BORING = tune(60, 62, 64, 62);
const NASTY = tune(60, [72, 0.5], [62, 0.5], 71, [61, 0.5], [69, 0.5], 60, 70);

interface Player {
  /** Chance of a wrong note. */
  miss?: number;
  /** Seconds late, and how much that wobbles. */
  late?: number;
  wobble?: number;
  lead: (turn: number) => TuneNote[];
}

/** Plays a whole battle and returns the game with everything that happened. */
function battle(rival: Rival, player: Player, seed = 1, limit = 3000) {
  const rng = seeded(seed);
  const game = new BattleGame(rival, seeded(seed + 100));
  const events: BattleEvent[] = [];
  const spb = 60 / rival.bpm;
  let beat = 0;
  const until = (end: number) => {
    for (; beat < end; beat += 0.05) events.push(...game.update(beat));
  };
  const hit = (midi: number, at: number) => {
    until(at);
    const time = at + ((player.late ?? 0) + (rng() - 0.5) * (player.wobble ?? 0)) / spb;
    events.push(...game.press(midi, time));
  };
  events.push(...game.begin(0));
  let turns = 0;
  while (game.phase !== 'over' && beat < limit) {
    until(beat + 0.05);
    if (game.phase === 'copy' || game.phase === 'prove') {
      const from = Math.ceil(beat + 0.4);
      for (const n of [...game.tune]) {
        const bad = rng() < (player.miss ?? 0);
        hit(bad ? n.midi + 1 : n.midi, from + n.at);
        if (bad) break;
      }
    } else if (game.phase === 'lead') {
      const from = Math.ceil(beat + 0.4);
      for (const n of player.lead(turns)) hit(n.midi, from + n.at);
      turns++;
      until(beat + 3);
    }
  }
  return { game, events, beats: beat };
}

const count = (events: BattleEvent[], type: BattleEvent['type']) => events.filter((e) => e.type === type).length;

describe('the tunes', () => {
  it.each(RIVALS.map((r) => [r.name, r] as const))(
    '%s stays in range and moves by small jumps, on the beat',
    (_, rival) => {
      const rng = seeded(7);
      for (let run = 0; run < 50; run++) {
        const t = makeTune(rng, rival, 12);
        t.forEach((n, i) => {
          expect(rival.pool).toContain(n.midi);
          expect(n.midi).toBeGreaterThanOrEqual(rival.low);
          expect(n.midi).toBeLessThanOrEqual(rival.high);
          const prev = t[i - 1];
          if (!prev) return;
          expect(n.at).toBe(prev.at + prev.gap);
          const jump = Math.abs(rival.pool.indexOf(n.midi) - rival.pool.indexOf(prev.midi));
          expect(jump).toBeLessThanOrEqual(rival.maxLeap);
          if (i > 1) expect(n.midi === prev.midi && n.midi === t[i - 2]!.midi).toBe(false);
          // A note between the beats is always followed by one on the beat.
          if (prev.at % 1 !== 0) expect(n.at % 1).toBe(0);
        });
      }
    },
  );

  it('gets harder from rival to rival', () => {
    LADDER.slice(1).forEach((r, i) => {
      expect(r.nerve).toBeGreaterThan(LADDER[i]!.nerve);
      expect(r.feathers).toBeGreaterThanOrEqual(LADDER[i]!.feathers);
    });
  });
});

describe('how tricky a tune is', () => {
  it('rates jumps, turns and rhythm above walking up and down', () => {
    expect(trickOf(BORING).total).toBeLessThan(rivalOf('crumbs').nerve);
    expect(trickOf(tune(60, 60, 60, 60)).total).toBe(0);
    expect(trickOf(tune(60, 67, 62, 69)).total).toBeGreaterThan(trickOf(tune(60, 62, 64, 65)).total);
    expect(trickOf(tune(60, [64, 0.5], [62, 0.5], 65)).total).toBeGreaterThan(trickOf(tune(60, 64, 62, 65)).total);
    expect(trickOf(NASTY).total).toBeGreaterThan(rivalOf('echo').nerve);
  });

  it('is worth much less the second time, in any key', () => {
    const up = NASTY.map((n) => ({ ...n, midi: n.midi + 2 }));
    expect(trickOf(up, [NASTY]).known).toBe(true);
    expect(trickOf(up, [NASTY]).total).toBeLessThan(trickOf(up).total / 2);
    expect(trickOf(NASTY, [BORING]).known).toBe(false);
  });
});

describe('a battle', () => {
  it('starts with the rival singing, and presses only count on your turn', () => {
    const g = new BattleGame(rivalOf('crumbs'), seeded(3));
    const [sing] = g.begin(0);
    expect(sing).toMatchObject({ type: 'sing', from: 4, slip: null, answer: false });
    expect(g.press(60, 1)).toEqual([]);
    g.update(4);
    expect(g.phase).toBe('listen');
    expect(g.press(60, 4.1)).toEqual([]);
    const events = g.update(5.6);
    expect(events).toEqual([{ type: 'turn', phase: 'copy' }]);
  });

  it('builds a streak when copied in time, in any octave, and grows the tune by one', () => {
    const g = new BattleGame(rivalOf('crumbs'), seeded(3));
    g.begin(0);
    g.update(4);
    g.update(5.6);
    const first = g.tune;
    const e = first.flatMap((n) => g.press(n.midi - 12, 6 + n.at));
    expect(e.filter((x) => x.type === 'note').map((x) => x.rating)).toEqual(['tight', 'tight']);
    expect(e).toContainEqual({ type: 'copied', clean: true });
    expect(g.combo).toBe(2);
    expect(g.tune).toHaveLength(3);
    expect(g.tune.slice(0, 2).map((n) => n.midi)).toEqual(first.map((n) => n.midi));
  });

  it('lets a slow note through but halves the streak', () => {
    const g = new BattleGame(rivalOf('crumbs'), seeded(3));
    g.begin(0);
    g.update(4);
    g.update(5.6);
    g.press(g.tune[0]!.midi, 6);
    const e = g.press(g.tune[1]!.midi, 9.4);
    expect(e[0]).toMatchObject({ type: 'note', rating: 'off' });
    expect(e).toContainEqual({ type: 'copied', clean: false });
    expect(g.you).toBe(START_FEATHERS);
  });

  it('starts when the player does, on the beat or not', () => {
    const g = new BattleGame(rivalOf('crumbs'), seeded(3));
    g.begin(0);
    g.update(4);
    g.update(5.6);
    g.press(g.tune[0]!.midi, 7.5);
    expect(g.press(g.tune[1]!.midi, 8.5)[0]).toMatchObject({ rating: 'tight' });
  });

  it('takes a feather for a wrong note, then sings it again with the keys lit', () => {
    const g = new BattleGame(rivalOf('crumbs'), seeded(3));
    g.begin(0);
    g.update(4);
    g.update(5.6);
    const before = g.tune;
    const e = g.press(61, 6);
    expect(e.map((x) => x.type)).toEqual(['wrong', 'sing']);
    expect(g.you).toBe(START_FEATHERS - 1);
    expect(g.showKeys).toBe(true);
    expect(g.tune).toBe(before);
  });

  it('learns a player whose notes always arrive late', () => {
    const { events } = battle(rivalOf('hoot'), { late: 0.13, wobble: 0.04, lead: () => NASTY });
    const ratings = events.flatMap((e) => (e.type === 'note' ? [e.rating] : []));
    expect(ratings.slice(-5).every((r) => r === 'tight')).toBe(true);
  });

  it('starts the lead again after a note or two, and ignores smashed keys', () => {
    const { game } = { game: new BattleGame(rivalOf('crumbs'), seeded(3)) };
    game.begin(0);
    let beat = 4;
    while (game.phase !== 'lead') {
      beat += 0.1;
      game.update(beat);
      if (game.phase === 'copy') {
        const from = Math.ceil(beat);
        [...game.tune].forEach((n) => game.press(n.midi, from + n.at));
        beat = from + 4;
      }
    }
    game.press(60, beat + 1);
    expect(game.press(62, beat + 1.05)).toEqual([]);
    expect(game.update(beat + 5.5)).toEqual([{ type: 'short' }]);
    expect(game.tune).toHaveLength(0);
    for (let i = 0; i < LEAD_MAX + 3; i++) game.press(60 + (i % 3), beat + 6 + i);
    expect(game.tune).toHaveLength(LEAD_MAX);
  });

  it('is won with tricky tunes: a burn takes two feathers', () => {
    const { game, events } = battle(rivalOf('crumbs'), {
      lead: (i) => (i ? tune(72, 60, [67, 0.5], [62, 0.5], 71) : NASTY),
    });
    expect(game.won).toBe(true);
    expect(events.find((e) => e.type === 'slip')).toMatchObject({ burn: true });
    expect(count(events, 'proved')).toBeGreaterThan(0);
    expect(game.result).toMatchObject({ flawless: true, loot: 4 });
  });

  it('never shows how a new tune goes before it has been copied', () => {
    const g = new BattleGame(rivalOf('gary'), seeded(5));
    g.begin(0);
    for (let beat = 0; beat < 400 && g.phase !== 'over'; beat += 0.1) {
      const verse = g.verse;
      g.update(beat);
      if (g.phase === 'copy') g.tune.forEach((n, i) => g.press(n.midi, Math.ceil(beat) + i));
      if (g.phase === 'lead') NASTY.forEach((n) => g.press(n.midi, beat + 1 + n.at));
      if (g.phase === 'prove') g.press(1, beat);
      if (g.verse !== verse) expect(g.copied).toEqual([]);
    }
    expect(g.verse).toBeGreaterThan(1);
  });

  it('shrugs off an easy tune, and one it has heard', () => {
    const { events } = battle(rivalOf('echo'), { lead: () => NASTY }, 2, 160);
    expect(count(events, 'slip')).toBeGreaterThan(0);
    expect(events).toContainEqual({ type: 'survived', known: true });
    const easy = battle(rivalOf('magda'), { lead: () => BORING }, 2, 60);
    expect(count(easy.events, 'slip')).toBe(0);
  });

  it('can be won by copying well, even without a clever tune', () => {
    const plain = [BORING, tune(67, 65, 64, 62, 60), tune(60, 64, 67, 64), tune(64, 64, 65, 67, 65, 64, 62)];
    const { game } = battle(rivalOf('gary'), { lead: (i) => plain[i % plain.length]!, wobble: 0.05 });
    expect(game.won).toBe(true);
  });

  it('never gets stuck, whoever plays', () => {
    for (const rival of RIVALS)
      for (let seed = 1; seed < 12; seed++) {
        const own = seeded(seed);
        const { game } = battle(
          rival,
          { miss: 0.04 + (seed % 4) * 0.03, wobble: 0.3, lead: () => makeTune(own, rivalOf('valentina'), 6) },
          seed,
          20000,
        );
        expect(game.phase).toBe('over');
      }
  });

  it('is lost when the feathers run out', () => {
    const { game, events } = battle(rivalOf('crumbs'), { miss: 1, lead: () => NASTY });
    expect(game.won).toBe(false);
    expect(count(events, 'wrong')).toBe(START_FEATHERS);
    expect(game.result.loot).toBe(0);
  });

  it('never ends in the mirror, and pays by the length of the tune', () => {
    const { game, events } = battle(rivalOf('mirror'), { lead: () => NASTY }, 4, 300);
    expect(game.phase).not.toBe('over');
    expect(count(events, 'slip')).toBe(0);
    expect(game.longest).toBeGreaterThan(8);
    expect(game.result.loot).toBeGreaterThan(2);
  });

  it('matches notes by name', () => {
    expect(sameNote(48, 72)).toBe(true);
    expect(sameNote(60, 61)).toBe(false);
  });
});

describe('what is kept', () => {
  it('opens rivals one by one, and the mirror always', () => {
    expect(isOpen('crumbs', {})).toBe(true);
    expect(isOpen('mirror', {})).toBe(true);
    expect(isOpen('gary', {})).toBe(false);
    expect(isOpen('gary', {}, true)).toBe(true);
    const lost = withBattleBest({}, 'crumbs', { won: false, flawless: false, score: 90, longest: 4, loot: 1 });
    expect(isOpen('gary', lost)).toBe(false);
    const won = withBattleBest(lost, 'crumbs', { won: true, flawless: false, score: 50, longest: 3, loot: 3 });
    expect(won.crumbs).toEqual({ won: true, flawless: false, score: 90, longest: 4 });
    expect(isOpen('gary', won)).toBe(true);
    expect(hasBird('crumbs', won)).toBe(true);
    expect(hasBird('gary', won)).toBe(false);
    expect(BIRDS).toHaveLength(LADDER.length + 1);
  });

  it('gives something new for nearly every early win', () => {
    expect(newLoot(0, 2).map((x) => x.id)).toEqual(['shades']);
    expect(newLoot(2, 6).map((x) => x.id)).toEqual(['chain', 'chip']);
    const all = [...OUTFITS, ...LEAD_SOUNDS.slice(1)].map((x) => x.feathers).sort((a, b) => a - b);
    expect(newLoot(0, 100)).toHaveLength(all.length);
    expect(new Set(all).size).toBe(all.length);
  });

  it('checks saved data', () => {
    expect(isBattleStash(EMPTY_BATTLE_STASH)).toBe(true);
    expect(isBattleStash({ ...EMPTY_BATTLE_STASH, hat: 'shades' })).toBe(false);
    expect(isBattleStash({ ...EMPTY_BATTLE_STASH, bird: 'mirror' })).toBe(false);
    expect(isBattleRecords({ gary: { won: true, flawless: false, score: 1, longest: 2 } })).toBe(true);
    expect(isBattleRecords({ steve: { won: true, flawless: false, score: 1, longest: 2 } })).toBe(false);
    expect(isBattleRecords([])).toBe(false);
    expect(oldLongest({ chick: 6, eagle: 9 })).toBe(9);
    expect(oldLongest(null)).toBe(0);
  });
});

describe('beats and talk', () => {
  it('has sixteen steps in every line, and only drums for the microphone', () => {
    for (const r of RIVALS) {
      for (const l of BEATS[r.id].lines)
        expect(l.pattern).toMatch(l.kind ? /^[Xxo.]{16}$/ : l.chord ? /^[x.]{16}$/ : /^[013578.]{16}$/);
      const all = (layer: number, only = false) =>
        Array.from({ length: 16 }, (_, i) => beatStep(r.id, i, layer, only)).flat();
      expect(all(4).length).toBeGreaterThan(all(1).length);
      expect(all(4, true).every((e) => e.type === 'drum')).toBe(true);
      expect(all(1, true).length).toBeGreaterThan(2);
    }
  });

  it('has something short to say every time, never twice running', () => {
    for (const r of RIVALS)
      for (const [moment, lines] of Object.entries(TALK[r.id])) {
        expect(lines.length).toBeGreaterThan(0);
        for (const l of lines) expect(l.length).toBeLessThanOrEqual(75);
        if (lines.length > 1)
          expect(lineFor(r.id, moment as 'copied', 1)).not.toBe(lineFor(r.id, moment as 'copied', 2));
      }
  });
});
