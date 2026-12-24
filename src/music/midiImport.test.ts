import { describe, expect, it } from 'vitest';
import { Engine } from './engine';
import { difficulty, midiToSong, parseMidi, suggestHands, type ParsedMidi } from './midiImport';

const PPQ = 480;
const u32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
function vlq(n: number): number[] {
  const bytes = [n & 0x7f];
  for (let v = n >> 7; v > 0; v >>= 7) bytes.unshift((v & 0x7f) | 0x80);
  return bytes;
}

type Ev = [delta: number, ...bytes: number[]];
function track(events: Ev[]): number[] {
  const data = events.flatMap(([d, ...b]) => [...vlq(d), ...b]);
  data.push(0, 0xff, 0x2f, 0);
  return [...ascii('MTrk'), ...u32(data.length), ...data];
}
function file(tracks: number[][], format = 1): Uint8Array {
  return new Uint8Array([
    ...ascii('MThd'),
    ...u32(6),
    0,
    format,
    0,
    tracks.length,
    (PPQ >> 8) & 0xff,
    PPQ & 0xff,
    ...tracks.flat(),
  ]);
}
const name = (s: string): Ev => [0, 0xff, 0x03, s.length, ...ascii(s)];
const tempo = (bpm: number): Ev => {
  const us = Math.round(60_000_000 / bpm);
  return [0, 0xff, 0x51, 3, (us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff];
};

describe('parseMidi', () => {
  it('reads notes, tempo, time signature and names', () => {
    const bytes = file([
      track([name('My Tune'), tempo(90), [0, 0xff, 0x58, 4, 3, 2, 24, 8]]),
      track([
        name('Melody'),
        [0, 0x90, 64, 80],
        [PPQ, 0x80, 64, 0],
        [0, 0x90, 62, 80],
        // Running status, note-on with velocity 0 as note-off.
        [PPQ / 2, 62, 0],
      ]),
    ]);
    const m = parseMidi(bytes);
    expect(m.title).toBe('My Tune');
    expect(m.bpm).toBe(90);
    expect(m.beatsPerBar).toBe(3);
    expect(m.parts).toHaveLength(1);
    expect(m.parts[0]!.name).toBe('Melody');
    expect(m.parts[0]!.notes).toEqual([
      { midi: 64, start: 0, dur: 1 },
      { midi: 62, start: 1, dur: 0.5 },
    ]);
  });

  it('splits a type-0 file by channel and ignores drums', () => {
    const bytes = file(
      [
        track([
          [0, 0x90, 72, 80],
          [0, 0x91, 48, 80],
          [0, 0x99, 36, 80],
          [PPQ, 0x80, 72, 0],
          [0, 0x81, 48, 0],
          [0, 0x89, 36, 0],
        ]),
      ],
      0,
    );
    const m = parseMidi(bytes);
    expect(m.parts.map((p) => p.channel)).toEqual([0, 1]);
    expect(suggestHands(m.parts)).toEqual({ '0:0': 'R', '0:1': 'L' });
  });

  it('rejects files that are not MIDI', () => {
    expect(() => parseMidi(new Uint8Array(ascii('hello world!')))).toThrow(/Not a MIDI file/);
  });
});

const sample: ParsedMidi = {
  title: 'T',
  bpm: 100,
  beatsPerBar: 4,
  parts: [
    {
      id: 'a',
      name: 'Piano',
      channel: 0,
      notes: [
        // Starts in bar 2 after a silent bar; a slightly early chord; a bass note.
        { midi: 64, start: 4.02, dur: 0.98 },
        { midi: 67, start: 4, dur: 1 },
        { midi: 48, start: 4, dur: 4 },
        { midi: 65, start: 5, dur: 2 },
        { midi: 62, start: 6, dur: 1 },
      ],
    },
  ],
};

describe('midiToSong', () => {
  it('splits hands at middle C, trims silence and snaps to the grid', () => {
    const song = midiToSong(sample, { id: 's', title: 'Song', hands: { a: 'split' }, simplify: false });
    expect(song.notes.map((n) => [n.midi, n.start, n.hand])).toEqual([
      [48, 0, 'L'],
      [64, 0, 'R'],
      [67, 0, 'R'],
      [65, 1, 'R'],
      [62, 2, 'R'],
    ]);
    expect(song.length).toBe(4);
    expect(song.hands).toEqual(['L', 'R']);
  });

  it('simplifies to one note at a time per hand', () => {
    const song = midiToSong(sample, { id: 's', title: 'Song', hands: { a: 'split' }, simplify: true });
    const right = song.notes.filter((n) => n.hand === 'R');
    expect(right.map((n) => [n.midi, n.dur])).toEqual([
      [67, 1],
      [65, 1], // cut short where the next note starts
      [62, 1],
    ]);
  });

  it('can be played through the engine', () => {
    const song = midiToSong(sample, { id: 's', title: 'Song', hands: { a: 'R' }, simplify: true });
    const e = new Engine(song, { mode: 'wait', speed: 1, practice: 'R', leadIn: 0 });
    e.update(0);
    e.update(0.01);
    expect(e.targets().map((n) => n.midi)).toEqual([67]);
    expect(difficulty(song)).toBe('Easy');
  });

  it('needs at least one part', () => {
    expect(() => midiToSong(sample, { id: 's', title: 'x', hands: { a: 'skip' }, simplify: true })).toThrow();
  });
});

describe('odd files', () => {
  /** One track holding just a name. */
  const named = (name: number[], division = 480) =>
    new Uint8Array([
      ...[0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, division >> 8, division & 0xff],
      ...[0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, name.length + 8],
      ...[0, 0xff, 0x03, name.length, ...name, 0, 0xff, 0x2f, 0],
    ]);
  it('reads names with accents, old and new style', () => {
    expect(parseMidi(named([...new TextEncoder().encode('Für Elise')])).title).toBe('Für Elise');
    expect(parseMidi(named([0x46, 0xfc, 0x72])).title).toBe('Für');
  });
  it('turns down a file without timing instead of making endless notes', () => {
    expect(() => parseMidi(named([0x41], 0))).toThrow(/timing/);
  });
});
