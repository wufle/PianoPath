import { Note } from '@tonaljs/tonal';
import { describe, expect, it } from 'vitest';
import { chordQuality } from './harmony';
import { DEFAULT_KEY } from './key';
import { STYLE_IDS } from './styles';
import { suggestNext } from './suggest';

const C = DEFAULT_KEY;
const ch = (root: string, type: string) => ({ rootPc: Note.chroma(root)!, type });
const texts = (root: string, type: string, style: Parameters<typeof suggestNext>[2]) =>
  suggestNext(ch(root, type), C, style).map((s) => s.text);
const minorCount = (style: Parameters<typeof suggestNext>[2]) =>
  suggestNext(ch('C', 'M'), C, style).filter((s) => chordQuality(s.id.type) === 'minor').length;

describe('styles', () => {
  it.each(STYLE_IDS)('%s gives 6–8 suggestions without the current chord', (style) => {
    const list = texts('C', 'M', style);
    expect(list.length).toBeGreaterThanOrEqual(6);
    expect(list.length).toBeLessThanOrEqual(8);
    expect(list).not.toContain('C');
  });

  it('jazz suggests seventh chords even after a triad', () => {
    expect(texts('D', 'm', 'jazz')[0]).toBe('G7');
  });

  it('jazz offers the tritone substitution after ii7', () => {
    expect(texts('D', 'm7', 'jazz')).toContain('D♭7');
  });

  it('blues moves I7 to IV7 first', () => {
    expect(texts('C', '7', 'blues')[0]).toBe('F7');
    expect(texts('C', '7', 'blues')).toContain('G7');
  });

  it('moody leans minor and bright leans major', () => {
    expect(minorCount('moody')).toBeGreaterThan(minorCount('bright'));
  });

  it('cinematic brings in the epic ♭VI', () => {
    expect(texts('C', 'M', 'cinematic')).toContain('A♭');
  });
});
