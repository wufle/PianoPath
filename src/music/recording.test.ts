import { describe, expect, it } from 'vitest';
import { Engine } from './engine';
import { NoteRecorder, guessBeat, onsetsOf, recordingToSong, suggestHand, type TakenNote } from './recording';

/** Mary Had a Little Lamb's first bars, as a child might play them: a little uneven, fingers lifting early. */
const MARY = [64, 62, 60, 62, 64, 64, 64];
const MARY_BEATS = [1, 1, 1, 1, 1, 1, 2];
function play(notes: number[], beats: number[], secPerBeat: number, start = 3.2, wobble = 0.04): TakenNote[] {
  const out: TakenNote[] = [];
  let t = start;
  notes.forEach((midi, i) => {
    const jitter = (i % 3 === 0 ? 1 : i % 3 === 1 ? -1 : 0.5) * wobble;
    const len = beats[i]! * secPerBeat;
    out.push({ midi, on: t + jitter, off: t + jitter + len * 0.8 });
    t += len;
  });
  return out;
}

describe('NoteRecorder', () => {
  it('pairs presses with releases and finishes held keys', () => {
    const r = new NoteRecorder();
    r.noteOn(60, 1);
    r.noteOn(64, 1.02);
    r.noteOff(60, 1.5);
    r.noteOff(62, 1.6); // never pressed: ignored
    expect(r.count).toBe(2);
    expect(r.firstOn).toBe(1);
    expect(r.finish(2)).toEqual([
      { midi: 60, on: 1, off: 1.5 },
      { midi: 64, on: 1.02, off: 2 },
    ]);
  });

  it('closes a key pressed again before it was let go', () => {
    const r = new NoteRecorder();
    r.noteOn(60, 0);
    r.noteOn(60, 0.5);
    expect(r.finish(1).map((n) => [n.on, n.off])).toEqual([
      [0, 0.5],
      [0.5, 1],
    ]);
  });
});

describe('guessBeat', () => {
  it('finds the beat of steady notes', () => {
    expect(guessBeat(onsetsOf(play(MARY, MARY_BEATS, 0.6)))).toBeCloseTo(0.6, 1);
  });

  it('counts notes struck together once', () => {
    const chords = [0, 0.01, 0.02, 0.8, 0.81, 1.6, 1.62, 2.4].map((on, i) => ({ midi: 60 + i, on, off: on + 0.5 }));
    expect(onsetsOf(chords)).toEqual([0, 0.8, 1.6, 2.4]);
    expect(guessBeat(onsetsOf(chords))).toBeCloseTo(0.8, 2);
  });

  it('keeps very fast or very slow playing to a sensible tempo', () => {
    expect(guessBeat([0, 0.2, 0.4, 0.6, 0.8])).toBeCloseTo(0.4, 2);
    expect(guessBeat([0, 2, 4, 6])).toBeCloseTo(1, 2);
    expect(guessBeat([5])).toBe(0.6);
  });
});

