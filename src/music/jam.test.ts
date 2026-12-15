import { describe, expect, it } from 'vitest';
import {
  GENRES,
  INSTRUMENTS,
  KeyFollower,
  KeyTracker,
  FILLS,
  chordName,
  getGenre,
  jamKeyName,
  parseRoman,
  progressionChord,
  recognizeChord,
  safeNotes,
  sectionLength,
  steps,
  swungOffset,
  variants,
} from './jam';

const C = { tonic: 0, minor: false };
const Am = { tonic: 9, minor: true };

/** Play a melody, one note per half second. */
function play(tracker: KeyTracker, midis: number[], start = 0, gap = 0.5): number {
  let t = start;
  for (const m of midis) {
    tracker.noteOn(m, t);
    tracker.noteOff(m, t + gap * 0.9);
    t += gap;
  }
  return t;
}

describe('roman numerals', () => {
  it('builds chords in a key', () => {
    expect(chordName(parseRoman('V7', C))).toBe('G7');
    expect(chordName(parseRoman('vi', C))).toBe('Am');
    expect(chordName(parseRoman('bVII', Am), Am)).toBe('G');
    expect(chordName(parseRoman('iiø', C))).toBe('Dm7♭5');
    expect(chordName(parseRoman('Imaj7', { tonic: 5, minor: false }), { tonic: 5, minor: false })).toBe('Fmaj7');
    expect(chordName(parseRoman('ii7', C))).toBe('Dm7');
  });

  it('spells flat keys with flats', () => {
    const F = { tonic: 5, minor: false };
    expect(chordName(parseRoman('IV', F), F)).toBe('B♭');
    expect(jamKeyName({ tonic: 10, minor: false })).toBe('B♭ major');
    expect(jamKeyName({ tonic: 6, minor: false })).toBe('F♯ major');
  });

  it('every genre progression parses in every key', () => {
    for (const g of GENRES)
      for (let tonic = 0; tonic < 12; tonic++)
        for (const minor of [false, true]) {
          const key = { tonic, minor };
          const len = sectionLength(g, key, 0);
          expect(len).toBeGreaterThanOrEqual(8);
          for (let bar = 0; bar < len; bar++) expect(() => progressionChord(g, key, 0, bar, 0)).not.toThrow();
        }
  });

  it('splits a bar with two chords', () => {
    const jazz = getGenre('jazz');
    // Minor jazz, second progression, bar 3: "iiø V7".
    expect(chordName(progressionChord(jazz, Am, 1, 2, 0))).toBe('Bm7♭5');
    expect(chordName(progressionChord(jazz, Am, 1, 2, 8))).toBe('E7');
  });
});

describe('listening for the key', () => {
  it('needs a few notes first', () => {
    const k = new KeyTracker();
    play(k, [60, 62]);
    expect(k.guess(1)).toBeNull();
  });

  it('hears C major from a C major tune', () => {
    const k = new KeyTracker();
    // Twinkle Twinkle.
    const t = play(k, [60, 60, 67, 67, 69, 69, 67, 65, 65, 64, 64, 62, 62, 60]);
    expect(k.guess(t)?.key).toEqual(C);
  });

  it('hears G major when F♯ is used', () => {
    const k = new KeyTracker();
    const t = play(k, [67, 69, 71, 72, 74, 76, 78, 79, 74, 71, 67, 62, 67]);
    expect(k.guess(t)?.key).toEqual({ tonic: 7, minor: false });
  });

  it('hears A minor when the tune leans on A and E', () => {
    const k = new KeyTracker();
    const t = play(k, [57, 60, 64, 69, 67, 64, 62, 60, 59, 57, 64, 57, 45, 57]);
    expect(k.guess(t)?.key).toEqual(Am);
  });

  it('one repeated note becomes the home note', () => {
    const k = new KeyTracker();
    const t = play(k, [62, 62, 62, 62, 62]);
    expect(k.guess(t)?.key).toEqual({ tonic: 2, minor: false });
    expect(k.guess(t, true)?.key).toEqual({ tonic: 2, minor: true });
  });

  it('old notes fade, so a new key takes over', () => {
    const k = new KeyTracker(8);
    let t = play(k, [60, 64, 67, 72, 67, 64, 60, 62, 65, 69, 67, 60]);
    expect(k.guess(t)?.key).toEqual(C);
    // A long while in E major.
    for (let i = 0; i < 4; i++) t = play(k, [64, 68, 71, 76, 73, 71, 68, 66, 64, 63, 64], t);
    expect(k.guess(t)?.key).toEqual({ tonic: 4, minor: false });
  });

  it('the follower waits for a clear, repeated change', () => {
    const f = new KeyFollower();
    const k = new KeyTracker(8);
    let t = play(k, [60, 64, 67, 72, 67, 64, 60]);
    expect(f.update(k.guess(t))).toEqual(C);
    expect(f.update(k.guess(t))).toBeNull(); // same key: no change
    for (let i = 0; i < 4; i++) t = play(k, [64, 68, 71, 76, 73, 71, 68, 66, 64], t);
    expect(f.update(k.guess(t))).toBeNull(); // first vote
    expect(f.update(k.guess(t))).toEqual({ tonic: 4, minor: false });
    expect(f.key).toEqual({ tonic: 4, minor: false });
  });
});

