import { Note } from '@tonaljs/tonal';
import { describe, expect, it } from 'vitest';
import { DEFAULT_KEY, type MusicalKey } from './key';
import { chordMood, plainDescription, plainReason } from './plain';
import { STYLE_IDS } from './styles';
import { suggestNext } from './suggest';

const C = DEFAULT_KEY;
const ch = (root: string, type: string) => ({ rootPc: Note.chroma(root)!, type });

/** Words a beginner shouldn't have to know. */
const JARGON =
  /dominant|tonic|borrowed|secondary|deceptive|mediant|tritone|picardy|dorian|subdominant|relative|diatonic|cadence|inversion|neapolitan|backdoor|parallel|\b[iv]+\d*\b|♭VI|♭VII/i;

describe('plain English', () => {
  const keys: MusicalKey[] = [C, { tonic: 'A', mode: 'minor' }, { tonic: 'Eb', mode: 'major' }];
  const chords = [ch('C', 'M'), ch('C', 'maj7'), ch('G', '7'), ch('A', 'm'), ch('D', 'm7'), ch('F', 'M'), ch('E', '7')];

  it('suggestion reasons never use theory jargon', () => {
    for (const key of keys)
      for (const style of STYLE_IDS)
        for (const c of chords)
          for (const s of suggestNext(c, key, style)) {
            const reason = plainReason(key, c, s);
            expect(reason, `${style} ${c.type} → ${s.text}`).not.toMatch(JARGON);
          }
  });

  it('chord descriptions never use theory jargon', () => {
    for (const key of keys) for (const c of chords) expect(plainDescription(key, c)).not.toMatch(JARGON);
  });

  it('calls the tonic home after the dominant', () => {
    const [first] = suggestNext(ch('G', '7'), C);
    expect(plainReason(C, ch('G', '7'), first!)).toMatch(/coming home/);
  });

  it('says where a tension chord leads', () => {
    const e7 = suggestNext(ch('C', 'maj7'), C).find((s) => s.text === 'E7')!;
    expect(plainReason(C, ch('C', 'maj7'), e7)).toBe('Adds a strong pull toward Am7. Try Am7 right after it');
  });

  it('describes chord moods', () => {
    expect(chordMood('M')).toBe('A bright, happy chord');
    expect(chordMood('m')).toBe('A sad, thoughtful chord');
    expect(chordMood('maj7')).toBe('A soft, dreamy chord');
    expect(plainDescription(C, ch('C', 'maj7'))).toBe(
      'A soft, dreamy chord. This is home: other chords want to come back here.',
    );
  });
});
