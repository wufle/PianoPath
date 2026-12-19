/**
 * Songs are written as short text so new ones are easy to add:
 *
 *   'E D C- | E D C- | C/ C/ C/ C/ D/ D/ D/ D/ | E D C-'
 *
 * Each token is a note name (C, F#, Bb), an optional octave digit (C5), an
 * optional finger (C@1), then a length. A bare note is one beat; each "-"
 * adds a beat, "/" halves it and "." makes it dotted (×1.5). "r" is a rest.
 * Bar lines "|" are only there to make the text readable.
 *
 * Notes joined with "+" sound together as a chord: 'C+E+G-' (the length goes
 * on the last note; fingers can go on each: 'C@1+E@3+G@5').
 */
import { isBlack, parseNote, whiteIndex } from './notes';

export type Hand = 'L' | 'R';

export interface SongNote {
  id: number;
  midi: number;
  /** Start in beats from the beginning of the song. */
  start: number;
  /** Length in beats. */
  dur: number;
  hand: Hand;
  /** 1 = thumb … 5 = little finger. */
  finger?: number;
  /** Written as a flat (B♭ rather than A♯), for the sheet music. */
  flat?: boolean;
}

export interface PartDef {
  hand: Hand;
  notes: string;
  /** Octave for notes written without one. Defaults to 4 (right hand) or 3 (left hand). */
  octave?: number;
  /**
   * Five-finger position: the lowest note under the hand (e.g. "C4"). Fingers
   * are worked out from it: right thumb / left little finger on that note.
   */
  position?: string;
}

export interface SongDef {
  id: string;
  title: string;
  /** Beats per minute at 100% speed. */
  bpm: number;
  beatsPerBar?: number;
  /** Beats before the first full bar (an upbeat). */
  pickup?: number;
  /** Key for the backing music, e.g. "A minor", when it can't be guessed from the tune. */
  key?: string;
  parts: PartDef[];
}

export interface Song {
  id: string;
  title: string;
  bpm: number;
  beatsPerBar: number;
  pickup: number;
  notes: SongNote[];
  /** Length in beats, including any rest at the end. */
  length: number;
  hands: Hand[];
  low: number;
  high: number;
  key?: { tonic: number; minor: boolean };
  /** For songs made in Free play: the player who made it. */
  madeBy?: string;
}

const TOKEN = /^(r|[A-G][#b]?)(\d)?(?:@([1-5]))?(\/*)(\.?)(-*)$/;

/** Finger for a note in a five-finger position, or undefined if it is outside it. */
export function fingerFor(midi: number, hand: Hand, positionLow: number): number | undefined {
  if (isBlack(midi)) return undefined;
  const idx = whiteIndex(midi) - whiteIndex(positionLow);
  if (idx < 0 || idx > 4) return undefined;
  return hand === 'R' ? idx + 1 : 5 - idx;
}

/** Notes of one hand, plus its full length in beats (including trailing rests). */
export function parsePart(part: PartDef): { notes: Omit<SongNote, 'id'>[]; beats: number } {
  const octave = part.octave ?? (part.hand === 'R' ? 4 : 3);
  const position = part.position ? parseNote(part.position, octave) : null;
  if (part.position && position === null) throw new Error(`Bad position "${part.position}"`);
  const notes: Omit<SongNote, 'id'>[] = [];
  let beat = 0;
  for (const token of part.notes.split(/\s+/)) {
    if (token === '' || token === '|') continue;
    const pieces = token.split('+');
    const last = TOKEN.exec(pieces[pieces.length - 1]!);
    if (!last) throw new Error(`Bad note "${token}"`);
    const [, , , , halves, dot, holds] = last;
    let dur = 1 / 2 ** halves!.length;
    if (dot) dur *= 1.5;
    dur += holds!.length;
    for (const [i, piece] of pieces.entries()) {
      const m = TOKEN.exec(piece);
      const [, name, oct, finger, h, d, l] = m ?? [];
      // Only the last note of a chord carries the length, and a chord can't hold a rest.
      if (!m || (i < pieces.length - 1 && (h || d || l)) || (pieces.length > 1 && name === 'r'))
        throw new Error(`Bad note "${token}"`);
      if (name === 'r') continue;
      const midi = parseNote(name! + (oct ?? ''), octave);
      if (midi === null) throw new Error(`Bad note "${token}"`);
      const f = finger ? Number(finger) : position !== null ? fingerFor(midi, part.hand, position) : undefined;
      notes.push({
        midi,
        start: beat,
        dur,
        hand: part.hand,
        ...(f ? { finger: f } : {}),
        ...(name!.endsWith('b') ? { flat: true } : {}),
      });
    }
    beat += dur;
  }
  return { notes, beats: beat };
}

export function buildSong(def: SongDef): Song {
  const parts = def.parts.map(parsePart);
  const beats = parts[0]?.beats ?? 0;
  if (parts.some((p) => p.beats !== beats))
    throw new Error(`Song "${def.id}": hands have different lengths (${parts.map((p) => p.beats).join(', ')})`);
  const all = parts
    .flatMap((p) => p.notes)
    .sort((a, b) => a.start - b.start || a.midi - b.midi)
    .map((n, id) => ({ ...n, id }));
  if (all.length === 0) throw new Error(`Song "${def.id}" has no notes`);
  return {
    id: def.id,
    title: def.title,
    bpm: def.bpm,
    beatsPerBar: def.beatsPerBar ?? 4,
    pickup: def.pickup ?? 0,
    notes: all,
    length: beats,
    hands: [...new Set(def.parts.map((p) => p.hand))].sort() as Hand[],
    low: Math.min(...all.map((n) => n.midi)),
    high: Math.max(...all.map((n) => n.midi)),
    ...(def.key ? { key: parseKey(def.key) } : {}),
  };
}

function parseKey(text: string): { tonic: number; minor: boolean } {
  const m = /^([A-G][#b]?) (major|minor)$/.exec(text);
  const tonic = m ? parseNote(m[1]!, 4) : null;
  if (!m || tonic === null) throw new Error(`Bad key "${text}"`);
  return { tonic: tonic % 12, minor: m[2] === 'minor' };
}

/**
 * Keys to show for a song: from the C at or below its lowest note to at least
 * 16 semitones above, ending on a white key, so keys stay big for small hands.
 */
export function songRange(song: Pick<Song, 'low' | 'high'>): { low: number; high: number } {
  const low = song.low - (((song.low % 12) + 12) % 12);
  let high = Math.max(song.high + 1, low + 16);
  if (isBlack(high)) high += 1;
  return { low, high };
}