describe('left-hand chords', () => {
  const name = (midis: number[], key = C) => {
    const c = recognizeChord(midis, key);
    return c && chordName(c);
  };

  it('knows triads and their inversions', () => {
    expect(name([48, 52, 55])).toBe('C');
    expect(name([52, 55, 60])).toBe('C');
    expect(name([45, 48, 52])).toBe('Am');
    expect(name([43, 47, 50, 53])).toBe('G7');
  });

  it('one note gives the key’s chord on that note', () => {
    expect(name([50])).toBe('Dm');
    expect(name([53])).toBe('F');
    expect(name([45])).toBe('Am');
    expect(name([50], Am)).toBe('Dm');
    expect(name([52], Am)).toBe('E');
    expect(recognizeChord([50], null)).toEqual({ root: 2, quality: 'maj' });
  });

  it('a bare fifth follows the key', () => {
    expect(name([50, 57])).toBe('Dm');
    expect(name([43, 50])).toBe('G');
  });

  it('two notes a third apart: lowest is the root', () => {
    expect(name([48, 52])).toBe('C');
    expect(name([45, 48])).toBe('Am');
  });

  it('nothing held, no chord', () => {
    expect(recognizeChord([], C)).toBeNull();
  });
});

describe('timing and scales', () => {
  it('swing pushes off-beats later', () => {
    const blues = getGenre('blues');
    expect(swungOffset(blues, 0)).toBe(0);
    expect(swungOffset(blues, 2)).toBeCloseTo(1 / 6);
    expect(swungOffset(getGenre('rock'), 2)).toBe(0);
  });

  it('safe notes are the five-note scale', () => {
    expect(safeNotes(C, 'pop')).toEqual([0, 2, 4, 7, 9]);
    expect(safeNotes(Am, 'blues')).toEqual([9, 0, 2, 4, 7, 3]);
  });

  it('every pattern is a whole number of bars', () => {
    for (const g of GENRES) {
      for (const lines of Object.values(g.drums))
        for (const p of Object.values(lines)) expect(steps(p).length % 16).toBe(0);
      for (const i of INSTRUMENTS.filter((x) => x !== 'drums') as ('bass' | 'guitar' | 'keys' | 'strings')[])
        for (const p of variants(g[i].pattern)) expect(p.length % 16).toBe(0);
    }
    for (const list of Object.values(FILLS))
      for (const f of list) for (const p of Object.values(f)) expect(steps(p).length).toBe(16);
  });
});

