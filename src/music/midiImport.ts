/**
 * Reads Standard MIDI Files (.mid) so families can add songs they own, such as
 * sheet-music purchases that come with a MIDI download, and turns them into
 * play-along songs.
 */
import { isBlack, noteNameWithOctave } from './notes';
import type { Hand, Song, SongNote } from './song';

export interface MidiNote {
  midi: number;
  /** Beats from the start of the file. */
  start: number;
  dur: number;
}

/** One instrument line: a track/channel pair with notes. */
export interface MidiPart {
  id: string;
  name: string;
  channel: number;
  notes: MidiNote[];
}

export interface ParsedMidi {
  title: string;
  bpm: number;
  beatsPerBar: number;
  parts: MidiPart[];
}

class Reader {
  pos = 0;
  constructor(private bytes: Uint8Array) {}
  get done() {
    return this.pos >= this.bytes.length;
  }
  u8(): number {
    if (this.pos >= this.bytes.length) throw new Error('Unexpected end of file');
    return this.bytes[this.pos++]!;
  }
  u16(): number {
    return (this.u8() << 8) | this.u8();
  }
  u32(): number {
    return ((this.u8() << 24) | (this.u8() << 16) | (this.u8() << 8) | this.u8()) >>> 0;
  }
  vlq(): number {
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const b = this.u8();
      n = (n << 7) | (b & 0x7f);
      if (!(b & 0x80)) return n;
    }
    throw new Error('Bad variable-length number');
  }
  text(len: number): string {
    const raw = Uint8Array.from({ length: Math.min(len, this.bytes.length - this.pos) }, () => this.u8());
    if (raw.length < len) throw new Error('Unexpected end of file');
    // Newer files write names as UTF-8, older ones in Latin letters.
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(raw);
    } catch {
      return new TextDecoder('windows-1252').decode(raw);
    }
  }
  skip(len: number) {
    this.pos += len;
  }
}

/** General MIDI channel 10 is drums: never melody. */
const DRUM_CHANNEL = 9;

