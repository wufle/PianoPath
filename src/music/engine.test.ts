import { describe, expect, it } from 'vitest';
import { Engine, type EngineEvent } from './engine';
import { buildSong } from './song';

// 60 bpm: one beat per second.
const song = buildSong({ id: 't', title: 'T', bpm: 60, parts: [{ hand: 'R', notes: 'C D E' }] });
const twoHands = buildSong({
  id: 't2',
  title: 'T2',
  bpm: 60,
  parts: [
    { hand: 'R', notes: 'E D' },
    { hand: 'L', notes: 'C G' },
  ],
});

/** Step the engine from `from` to `to` seconds in small steps, collecting events. */
function run(e: Engine, from: number, to: number): EngineEvent[] {
  const events: EngineEvent[] = [];
  for (let t = from; t <= to + 1e-9; t += 0.02) events.push(...e.update(t));
  return events;
}

const autoNotes = (events: EngineEvent[]) => events.flatMap((ev) => (ev.type === 'auto' ? [ev.note.midi] : []));

describe('wait mode', () => {
  it('holds at each note until it is played', () => {
    const e = new Engine(song, { mode: 'wait', speed: 1, practice: 'R', leadIn: 1 });
    run(e, 0, 5);
    expect(e.beat).toBe(0);
    expect(e.waiting).toBe(true);
    expect(e.targets().map((n) => n.midi)).toEqual([60]);
    expect(e.press(60).type).toBe('hit');
    run(e, 5, 10);
    expect(e.beat).toBe(1);
  });

  it('counts wrong keys and ignores early right ones', () => {
    const e = new Engine(song, { mode: 'wait', speed: 1, practice: 'R', leadIn: 1 });
    run(e, 0, 2);
    expect(e.press(61).type).toBe('wrong');
    expect(e.press(62).type).toBe('early');
    expect(e.wrong).toBe(1);
  });

  it('lets the player go faster than the music and catches up', () => {
    const e = new Engine(song, { mode: 'wait', speed: 1, practice: 'R', leadIn: 2 });
    run(e, 0, 0.1); // beat ≈ -1.9, well before the first note
    expect(e.targets().map((n) => n.midi)).toEqual([60]);
    expect(e.press(60).type).toBe('hit');
    expect(e.press(62).type).toBe('hit');
    run(e, 0.12, 0.7); // 2.9 beats at 5× speed ≈ 0.58 s
    expect(e.beat).toBeGreaterThanOrEqual(1); // caught up past D
    run(e, 0.72, 5);
    expect(e.beat).toBe(2); // then normal speed, waiting at E
    expect(e.targets().map((n) => n.midi)).toEqual([64]);
  });

  it('finishes with a score', () => {
    const e = new Engine(song, { mode: 'wait', speed: 1, practice: 'R', leadIn: 1 });
    run(e, 0, 2);
    e.press(60);
    run(e, 2, 4);
    e.press(62);
    run(e, 4, 6);
    e.press(64);
    run(e, 6, 8);
    expect(e.done).toBe(true);
    expect(e.score()).toMatchObject({ total: 3, hits: 3, wrong: 0, stars: 3 });
  });

  it('waits for every note of a chord, unless the microphone hears one of them', () => {
    const chords = buildSong({ id: 'c', title: 'C', bpm: 60, parts: [{ hand: 'R', notes: 'C+E+G F+A+C5' }] });
    const e = new Engine(chords, { mode: 'wait', speed: 1, practice: 'R', leadIn: 1 });
    run(e, 0, 2);
    expect(e.press(60).type).toBe('hit');
    expect(e.press(64).type).toBe('hit');
    expect(e.waiting).toBe(true);
    expect(e.press(67).type).toBe('hit');
    expect(e.press(69, { wholeChord: true }).type).toBe('hit');
    expect(e.states.every((s) => s === 'hit')).toBe(true);
    expect(e.score().stars).toBe(3);
  });

  it('counts one press for both hands when they share a note', () => {
    const shared = buildSong({
      id: 's',
      title: 'S',
      bpm: 60,
      parts: [
        { hand: 'R', notes: 'C4 D4' },
        { hand: 'L', notes: 'C4 B3' },
      ],
    });
    const e = new Engine(shared, { mode: 'wait', speed: 1, practice: 'both', leadIn: 1 });
    run(e, 0, 2);
    e.press(60);
    expect(e.states.slice(0, 2)).toEqual(['hit', 'hit']);
  });

  it('plays the other hand automatically', () => {
    const e = new Engine(twoHands, { mode: 'wait', speed: 1, practice: 'R', leadIn: 1 });
    expect(autoNotes(run(e, 0, 2))).toEqual([48]);
    expect(e.score().total).toBe(2);
  });

  it('plays everything in demo mode', () => {
    const e = new Engine(twoHands, { mode: 'wait', speed: 1, practice: 'none', leadIn: 1 });
    expect(autoNotes(run(e, 0, 4))).toHaveLength(4);
    expect(e.done).toBe(true);
  });
});

describe('timed mode', () => {
  it('judges timing and misses late notes', () => {
    const e = new Engine(song, { mode: 'timed', speed: 1, practice: 'R', leadIn: 1 });
    run(e, 0, 1.0); // beat ≈ 0
    expect(e.press(60)).toMatchObject({ type: 'hit', timing: 'perfect' });
    run(e, 1.02, 2.16); // beat ≈ 1.16: 0.16 s late for D
    expect(e.press(62)).toMatchObject({ type: 'hit', timing: 'good' });
    const events = run(e, 2.18, 4);
    expect(events.some((ev) => ev.type === 'miss' && ev.note.midi === 64)).toBe(true);
    expect(e.score()).toMatchObject({ hits: 2, missed: 1, perfect: 1 });
  });

  it('ticks the metronome with an accent on the bar', () => {
    const e = new Engine(song, { mode: 'timed', speed: 1, practice: 'R' });
    const beats = run(e, 0, 4.5).flatMap((ev) => (ev.type === 'beat' ? [ev.accent] : []));
    expect(beats).toEqual([true, false, false, false, true]);
  });

  it('speed scales the tempo', () => {
    const e = new Engine(song, { mode: 'timed', speed: 0.5, practice: 'R', leadIn: 0 });
    run(e, 0, 2);
    expect(e.beat).toBeCloseTo(1, 1);
  });
});

describe('wait-mode stars', () => {
  const ten = buildSong({ id: 'ten', title: 'Ten', bpm: 60, parts: [{ hand: 'R', notes: 'C D E F G A B C5 D5 E5' }] });
  const midis = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76];

  /** Play all ten notes in wait mode with some wrong keys along the way. */
  function stars(wrongKeys: number): number {
    const e = new Engine(ten, { mode: 'wait', speed: 1, practice: 'R', leadIn: 1 });
    let t = 0;
    run(e, t, (t += 2));
    midis.forEach((m, i) => {
      // A black key is never right in this song.
      if (i < wrongKeys) expect(e.press(61).type).toBe('wrong');
      expect(e.press(m).type).toBe('hit');
      run(e, t, (t += 1.2));
    });
    expect(e.done).toBe(true);
    return e.score().stars;
  }

  it('takes a few wrong keys for two stars, and nearly none for three', () => {
    expect(stars(0)).toBe(3);
    expect(stars(1)).toBe(3);
    expect(stars(2)).toBe(2);
    expect(stars(4)).toBe(2);
    // Half as many wrong keys as notes isn't a pass any more.
    expect(stars(5)).toBe(1);
  });
});