describe('recordingToSong', () => {
  it('writes down a tune played without the click', () => {
    const song = recordingToSong(play(MARY, MARY_BEATS, 0.6), { id: 'x', title: 'Little Lamb', hands: 'R' });
    expect(song.title).toBe('Little Lamb');
    expect(song.bpm).toBe(100);
    expect(song.notes.map((n) => n.midi)).toEqual(MARY);
    expect(song.notes.map((n) => n.start)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    // Fingers lifted a little early still read as full beats.
    expect(song.notes.map((n) => n.dur)).toEqual(MARY_BEATS);
    expect(song.hands).toEqual(['R']);
    expect(song.length).toBe(8);
  });

  it('keeps quick notes and long notes apart in a longer, uneven tune', () => {
    // Twinkle-ish: mostly beats, some half beats, a few long notes, ±50ms wobble, drifting a bit slower.
    const beats = [1, 1, 1, 1, 0.5, 0.5, 0.5, 0.5, 2, 1, 1, 1, 1, 1, 1, 2, 0.5, 0.5, 1, 1, 1, 4];
    const midis = beats.map((_, i) => 60 + (i % 8));
    const out: TakenNote[] = [];
    let t = 1;
    beats.forEach((b, i) => {
      const spb = 0.55 + i * 0.003;
      const wob = [0.05, -0.04, 0.02, -0.05, 0.03][i % 5]!;
      out.push({ midi: midis[i]!, on: t + wob, off: t + wob + b * spb * 0.7 });
      t += b * spb;
    });
    const song = recordingToSong(out, { id: 'x', title: 't', hands: 'R' });
    const expected: number[] = [];
    beats.reduce((at, b) => (expected.push(at), at + b), 0);
    expect(song.notes.map((n) => n.start)).toEqual(expected);
    expect(song.notes.map((n) => n.dur)).toEqual(beats);
  });

  it('uses the click for the beat and the bar', () => {
    // Click at 90 bpm, the first bar starts at 2.0s; the child waits one beat, then plays.
    const notes = play(MARY, MARY_BEATS, 60 / 90, 2 + 60 / 90, 0.03);
    const song = recordingToSong(notes, { id: 'x', title: '', hands: 'R', bpm: 90, zero: 2 });
    expect(song.title).toBe('My song');
    expect(song.bpm).toBe(90);
    expect(song.notes.map((n) => n.start)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('drops empty bars before the first note, and counts a slightly early note as on the beat', () => {
    const song = recordingToSong(
      [
        { midi: 60, on: 1.97, off: 2.9 },
        { midi: 62, on: 7, off: 7.9 },
      ],
      { id: 'x', title: 't', hands: 'R', bpm: 60, zero: 2 },
    );
    expect(song.notes.map((n) => n.start)).toEqual([0, 5]);
    const late = recordingToSong([{ midi: 60, on: 6.02, off: 6.9 }], {
      id: 'x',
      title: 't',
      hands: 'R',
      bpm: 60,
      zero: 2,
    });
    expect(late.notes[0]!.start).toBe(0);
  });

  it('splits both hands at middle C and keeps chords', () => {
    const notes: TakenNote[] = [
      { midi: 48, on: 0, off: 1.9 },
      { midi: 52, on: 0.01, off: 1.9 },
      { midi: 55, on: 0.02, off: 1.9 },
      { midi: 64, on: 0, off: 0.45 },
      { midi: 65, on: 0.5, off: 0.95 },
      { midi: 67, on: 1, off: 1.9 },
    ];
    expect(suggestHand(notes)).toBe('split');
    const song = recordingToSong(notes, { id: 'x', title: 't', hands: 'split' });
    expect(song.hands).toEqual(['L', 'R']);
    expect(song.notes.filter((n) => n.hand === 'L').map((n) => n.midi)).toEqual([48, 52, 55]);
    expect(song.notes.filter((n) => n.hand === 'R').map((n) => n.midi)).toEqual([64, 65, 67]);
  });

  it('suggests the right hand for a high tune', () => {
    expect(suggestHand(play(MARY, MARY_BEATS, 0.6))).toBe('R');
  });

  it('leaves out notes played during the count-in', () => {
    const song = recordingToSong(
      [
        { midi: 72, on: 0.5, off: 0.7 },
        { midi: 60, on: 2.01, off: 2.9 },
        { midi: 62, on: 3, off: 3.9 },
      ],
      { id: 'x', title: 't', hands: 'R', bpm: 60, zero: 2 },
    );
    expect(song.notes.map((n) => [n.midi, n.start])).toEqual([
      [60, 0],
      [62, 1],
    ]);
  });

  it('refuses an empty recording', () => {
    expect(() => recordingToSong([], { id: 'x', title: 't', hands: 'R' })).toThrow();
    expect(() =>
      recordingToSong([{ midi: 60, on: 0, off: 1 }], { id: 'x', title: 't', hands: 'R', bpm: 60, zero: 4 }),
    ).toThrow();
  });

  it('makes a song the play-along can finish', () => {
    const song = recordingToSong(play(MARY, MARY_BEATS, 0.6), { id: 'x', title: 't', hands: 'R' });
    const e = new Engine(song, { mode: 'wait', speed: 1, practice: 'R', leadIn: 0 });
    e.update(0);
    e.update(0.01);
    expect(e.targets().map((n) => n.midi)).toEqual([64]);
  });
});
