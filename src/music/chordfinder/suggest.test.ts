import { Note } from '@tonaljs/tonal';
import { describe, expect, it } from 'vitest';
import type { ChordId } from './chordName';
import { harmonicFunction, isDiatonic, romanNumeral } from './harmony';
import { DEFAULT_KEY, pitchClassNames, type MusicalKey } from './key';
import { guessKey } from './keyGuess';
import { suggestNext } from './suggest';
import { closestVoicing, voiceMoves } from './voicing';

const C = DEFAULT_KEY;
const A_MINOR: MusicalKey = { tonic: 'A', mode: 'minor' };
const ch = (root: string, type: string): ChordId => ({ rootPc: Note.chroma(root)!, type });
const midi = (s: string) => s.split(' ').map((n) => Note.midi(n)!);
const names = (ns: number[]) => ns.map((n) => Note.fromMidiSharps(n));

describe('spelling by key', () => {
  it('uses the key signature for diatonic notes', () => {
    expect(pitchClassNames({ tonic: 'D', mode: 'major' })[6]).toBe('F#');
    expect(pitchClassNames({ tonic: 'Db', mode: 'major' })[6]).toBe('Gb');
  });
  it('spells the raised 7th in minor as a sharp', () => {
    expect(pitchClassNames(A_MINOR)[8]).toBe('G#');
  });
  it('spells borrowed degrees with flats even in sharp keys', () => {
    const g = pitchClassNames({ tonic: 'G', mode: 'major' });
    expect([g[10], g[3], g[5]]).toEqual(['Bb', 'Eb', 'F']);
    expect(pitchClassNames({ tonic: 'D', mode: 'major' })[0]).toBe('C');
  });

  it('uses common borrowed spellings in C', () => {
    expect(pitchClassNames(C)[10]).toBe('Bb');
    expect(pitchClassNames(C)[8]).toBe('Ab');
  });
});

describe('roman numerals', () => {
  it.each([
    ['G', '7', 'V7'],
    ['F', 'maj7', 'IVmaj7'],
    ['A', 'm7', 'vi7'],
    ['B', 'm7b5', 'viiø7'],
    ['Bb', 'M', '♭VII'],
    ['F', 'm', 'iv'],
    ['B', 'dim', 'vii°'],
  ])('%s%s in C → %s', (root, type, roman) => {
    expect(romanNumeral(C, ch(root, type))).toBe(roman);
  });

  it('uses minor-key degrees', () => {
    expect(romanNumeral(A_MINOR, ch('C', 'M'))).toBe('III');
    expect(romanNumeral(A_MINOR, ch('E', '7'))).toBe('V7');
    expect(romanNumeral(A_MINOR, ch('G', 'M'))).toBe('VII');
  });
});

describe('harmony', () => {
  it('knows which chords are diatonic', () => {
    expect(isDiatonic(C, ch('G', '7'))).toBe(true);
    expect(isDiatonic(C, ch('A', '7'))).toBe(false);
    expect(isDiatonic(C, ch('D', 'm7'))).toBe(true);
    expect(isDiatonic(A_MINOR, ch('E', '7'))).toBe(true);
  });

  it('classifies harmonic function', () => {
    expect(harmonicFunction(C, ch('C', 'maj7'))).toBe('home');
    expect(harmonicFunction(C, ch('A', 'm7'))).toBe('home');
    expect(harmonicFunction(C, ch('D', 'm7'))).toBe('away');
    expect(harmonicFunction(C, ch('G', '7'))).toBe('tension');
    expect(harmonicFunction(C, ch('A', '7'))).toBe('tension');
  });
});

