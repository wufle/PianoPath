import { describe, expect, it } from 'vitest';
import { buildSong, fingerFor, parsePart, songRange } from './song';

describe('parsePart', () => {
  it('reads notes, lengths and rests', () => {
    const notes = parsePart({ hand: 'R', notes: 'C D- | r E. F/ G---' }).notes;
    expect(notes.map((n) => [n.midi, n.start, n.dur])).toEqual([
      [60, 0, 1],
      [62, 1, 2],
      [64, 4, 1.5],
      [65, 5.5, 0.5],
      [67, 6, 4],
    ]);
  });

  it('handles octaves, accidentals and short dotted notes', () => {
    const notes = parsePart({ hand: 'R', notes: 'C5/. Bb3// F#' }).notes;
    expect(notes.map((n) => [n.midi, n.dur])).toEqual([
      [72, 0.75],
      [58, 0.25],
      [66, 1],
    ]);
    expect(notes.map((n) => !!n.flat)).toEqual([false, true, false]);
  });

  it('defaults the left hand to octave 3', () => {
    expect(parsePart({ hand: 'L', notes: 'C' }).notes[0]!.midi).toBe(48);
  });

  it('works out fingers from the hand position, with overrides', () => {
    const rh = parsePart({ hand: 'R', position: 'C4', notes: 'C E G A A@5' }).notes;
    expect(rh.map((n) => n.finger)).toEqual([1, 3, 5, undefined, 5]);
    const lh = parsePart({ hand: 'L', position: 'C3', notes: 'C D G' }).notes;
    expect(lh.map((n) => n.finger)).toEqual([5, 4, 1]);
  });

  it('reads chords joined with +', () => {
    const { notes, beats } = parsePart({ hand: 'R', position: 'C4', notes: 'C+E+G- B3@1+D+G@5 r' });
    expect(notes.map((n) => [n.midi, n.start, n.dur, n.finger])).toEqual([
      [60, 0, 2, 1],
      [64, 0, 2, 3],
      [67, 0, 2, 5],
      [59, 2, 1, 1],
      [62, 2, 1, 2],
      [67, 2, 1, 5],
    ]);
    expect(beats).toBe(4);
    expect(() => parsePart({ hand: 'R', notes: 'C-+E' })).toThrow();
    expect(() => parsePart({ hand: 'R', notes: 'C+r' })).toThrow();
  });

  it('rejects bad tokens', () => {
    expect(() => parsePart({ hand: 'R', notes: 'C H' })).toThrow(/Bad note "H"/);
  });
});

describe('fingerFor', () => {
  it('ignores black keys', () => {
    expect(fingerFor(61, 'R', 60)).toBeUndefined();
  });
});

describe('buildSong', () => {
  it('merges hands in time order', () => {
    const song = buildSong({
      id: 't',
      title: 'T',
      bpm: 60,
      parts: [
        { hand: 'R', notes: 'E D' },
        { hand: 'L', notes: 'C-' },
      ],
    });
    expect(song.notes.map((n) => [n.midi, n.start, n.hand])).toEqual([
      [48, 0, 'L'],
      [64, 0, 'R'],
      [62, 1, 'R'],
    ]);
    expect(song.notes.map((n) => n.id)).toEqual([0, 1, 2]);
    expect(song.length).toBe(2);
    expect(song.hands).toEqual(['L', 'R']);
  });

  it('keeps a rest at the end and rejects hands of different lengths', () => {
    expect(buildSong({ id: 'r', title: 'R', bpm: 60, parts: [{ hand: 'R', notes: 'C r' }] }).length).toBe(2);
    expect(() =>
      buildSong({
        id: 'x',
        title: 'X',
        bpm: 60,
        parts: [
          { hand: 'R', notes: 'C D' },
          { hand: 'L', notes: 'C' },
        ],
      }),
    ).toThrow(/different lengths/);
  });
});

describe('songRange', () => {
  it('starts on C and spans at least 16 semitones, ending on a white key', () => {
    expect(songRange({ low: 60, high: 67 })).toEqual({ low: 60, high: 76 });
    expect(songRange({ low: 55, high: 74 })).toEqual({ low: 48, high: 76 });
  });
});
