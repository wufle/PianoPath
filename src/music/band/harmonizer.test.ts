import { describe, expect, it } from 'vitest';
import { SONGS } from '../../content/songs';
import { detectKey, harmonize } from '../harmony';
import { chordName, parseRoman, type Chord } from './chords';
import { Harmonizer, noteFit } from './harmonizer';
import { HARMONY_STYLES } from './harmonyStyles';
import { followChords, scoreChords, tuneOf, type Change, type Played } from './simulate';

const C: Chord = { root: 0, quality: 'maj' };

describe('noteFit', () => {
  it('likes chord notes and dislikes semitone clashes', () => {
    expect(noteFit(C, 60)).toBeGreaterThanOrEqual(1);
    expect(noteFit(C, 64)).toBeGreaterThan(0.9);
    expect(noteFit(C, 65)).toBeLessThanOrEqual(-0.9); // F against E
    expect(noteFit(C, 62)).toBeGreaterThan(0); // D: a gentle colour
    expect(noteFit({ root: 9, quality: 'min' }, 67)).toBeGreaterThan(0); // G over A minor
  });

  it('lets blue notes sit on major chords in the blues', () => {
    expect(noteFit(C, 63, true)).toBeGreaterThan(0);
    expect(noteFit(C, 63)).toBeLessThan(-0.5);
  });
});

/** Play notes (beats) into a harmonizer, deciding every half bar and revising every 16th, like the band. */
function run(notes: Played[], beats: number, style = HARMONY_STYLES.pop): Change[] {
  return followChords(notes, 100, { style }).filter((c) => c.beat < beats);
}

const chordAt = (changes: Change[], beat: number) => {
  let c: Change | undefined;
  for (const x of changes) if (x.beat <= beat) c = x;
  return c?.chord ? chordName(c.chord) : null;
};

describe('Harmonizer: following', () => {
  it('plays an open chord on the first note until it knows the key, white keys meaning C major', () => {
    const changes = run([{ midi: 61, start: 0, dur: 2 }], 2);
    expect(changes[0]!.chord).toEqual({ root: 1, quality: '5' });
    const white = run([{ midi: 64, start: 0, dur: 2 }], 2);
    expect(chordAt(white, 0)).toBe('C');
  });

  it('follows a chord from the left hand straight away', () => {
    const notes: Played[] = [
      { midi: 72, start: 0, dur: 1 },
      { midi: 74, start: 1, dur: 1 },
      // Left hand: a G chord in the middle of the bar.
      { midi: 43, start: 1, dur: 3 },
      { midi: 47, start: 1, dur: 3 },
      { midi: 50, start: 1, dur: 3 },
      { midi: 71, start: 2, dur: 2 },
    ];
    const changes = run(notes, 4);
    expect(chordAt(changes, 1.5)).toBe('G');
    const toG = changes.find((c) => c.chord && chordName(c.chord) === 'G')!;
    expect(toG.decision?.reason).toBe('chords');
    expect(toG.beat).toBeLessThanOrEqual(1.5);
  });

  it('a single low note is a bass note only while the right hand is busy too', () => {
    // A tune played low with one hand: still the tune.
    const low: Played[] = [48, 50, 52, 53, 55, 53, 52, 50].map((midi, i) => ({ midi, start: i, dur: 1 }));
    expect(run(low, 8).every((c) => c.decision?.reason !== 'chords')).toBe(true);
  });

  it('changes chord part-way through when a held note clashes', () => {
    // Bars of C, then a long F (clashes with E in C major) at the start of bar 3.
    const notes: Played[] = [
      ...[60, 64, 67, 64, 60, 64, 67, 72].map((midi, i) => ({ midi, start: i, dur: 1 })),
      { midi: 65, start: 8, dur: 4 },
    ];
    const changes = run(notes, 12);
    const at = chordAt(changes, 9.5);
    expect(['F', 'Dm']).toContain(at);
  });

  it("doesn't jump about on a noodling tune", () => {
    // Random notes from C major pentatonic, two per beat, for 16 bars.
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const scale = [60, 62, 64, 67, 69, 72];
    const notes = Array.from({ length: 128 }, (_, i) => ({
      midi: scale[Math.floor(rnd() * scale.length)]!,
      start: i / 2,
      dur: 0.5,
    }));
    const score = scoreChords(notes, run(notes, 64));
    expect(score.changes).toBeLessThan(1.6);
  });

  it('picks the chords itself in "band picks" mode', () => {
    const notes = [60, 64, 67, 72].map((midi, i) => ({ midi, start: i, dur: 1 }));
    const changes = followChords(notes, 100, { mode: 'band' });
    expect(changes[0]!.decision?.reason).toBe('pattern');
  });

  it('can be reset', () => {
    const h = new Harmonizer();
    h.noteOn(64, 90, 0, 0);
    h.decide(0, 0, 0);
    h.reset();
    expect(h.current.chord).toBeNull();
  });
});

