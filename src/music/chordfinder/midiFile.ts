/** Writes a progression as a type-0 Standard MIDI File, one chord per bar. */

export const TICKS_PER_BEAT = 480;

export interface MidiChord {
  notes: readonly number[];
}

export interface MidiFileOptions {
  bpm: number;
  beatsPerChord?: number;
  velocity?: number;
  name?: string;
}

/** Variable-length quantity, as used for MIDI delta times. */
export function vlq(n: number): number[] {
  if (n < 0) throw new Error('negative delta');
  const bytes = [n & 0x7f];
  let v = n >> 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

const u32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const u16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
/** Plain letters only, which every program reads: ♯ and ♭ become # and b, anything else a question mark. */
const ascii = (s: string) =>
  [...s.replace(/♯/g, '#').replace(/♭/g, 'b')].map((c) => (c.charCodeAt(0) < 0x80 ? c.charCodeAt(0) : 0x3f));

export function writeMidiFile(chords: readonly MidiChord[], opts: MidiFileOptions): Uint8Array {
  const { bpm, beatsPerChord = 4, velocity = 80, name = 'ChordFinder progression' } = opts;
  const track: number[] = [];
  const usPerBeat = Math.round(60_000_000 / bpm);

  const title = ascii(name);
  track.push(0, 0xff, 0x03, ...vlq(title.length), ...title);
  track.push(0, 0xff, 0x51, 0x03, (usPerBeat >> 16) & 0xff, (usPerBeat >> 8) & 0xff, usPerBeat & 0xff);
  track.push(0, 0xff, 0x58, 0x04, 4, 2, 24, 8); // 4/4

  const length = beatsPerChord * TICKS_PER_BEAT;
  for (const chord of chords) {
    const notes = [...new Set(chord.notes)].filter((n) => n >= 0 && n <= 127);
    if (notes.length === 0) {
      // A rest: carry the gap into the next event via an empty marker.
      track.push(...vlq(length), 0xff, 0x06, 0);
      continue;
    }
    notes.forEach((n) => track.push(0, 0x90, n, velocity));
    notes.forEach((n, i) => track.push(...vlq(i === 0 ? length : 0), 0x80, n, 0));
  }
  track.push(0, 0xff, 0x2f, 0x00);

  return new Uint8Array([
    ...ascii('MThd'),
    ...u32(6),
    ...u16(0), // format 0
    ...u16(1), // one track
    ...u16(TICKS_PER_BEAT),
    ...ascii('MTrk'),
    ...u32(track.length),
    ...track,
  ]);
}