export function parseMidi(bytes: Uint8Array): ParsedMidi {
  const r = new Reader(bytes);
  if (r.text(4) !== 'MThd') throw new Error('Not a MIDI file');
  const headerLen = r.u32();
  r.u16(); // format
  const trackCount = r.u16();
  const division = r.u16();
  r.skip(headerLen - 6);
  if (division & 0x8000) throw new Error('This MIDI file uses SMPTE timing, which isn’t supported');
  if (division === 0) throw new Error('This MIDI file has no timing in it');
  const ppq = division;

  let bpm: number | null = null;
  let beatsPerBar: number | null = null;
  let title = '';
  const parts = new Map<string, MidiPart>();

  for (let t = 0; t < trackCount && !r.done; t++) {
    const id = r.text(4);
    const len = r.u32();
    const end = r.pos + len;
    if (id !== 'MTrk') {
      r.skip(len);
      continue;
    }
    let tick = 0;
    let status = 0;
    let trackName = '';
    const open = new Map<number, number[]>(); // (channel<<8|note) → start ticks
    const trackNotes = new Map<number, MidiNote[]>(); // channel → notes

    const noteOff = (ch: number, note: number) => {
      const starts = open.get((ch << 8) | note);
      const start = starts?.shift();
      if (start === undefined) return;
      const list = trackNotes.get(ch) ?? [];
      list.push({ midi: note, start: start / ppq, dur: Math.max(1, tick - start) / ppq });
      trackNotes.set(ch, list);
    };

    while (r.pos < end) {
      tick += r.vlq();
      let b = r.u8();
      if (b === 0xff) {
        const type = r.u8();
        const l = r.vlq();
        if (type === 0x03 || type === 0x01) {
          const s = r.text(l).trim();
          if (type === 0x03 && !trackName) trackName = s;
        } else if (type === 0x51 && l === 3) {
          const us = (r.u8() << 16) | (r.u8() << 8) | r.u8();
          if (bpm === null && us > 0) bpm = Math.round(60_000_000 / us);
        } else if (type === 0x58 && l >= 2) {
          const num = r.u8();
          const den = 2 ** r.u8();
          r.skip(l - 2);
          if (beatsPerBar === null) beatsPerBar = Math.max(1, Math.round((num * 4) / den));
        } else r.skip(l);
        continue;
      }
      if (b === 0xf0 || b === 0xf7) {
        r.skip(r.vlq());
        continue;
      }
      if (b & 0x80) status = b;
      else {
        // Running status: this byte is the first data byte.
        r.pos--;
        b = status;
      }
      const kind = status & 0xf0;
      const ch = status & 0x0f;
      if (kind === 0x90 || kind === 0x80) {
        const note = r.u8();
        const vel = r.u8();
        if (kind === 0x90 && vel > 0) {
          const key = (ch << 8) | note;
          const starts = open.get(key) ?? [];
          starts.push(tick);
          open.set(key, starts);
        } else noteOff(ch, note);
      } else if (kind === 0xc0 || kind === 0xd0) r.skip(1);
      else if (kind === 0xa0 || kind === 0xb0 || kind === 0xe0) r.skip(2);
      else throw new Error('Unreadable MIDI data');
    }
    r.pos = end;
    if (!title && trackName && t === 0) title = trackName;

    for (const [ch, notes] of trackNotes) {
      if (ch === DRUM_CHANNEL || notes.length === 0) continue;
      const partId = `${t}:${ch}`;
      parts.set(partId, {
        id: partId,
        name: trackName || `Track ${t + 1}`,
        channel: ch,
        notes: notes.sort((a, b) => a.start - b.start || a.midi - b.midi),
      });
    }
  }

  // Name parts that share a track name apart.
  const list = [...parts.values()];
  for (const p of list)
    if (list.filter((q) => q.name === p.name).length > 1) p.name = `${p.name} (channel ${p.channel + 1})`;

  return { title, bpm: bpm ?? 120, beatsPerBar: beatsPerBar ?? 4, parts: list };
}

export type HandChoice = Hand | 'split' | 'skip';

/** Sensible starting choice of hand for each part. */
export function suggestHands(parts: MidiPart[]): Record<string, HandChoice> {
  const avg = (p: MidiPart) => p.notes.reduce((s, n) => s + n.midi, 0) / p.notes.length;
  const out: Record<string, HandChoice> = {};
  if (parts.length === 1) {
    const p = parts[0]!;
    out[p.id] = Math.min(...p.notes.map((n) => n.midi)) >= 55 ? 'R' : 'split';
    return out;
  }
  const byPitch = [...parts].sort((a, b) => avg(b) - avg(a));
  byPitch.forEach((p, i) => (out[p.id] = i === 0 ? 'R' : i === byPitch.length - 1 ? 'L' : 'skip'));
  return out;
}

export function describeRange(notes: readonly MidiNote[]): string {
  if (notes.length === 0) return '';
  const lo = Math.min(...notes.map((n) => n.midi));
  const hi = Math.max(...notes.map((n) => n.midi));
  return `${noteNameWithOctave(lo)}–${noteNameWithOctave(hi)}`;
}

export interface ConvertOptions {
  id: string;
  title: string;
  hands: Record<string, HandChoice>;
  /** One note at a time per hand: top note for the right, bottom note for the left. */
  simplify: boolean;
  bpm?: number;
}

/** Notes below this go to the left hand when a part is split. */
const SPLIT_POINT = 60;
/** Snap to sixteenth notes so slightly loose playing in a MIDI file reads cleanly. */
const GRID = 0.25;
const snap = (x: number) => Math.round(x / GRID) * GRID;