// ---------------------------------------------------------------- the songs from the course

/** Songs in 4/4 (or 2/4) with no upbeat: what a child might play while the band follows. */
const songs = Object.values(SONGS).filter((s) => (s.beatsPerBar === 4 || s.beatsPerBar === 2) && s.pickup === 0);

function fixedLoop(song: (typeof songs)[number], length: number): Change[] {
  const key = song.key ?? detectKey(song);
  const prog = key.minor ? ['i', 'bVI', 'bIII', 'bVII'] : ['I', 'V', 'vi', 'IV'];
  return Array.from({ length: Math.ceil(length / 4) }, (_, bar) => ({
    beat: bar * 4,
    chord: parseRoman(prog[bar % 4]!, key),
  }));
}

function benchmark() {
  const rows = songs.map((song) => {
    const tune = tuneOf(song.notes);
    const length = Math.max(...tune.map((n) => n.start + n.dur));
    const key = song.key ?? detectKey(song);
    const first = Math.min(...song.notes.map((n) => n.start));
    const oracle: Change[] = harmonize(song, key).map((c) => ({
      beat: c.start - first,
      chord: { root: c.root, quality: c.minor ? 'min' : 'maj' },
    }));
    return {
      id: song.id,
      follow: scoreChords(tune, followChords(tune, song.bpm)),
      fixed: scoreChords(tune, fixedLoop(song, length)),
      drone: scoreChords(tune, [{ beat: 0, chord: parseRoman(key.minor ? 'i' : 'I', key) }]),
      oracle: scoreChords(tune, oracle),
    };
  });
  const mean = (k: 'follow' | 'fixed' | 'drone' | 'oracle', m: 'outside' | 'clash' | 'changes') =>
    rows.reduce((s, r) => s + r[k][m], 0) / rows.length;
  return { rows, mean };
}

describe('following the course songs', () => {
  const { rows, mean } = benchmark();
  const table = (['follow', 'oracle', 'fixed', 'drone'] as const).map(
    (k) =>
      `${k.padEnd(7)} outside ${(mean(k, 'outside') * 100).toFixed(1)}%  clash ${(mean(k, 'clash') * 100).toFixed(1)}%  changes/bar ${mean(k, 'changes').toFixed(2)}`,
  );
  console.log(`${rows.length} songs\n${table.join('\n')}`);
  if (process.env.BENCH_ROWS)
    for (const r of rows)
      console.log(
        `${r.id.padEnd(20)} follow ${(r.follow.clash * 100).toFixed(0).padStart(3)}% oracle ${(r.oracle.clash * 100).toFixed(0).padStart(3)}% fixed ${(r.fixed.clash * 100).toFixed(0).padStart(3)}%`,
      );

  // The band can't hear a bar before it's played, so it carries the old chord a
  // moment into each bar; a fixed loop is simply wrong more often.
  it('fits the tune far better than a fixed chord loop (the old jam)', () => {
    expect(mean('follow', 'outside')).toBeLessThan(mean('fixed', 'outside') * 0.7);
    expect(mean('follow', 'clash')).toBeLessThan(mean('fixed', 'clash') * 0.85);
  });

  it('comes close to chords chosen knowing the whole tune', () => {
    expect(mean('follow', 'clash')).toBeLessThan(mean('oracle', 'clash') + 0.03);
    expect(mean('follow', 'outside')).toBeLessThan(mean('oracle', 'outside') + 0.1);
  });

  it('moves the chords, unlike a drone, without jumping about', () => {
    expect(mean('follow', 'changes')).toBeGreaterThan(0.3);
    expect(mean('follow', 'changes')).toBeLessThan(1.2);
  });

  it('harmonizes the songs everyone knows the way a pianist would', () => {
    const bars = (id: string) => {
      const song = SONGS[id]!;
      const changes = followChords(tuneOf(song.notes), song.bpm);
      return (n: number) => chordAt(changes, n * 4 + 1);
    };
    const mary = bars('mary');
    expect([0, 1, 2, 3].map(mary)).toEqual(['C', 'C', 'G', 'C']);
    const twinkle = bars('twinkle');
    expect([0, 1, 2, 3].map(twinkle)).toEqual(['C', 'F', 'F', 'G']);
  });
});