describe('jam settings', () => {
  it('checks saved settings', async () => {
    const { DEFAULT_JAM, isJamSettings, tempoFor } = await import('./jam');
    expect(isJamSettings(DEFAULT_JAM)).toBe(true);
    expect(isJamSettings({ ...DEFAULT_JAM, genre: 'polka' })).toBe(false);
    expect(isJamSettings({ ...DEFAULT_JAM, tempos: { rock: 999 } })).toBe(false);
    expect(isJamSettings({ ...DEFAULT_JAM, parts: { drums: { on: true, volume: 1 } } })).toBe(false);
    expect(isJamSettings({ ...DEFAULT_JAM, leader: 'learn', me: 0.5, duck: false })).toBe(true);
    expect(isJamSettings({ ...DEFAULT_JAM, leader: 'boss' })).toBe(false);
    expect(isJamSettings({ ...DEFAULT_JAM, me: 3 })).toBe(false);
    expect(isJamSettings({ ...DEFAULT_JAM, venue: 'stadium', venueVolume: 0.4 })).toBe(true);
    expect(isJamSettings({ ...DEFAULT_JAM, venue: null })).toBe(true);
    expect(isJamSettings({ ...DEFAULT_JAM, venue: 'moon' })).toBe(false);
    const fancyDrums = { ...DEFAULT_JAM.parts, drums: { on: true, volume: 1, flair: 2 } };
    expect(isJamSettings({ ...DEFAULT_JAM, parts: fancyDrums })).toBe(true);
    expect(isJamSettings({ ...DEFAULT_JAM, parts: { ...fancyDrums, drums: { on: true, volume: 1, flair: 5 } } })).toBe(
      false,
    );
    expect(tempoFor(DEFAULT_JAM)).toBe(100);
    expect(tempoFor({ ...DEFAULT_JAM, genre: 'rock', tempos: { rock: 140 } })).toBe(140);
  });
});

describe('the band coming in', () => {
  it('drums first, then the bass, then everyone else', async () => {
    const { playingParts, REST_JOIN_AFTER } = await import('./jam');
    const on = ['drums', 'bass', 'guitar', 'keys'] as const;
    expect([...playingParts(on, null, 3)]).toEqual(['drums']);
    expect([...playingParts(on, 4, 4)]).toEqual(['drums', 'bass']);
    expect([...playingParts(on, 4, 4 + REST_JOIN_AFTER)]).toEqual(['drums', 'bass', 'guitar', 'keys']);
    // Only what's switched on plays.
    expect([...playingParts(['guitar'], 0, 10)]).toEqual(['guitar']);
  });
});

describe('the chord chart', () => {
  it('follows one chord per bar and wraps round to the start', async () => {
    const { chartPosition } = await import('./jam');
    const bars = [1, 1, 1, 1];
    expect(chartPosition(bars, 0, 0)).toEqual({ cell: 0, next: 1, start: 0, len: 16 });
    expect(chartPosition(bars, 2, 9)).toMatchObject({ cell: 2, next: 3 });
    expect(chartPosition(bars, 3, 15)).toMatchObject({ cell: 3, next: 0 });
    // Bar 5 of an 8-bar section with a 4-bar pattern is the pattern's first bar again.
    expect(chartPosition(bars, 4, 0)).toMatchObject({ cell: 0, next: 1 });
  });

  it('splits bars with two chords at the half', async () => {
    const { chartPosition } = await import('./jam');
    const bars = [1, 2, 1];
    expect(chartPosition(bars, 1, 0)).toEqual({ cell: 1, next: 2, start: 0, len: 8 });
    expect(chartPosition(bars, 1, 8)).toEqual({ cell: 2, next: 3, start: 8, len: 8 });
    expect(chartPosition(bars, 2, 4)).toMatchObject({ cell: 3, next: 0 });
  });

  it('bounces off the end when a new pattern comes next', async () => {
    const { chartPosition } = await import('./jam');
    expect(chartPosition([1, 1], 1, 3, true)).toMatchObject({ cell: 1, next: -1 });
    // Only on the very last chord.
    expect(chartPosition([1, 1], 0, 3, true)).toMatchObject({ cell: 0, next: 1 });
  });
});

describe('tap tempo', () => {
  it('measures the speed of the last few taps', async () => {
    const { tapTempo } = await import('./jam');
    expect(tapTempo([])).toBeNull();
    expect(tapTempo([1])).toBeNull();
    expect(tapTempo([1, 1.5])).toBe(120);
    expect(tapTempo([0, 0.6, 1.2, 1.8])).toBe(100);
    // Only the last five taps count, so it follows a change of speed.
    expect(tapTempo([0, 1, 2, 3, 3.5, 4, 4.5, 5, 5.5])).toBe(120);
  });

  it('starts again after a pause, and stays in range', async () => {
    const { tapTempo, MAX_TEMPO, MIN_TEMPO } = await import('./jam');
    expect(tapTempo([0, 0.5, 10])).toBeNull();
    expect(tapTempo([0, 0.5, 10, 10.75])).toBe(80);
    expect(tapTempo([0, 0.1])).toBe(MAX_TEMPO);
    expect(tapTempo([0, 1.9])).toBe(MIN_TEMPO);
  });
});