describe('suggestNext', () => {
  const texts = (cur: ChordId, k: MusicalKey = C) => suggestNext(cur, k).map((s) => s.text);

  it('after Cmaj7 in C, offers G7, Fmaj7 and Am7 near the top', () => {
    const top = texts(ch('C', 'maj7')).slice(0, 4);
    expect(top).toEqual(expect.arrayContaining(['G7', 'Fmaj7', 'Am7']));
  });

  it('matches the colour of the chord played: triads after triads', () => {
    expect(texts(ch('C', 'M'))).toEqual(expect.arrayContaining(['F', 'G', 'Am']));
  });

  it('puts the tonic first after the dominant', () => {
    const [first] = suggestNext(ch('G', '7'), C);
    expect(first).toMatchObject({ text: 'Cmaj7', tag: 'strong' });
    expect(first!.reason).toMatch(/home to Cmaj7/);
  });

  it('suggests the dominant after ii', () => {
    expect(suggestNext(ch('D', 'm7'), C)[0]).toMatchObject({ text: 'G7', roman: 'V7' });
  });

  it('includes a secondary dominant with its target', () => {
    const tension = suggestNext(ch('C', 'maj7'), C).find((s) => s.tag === 'tension');
    expect(tension).toBeDefined();
    expect(tension!.roman).toMatch(/^V7 of /);
    expect(tension!.reason).toMatch(/sets up/);
  });

  it('includes a borrowed colour chord', () => {
    const colour = suggestNext(ch('C', 'M'), C).find((s) => s.tag === 'colour');
    expect(colour).toBeDefined();
    expect(['Fm', 'B♭', 'A♭', 'E♭']).toContain(colour!.text);
  });

  it('never suggests the chord being played', () => {
    expect(texts(ch('C', 'maj7'))).not.toContain('Cmaj7');
    expect(texts(ch('C', 'M'))).not.toContain('C');
  });

  it('resolves an out-of-key dominant down a fifth', () => {
    const [first] = suggestNext(ch('A', '7'), C);
    expect(first).toMatchObject({ text: 'Dm7', tag: 'strong' });
  });

  it('returns 6–8 suggestions', () => {
    const n = suggestNext(ch('C', 'maj7'), C).length;
    expect(n).toBeGreaterThanOrEqual(6);
    expect(n).toBeLessThanOrEqual(8);
  });

  it('works in minor keys', () => {
    expect(suggestNext(ch('E', '7'), A_MINOR)[0]!.text).toBe('Am7');
    expect(texts(ch('A', 'm'), A_MINOR)).toEqual(expect.arrayContaining(['Dm', 'E']));
  });
});

describe('guessKey', () => {
  it('finds C major from a I–vi–IV–V', () => {
    expect(guessKey([ch('C', 'M'), ch('A', 'm'), ch('F', 'M'), ch('G', 'M')])?.key).toEqual(C);
  });

  it('finds A minor from i–iv–V7–i', () => {
    expect(guessKey([ch('A', 'm'), ch('D', 'm'), ch('E', '7'), ch('A', 'm')])?.key).toEqual(A_MINOR);
  });

  it('finds D major from a ii–V–I', () => {
    expect(guessKey([ch('E', 'm7'), ch('A', '7'), ch('D', 'maj7')])?.key).toEqual({ tonic: 'D', mode: 'major' });
  });

  it('finds C from a blues (C7 F7 C7 G7)', () => {
    expect(guessKey([ch('C', '7'), ch('F', '7'), ch('C', '7'), ch('G', '7')])?.key).toEqual(C);
  });

  it('reads a lone dominant seventh as the V of its key', () => {
    expect(guessKey([ch('G', '7')])?.key).toEqual(C);
  });

  it('reads a lone major triad as its own key', () => {
    expect(guessKey([ch('G', 'M')])?.key).toEqual({ tonic: 'G', mode: 'major' });
  });

  it('returns null with no chords', () => {
    expect(guessKey([])).toBeNull();
  });
});

describe('voicing', () => {
  it('voices G7 after C E G B as D F G B', () => {
    const v = closestVoicing(midi('C4 E4 G4 B4'), [7, 11, 2, 5]);
    expect(names(v)).toEqual(['D4', 'F4', 'G4', 'B4']);
  });

  it('describes voice moves', () => {
    const moves = voiceMoves(midi('C4 E4 G4 B4'), midi('D4 F4 G4 B4'));
    expect(moves.map((m) => `${Note.fromMidiSharps(m.from)}→${Note.fromMidiSharps(m.to)}`)).toEqual([
      'C4→D4',
      'E4→F4',
      'G4→G4',
      'B4→B4',
    ]);
  });

  it('voices in root position near middle C when nothing is held', () => {
    expect(names(closestVoicing([], [0, 4, 7]))).toEqual(['C4', 'E4', 'G4']);
  });
});
