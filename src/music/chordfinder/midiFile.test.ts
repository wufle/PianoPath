import { describe, expect, it } from 'vitest';
import { parseMidi } from '../midiImport';
import { TICKS_PER_BEAT, vlq, writeMidiFile } from './midiFile';

const text = (b: Uint8Array, start: number, len: number) => String.fromCharCode(...b.slice(start, start + len));
const u32 = (b: Uint8Array, i: number) => ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;

describe('vlq', () => {
  it.each([
    [0, [0x00]],
    [0x7f, [0x7f]],
    [0x80, [0x81, 0x00]],
    [1920, [0x8f, 0x00]],
    [0x3fff, [0xff, 0x7f]],
    [0x200000, [0x81, 0x80, 0x80, 0x00]],
  ])('%i', (n, bytes) => expect(vlq(n)).toEqual(bytes));
});

describe('writeMidiFile', () => {
  const file = writeMidiFile([{ notes: [60, 64, 67] }, { notes: [55, 59, 62, 65] }], { bpm: 90 });

  it('has a valid header and one track whose length matches', () => {
    expect(text(file, 0, 4)).toBe('MThd');
    expect(u32(file, 4)).toBe(6);
    expect((file[12]! << 8) | file[13]!).toBe(TICKS_PER_BEAT);
    expect(text(file, 14, 4)).toBe('MTrk');
    expect(u32(file, 18)).toBe(file.length - 22);
  });

  it('writes the tempo', () => {
    const i = file.findIndex((b, j) => b === 0xff && file[j + 1] === 0x51);
    const us = (file[i + 3]! << 16) | (file[i + 4]! << 8) | file[i + 5]!;
    expect(us).toBe(Math.round(60_000_000 / 90));
  });

  it('pairs every note-on with a note-off', () => {
    const ons = [...file].filter((b, i) => b === 0x90 && i > 22).length;
    const offs = [...file].filter((b, i) => b === 0x80 && i > 22 && file[i - 1] !== 0xff).length;
    expect(ons).toBe(7);
    expect(offs).toBeGreaterThanOrEqual(7);
  });

  it('ends with end-of-track', () => {
    expect([...file.slice(-3)]).toEqual([0xff, 0x2f, 0x00]);
  });
});

describe('the name in the file', () => {
  it('keeps flats and sharps readable, and reads back', () => {
    const name = 'B♭ – F♯m';
    expect(parseMidi(writeMidiFile([{ notes: [60, 64, 67] }], { bpm: 90, name })).title).toBe('Bb ? F#m');
  });
});