export function midiToSong(m: ParsedMidi, opts: ConvertOptions): Song {
  const picked: Omit<SongNote, 'id'>[] = [];
  for (const part of m.parts) {
    const choice = opts.hands[part.id] ?? 'skip';
    if (choice === 'skip') continue;
    for (const n of part.notes) {
      const hand: Hand = choice === 'split' ? (n.midi >= SPLIT_POINT ? 'R' : 'L') : choice;
      picked.push({ midi: n.midi, start: snap(n.start), dur: Math.max(GRID, snap(n.dur)), hand });
    }
  }
  if (picked.length === 0) throw new Error('Pick at least one part to play');

  // Remove duplicates (same key, same time), and simplify chords if asked.
  const groups = new Map<string, Omit<SongNote, 'id'>[]>();
  for (const n of picked) {
    const key = `${n.hand}@${n.start}`;
    const g = groups.get(key) ?? [];
    if (!g.some((x) => x.midi === n.midi)) g.push(n);
    groups.set(key, g);
  }
  let notes = [...groups.values()].flatMap((g) => {
    if (!opts.simplify || g.length === 1) return g;
    const pick = g.reduce((a, b) => (g[0]!.hand === 'R' ? (b.midi > a.midi ? b : a) : b.midi < a.midi ? b : a));
    return [pick];
  });

  // Simplified hands play one note at a time: cut each note off where the next begins.
  if (opts.simplify) {
    for (const hand of ['L', 'R'] as const) {
      const line = notes.filter((n) => n.hand === hand).sort((a, b) => a.start - b.start);
      line.forEach((n, i) => {
        const next = line[i + 1];
        if (next && n.start + n.dur > next.start) n.dur = Math.max(GRID, next.start - n.start);
      });
    }
  }

  // Drop leading silence, keeping bar lines where they were.
  const bar = m.beatsPerBar;
  const first = Math.min(...notes.map((n) => n.start));
  const shift = Math.floor(first / bar) * bar;
  notes = notes.map((n) => ({ ...n, start: n.start - shift }));

  const sorted = notes.sort((a, b) => a.start - b.start || a.midi - b.midi).map((n, id) => ({ ...n, id }));
  const end = Math.max(...sorted.map((n) => n.start + n.dur));
  return {
    id: opts.id,
    title: opts.title.trim() || 'My song',
    bpm: Math.max(30, Math.min(240, opts.bpm ?? m.bpm)),
    beatsPerBar: bar,
    pickup: 0,
    notes: sorted,
    length: Math.ceil(end / bar - 1e-9) * bar,
    hands: [...new Set(sorted.map((n) => n.hand))].sort() as Hand[],
    low: Math.min(...sorted.map((n) => n.midi)),
    high: Math.max(...sorted.map((n) => n.midi)),
  };
}

/** Rough difficulty for the song list. */
export function difficulty(song: Song): 'Easy' | 'Medium' | 'Hard' {
  const perBeat = song.notes.length / Math.max(1, song.length);
  const blacks = song.notes.filter((n) => isBlack(n.midi)).length / song.notes.length;
  const span = song.high - song.low;
  // Notes per beat, black keys, two hands, and leaps beyond an octave all add difficulty.
  const score = perBeat * 0.8 + blacks * 2 + (song.hands.length > 1 ? 0.6 : 0) + Math.max(0, span - 12) / 24;
  return score < 1.8 ? 'Easy' : score < 3 ? 'Medium' : 'Hard';
}

/** Basic shape check for songs loaded back from storage. */
export function isSong(v: unknown): v is Song {
  const s = v as Song;
  return (
    typeof s === 'object' &&
    s !== null &&
    typeof s.id === 'string' &&
    typeof s.title === 'string' &&
    typeof s.bpm === 'number' &&
    Array.isArray(s.notes) &&
    s.notes.length > 0 &&
    s.notes.every(
      (n) => typeof n.midi === 'number' && typeof n.start === 'number' && (n.hand === 'L' || n.hand === 'R'),
    )
  );
}
