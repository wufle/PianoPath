import { Note } from '@tonaljs/tonal';
import { describe, expect, it } from 'vitest';
import { detectChord, type DetectedChord } from './detect';
import { DEFAULT_KEY, type MusicalKey } from './key';

const C_MAJOR = DEFAULT_KEY;
const key = (tonic: string, mode: 'major' | 'minor' = 'major'): MusicalKey => ({ tonic, mode });

/** "C4 E4 G4" → MIDI numbers. */
function midi(notes: string): number[] {
  return notes.split(' ').map((n) => {
    const m = Note.midi(n);
    if (m === null) throw new Error(`bad note ${n}`);
    return m;
  });
}

function chord(notes: string, k: MusicalKey = C_MAJOR): DetectedChord {
  const d = detectChord(midi(notes), k);
  if (d.kind !== 'chord') throw new Error(`${notes}: expected a chord, got ${d.kind}`);
  return d;
}

/** The 30-chord set from PLAN.md phase 2: voicings, inversions, missing fifths. */
const CASES: [notes: string, expected: string, k?: MusicalKey][] = [
  // triads and inversions
  ['C4 E4 G4', 'C'],
  ['E3 G3 C4', 'C/E'],
  ['G3 C4 E4', 'C/G'],
  ['A3 C4 E4', 'Am'],
  ['C4 E4 A4', 'Am/C'],
  ['D4 F4 A4', 'Dm'],
  ['B3 D4 F4', 'Bdim'],
  ['C4 E4 G#4', 'Caug'],
  ['C4 F4 G4', 'Csus4'],
  ['C4 D4 G4', 'Csus2'],
  // sevenths and inversions
  ['C4 E4 G4 B4', 'Cmaj7'],
  ['E3 G3 B3 C4', 'Cmaj7/E'],
  ['G3 B3 D4 F4', 'G7'],
  ['B2 D3 F3 G3', 'G7/B'],
  ['D3 F3 G3 B3', 'G7/D'],
  ['F3 G3 B3 D4', 'G7/F'],
  ['A3 C4 E4 G4', 'Am7'],
  ['D3 F3 A3 C4', 'Dm7'],
  ['B3 D4 F4 A4', 'Bm7♭5'],
  ['C4 Eb4 Gb4 A4', 'Cdim7'],
  ['C4 Eb4 G4 B4', 'Cmmaj7'],
  ['G3 C4 D4 F4', 'G7sus4'],
  // sixths: the key and the bass decide C6 vs Am7
  ['C4 E4 G4 A4', 'C6'],
  ['C4 Eb4 G4 A4', 'Cm6'],
  // missing fifths
  ['C4 E4 B4', 'Cmaj7'],
  ['G3 B3 F4', 'G7'],
  ['D3 C4 F4', 'Dm7'],
  // extensions
  ['C4 E4 G4 D5', 'Cadd9'],
  ['C3 E3 Bb3 D4', 'C9'],
  ['D3 F3 A3 C4 E4', 'Dm9'],
  ['C3 E3 G3 B3 D4', 'Cmaj9'],
  ['E3 G#3 B3 D4 F4', 'E7♭9'],
  ['C3 E3 G3 A3 D4', 'C6/9'],
  // spelling follows the key
  ['D4 F#4 A4', 'D', key('D')],
  ['Db4 F4 Ab4', 'D♭', key('Db')],
  ['F#3 A#3 C#4 E4', 'F♯7', key('B')],
  ['E3 G#3 B3 D4', 'E7', key('A', 'minor')],
  ['Eb3 G3 Bb3', 'E♭', key('Bb')],
  ['Ab3 C4 Eb4', 'A♭'],
  ['Bb3 D4 F4', 'B♭'],
];

describe('detectChord: test set', () => {
  it('covers at least 30 chords', () => expect(CASES.length).toBeGreaterThanOrEqual(30));

  it.each(CASES)('%s → %s', (notes, expected, k) => {
    expect(chord(notes, k ?? C_MAJOR).name.text).toBe(expected);
  });
});

describe('detectChord: details', () => {
  it('describes inversions', () => {
    expect(chord('C4 E4 G4 B4').description).toBe('C major seventh, root position.');
    expect(chord('E3 G3 C4').inversion).toBe('first inversion');
    expect(chord('G3 C4 E4').inversion).toBe('second inversion');
    expect(chord('F3 G3 B3 D4').inversion).toBe('third inversion');
  });

  it('assigns colour roles to chord tones in order', () => {
    const tones = chord('E3 G3 B3 C4').tones.map((t) => `${t.name}:${t.role}`);
    expect(tones).toEqual(['C:root', 'E:third', 'G:fifth', 'B:seventh']);
  });

  it('gives the 6th of a sixth chord the seventh slot', () => {
    expect(chord('C4 E4 G4 A4').tones.find((t) => t.name === 'A')).toMatchObject({ role: 'seventh', label: '6th' });
  });

  it('labels extensions and altered tones', () => {
    const labels = chord('E3 G#3 B3 D4 F4').tones.map((t) => `${t.name} ${t.label}`);
    expect(labels).toEqual(['E root', 'G♯ 3rd', 'B 5th', 'D 7th', 'F ♭9th']);
    expect(chord('B3 D4 F4').tones.map((t) => t.label)).toEqual(['root', '3rd', '♭5th']);
  });

  it('does not list a missing fifth as a played tone', () => {
    expect(chord('C4 E4 B4').tones.map((t) => t.name)).toEqual(['C', 'E', 'B']);
  });

  it('offers alternate readings', () => {
    expect(chord('C4 E4 G4 A4').alternates.map((a) => a.text)).toContain('Am7/C');
  });

  it('ignores octave doublings', () => {
    expect(chord('C3 G3 C4 E4 G4 C5').name.text).toBe('C');
  });

  it('spells chord tones up from the root', () => {
    expect(chord('E3 G#3 B3 D4').tones.map((t) => t.name)).toEqual(['E', 'G♯', 'B', 'D']);
  });

  it('splits the name for lead-sheet display', () => {
    expect(chord('A3 C4 E4 G4').name).toMatchObject({ root: 'A', quality: 'm', ext: '7', bass: null });
    expect(chord('C4 E4 A4').name).toMatchObject({ root: 'A', quality: 'm', ext: '', bass: 'C' });
  });
});

describe('detectChord: small and odd inputs', () => {
  it('returns none for silence', () => {
    expect(detectChord([], C_MAJOR).kind).toBe('none');
  });

  it('names a single note', () => {
    expect(detectChord(midi('F#4'), key('D'))).toMatchObject({ kind: 'note', name: 'F♯' });
    expect(detectChord(midi('Gb4'), key('Db'))).toMatchObject({ kind: 'note', name: 'G♭' });
  });

  it('treats octaves of one note as a note', () => {
    expect(detectChord(midi('C3 C4'), C_MAJOR).kind).toBe('note');
  });

  it('names a two-note interval from the bass', () => {
    expect(detectChord(midi('C4 E4'), C_MAJOR)).toMatchObject({ kind: 'interval', intervalName: 'major third' });
    expect(detectChord(midi('E4 C5'), C_MAJOR)).toMatchObject({ kind: 'interval', intervalName: 'minor sixth' });
    expect(detectChord(midi('C3 G3'), C_MAJOR)).toMatchObject({ kind: 'interval', intervalName: 'perfect fifth' });
  });

  it('shows notes only for clusters that match nothing', () => {
    expect(detectChord(midi('C4 C#4 D4'), C_MAJOR)).toMatchObject({ kind: 'cluster', names: ['C', 'D♭', 'D'] });
  });
});
