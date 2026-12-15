import { describe, expect, it } from 'vitest';
import { getSong } from '../content/songs';
import { checkCopy, copyRound, higherLowerRound } from './ear';
import { Engine } from './engine';
import { buildBacking, detectKey, harmonize, keyName } from './harmony';
import { bars, sliceEvents, sliceSong, troubleSpot } from './practice';
import { judgeRhythm, onsets, parseRhythm } from './rhythm';

/** Repeatable "random" numbers for tests. */
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

describe('bars', () => {
  it('numbers bars from 1 with the upbeat as bar 0', () => {
    const hb = getSong('happy-birthday');
    const list = bars(hb);
    expect(list[0]).toEqual({ number: 0, start: 0, end: 1 });
    expect(list[1]).toEqual({ number: 1, start: 1, end: 4 });
    expect(list.at(-1)!.end).toBe(hb.length);
  });
});

describe('troubleSpot and sliceSong', () => {
  const mary = getSong('mary');

  it('finds the two bars with the most mistakes', () => {
    const mistakes = mary.notes.map(() => 0);
    // Bar 3 is D D D-, bar 4 is E G G-.
    mary.notes.filter((n) => n.start >= 8 && n.start < 16).forEach((n) => (mistakes[n.id] = 2));
    expect(troubleSpot(mary, mistakes)).toEqual({ from: 3, to: 4 });
    expect(
      troubleSpot(
        mary,
        mary.notes.map(() => 0),
      ),
    ).toBeNull();
  });

  it('cuts out bars and starts them at beat 0', () => {
    const part = sliceSong(mary, { from: 3, to: 4 });
    expect(part.length).toBe(8);
    expect(part.notes.map((n) => [n.midi, n.start])).toEqual([
      [62, 0],
      [62, 1],
      [62, 2],
      [64, 4],
      [67, 5],
      [67, 6],
    ]);
    expect(part.notes.map((n) => n.id)).toEqual([0, 1, 2, 3, 4, 5]);
    // The slice can be played.
    const e = new Engine(part, { mode: 'wait', speed: 1, practice: 'R', leadIn: 0 });
    e.update(0);
    e.update(0.01);
    expect(e.targets()[0]!.midi).toBe(62);
  });

  it('slices timed events the same way', () => {
    const events = [{ start: 0 }, { start: 8 }, { start: 12 }, { start: 16 }];
    expect(sliceEvents(events, mary, { from: 3, to: 4 })).toEqual([{ start: 0 }, { start: 4 }]);
  });
});

describe('engine mistakes', () => {
  it('blames wrong keys on the note being waited for', () => {
    const mary = getSong('mary');
    const e = new Engine(mary, { mode: 'wait', speed: 1, practice: 'R', leadIn: 0 });
    e.update(0);
    e.update(0.05);
    e.press(70);
    e.press(71);
    expect(e.mistakes[0]).toBe(2);
    expect(e.clean).toBe(false);
  });
});

describe('harmony', () => {
  it('finds the key', () => {
    expect(keyName(detectKey(getSong('mary')))).toBe('C major');
    expect(keyName(detectKey(getSong('old-macdonald')))).toBe('G major');
    expect(keyName(detectKey(getSong('jingle-bells')))).toBe('C major');
    // Songs can say their key when the tune alone is ambiguous.
    expect(keyName(buildBacking(getSong('fur-elise')).key)).toBe('A minor');
  });

  it('chooses chords that fit the tune', () => {
    const chords = harmonize(getSong('mary'));
    const at = (beat: number) => chords.find((c) => c.start <= beat && c.start + c.dur > beat)!.name;
    expect(at(0)).toBe('C'); // E D C D
    expect(at(8)).toBe('G'); // D D D
    expect(at(28)).toBe('C'); // final C
  });

  it('builds backing that covers the song without going past the end', () => {
    for (const id of ['mary', 'happy-birthday', 'row-your-boat', 'ode-both']) {
      const song = getSong(id);
      const { events } = buildBacking(song);
      expect(events.length, id).toBeGreaterThan(0);
      expect(Math.max(...events.map((e) => e.start)), id).toBeLessThan(song.length);
      // Songs with a left hand don't get a separate bass line.
      if (song.hands.includes('L'))
        expect(
          events.some((e) => e.kind === 'bass'),
          id,
        ).toBe(false);
    }
  });

  it('builds each beat style', () => {
    const song = getSong('pizza-party');
    const chords = buildBacking(song).chords;
    const count = (style: 'classic' | 'pop' | 'hiphop' | 'dance', kind: string) =>
      buildBacking(song, style).events.filter((e) => e.kind === kind && e.start < 4).length;
    expect(chords.length).toBeGreaterThan(0);
    expect(count('pop', 'snare')).toBe(2); // backbeat on 2 and 4
    expect(count('dance', 'kick')).toBe(4); // four on the floor
    expect(count('dance', 'clap')).toBe(2);
    expect(count('hiphop', 'hat')).toBe(9); // eighths plus a little roll
    expect(count('classic', 'snare')).toBe(0);
    // Waltz-time songs fall back to the classic pattern.
    expect(buildBacking(getSong('happy-birthday'), 'dance').events.some((e) => e.kind === 'clap')).toBe(false);
  });

  it('feeds backing through the engine in time', () => {
    const song = getSong('mary');
    const { events } = buildBacking(song);
    const e = new Engine(song, { mode: 'timed', speed: 1, practice: 'none', leadIn: 0, backing: events });
    const fired = [];
    for (let t = 0; t <= 3; t += 0.02) fired.push(...e.update(t).filter((ev) => ev.type === 'backing'));
    // 88 bpm: about 4.4 beats in 3 s, so bar 1's backing and the start of bar 2.
    expect(fired.length).toBeGreaterThan(4);
  });
});

describe('rhythm', () => {
  it('parses lengths, dots and rests', () => {
    const p = parseRhythm('q q h | h. _q | e e q h');
    expect(p.length).toBe(12);
    expect(onsets(p)).toEqual([0, 1, 2, 4, 8, 8.5, 9, 10]);
  });

  it('judges taps against the beat', () => {
    const exp = [0, 1, 2, 3];
    // 60 bpm: beats at 0,1,2,3 s.
    expect(judgeRhythm(exp, [0.05, 1.02, 1.9, 3.1], 60)).toMatchObject({ hits: 4, extras: 0, passed: true });
    const late = judgeRhythm(exp, [0.05, 1.5, 2.5, 3.1], 60);
    expect(late.hits).toBe(2);
    expect(late.extras).toBe(2);
    expect(late.passed).toBe(false);
  });
});

describe('ear games', () => {
  it('makes higher/lower pairs far enough apart', () => {
    const rng = seeded(3);
    for (let i = 0; i < 20; i++) {
      const [a, b] = higherLowerRound(rng, [48, 55, 60, 67, 72], 7);
      expect(Math.abs(a - b)).toBeGreaterThanOrEqual(7);
    }
  });

  it('makes copy tunes and checks answers as they are played', () => {
    const tune = copyRound(seeded(5), [60, 62, 64], 3);
    expect(tune).toHaveLength(3);
    expect(checkCopy([60, 62, 64], [60])).toBe('keep-going');
    expect(checkCopy([60, 62, 64], [60, 62, 64])).toBe('correct');
    expect(checkCopy([60, 62, 64], [60, 64])).toBe('wrong');
  });
});
