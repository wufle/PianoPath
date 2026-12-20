import { describe, expect, it } from 'vitest';
import { decodeShare, encodeShare, type SharedProgression } from './share';

const JAZZ: SharedProgression = {
  chords: [
    { rootPc: 0, type: 'maj7' },
    { rootPc: 9, type: 'm7' },
    { rootPc: 2, type: 'm7' },
    { rootPc: 7, type: '7' },
  ],
  key: { tonic: 'C', mode: 'major' },
  style: 'jazz',
  bpm: 90,
};

describe('share links', () => {
  it('round-trips a progression', () => {
    expect(decodeShare('#' + encodeShare(JAZZ))).toEqual(JAZZ);
  });

  it('keeps the link short', () => {
    expect(encodeShare(JAZZ).length).toBeLessThan(60);
  });

  it('handles sharps, flats, odd chord types and minor keys', () => {
    const s: SharedProgression = {
      chords: [
        { rootPc: 10, type: 'm7b5' },
        { rootPc: 11, type: '7#9' },
        { rootPc: 6, type: 'm/ma7' },
      ],
      key: { tonic: 'F#', mode: 'minor' },
    };
    expect(decodeShare(encodeShare(s))).toEqual(s);
  });

  it('skips unknown chords and rejects links with none', () => {
    expect(decodeShare('p=0maj7,zz,5nonsense,7M')?.chords).toEqual([
      { rootPc: 0, type: 'maj7' },
      { rootPc: 7, type: 'M' },
    ]);
    expect(decodeShare('p=zz')).toBeNull();
    expect(decodeShare('')).toBeNull();
    expect(decodeShare('#something-else')).toBeNull();
  });

  it('ignores a bad key, style or tempo', () => {
    const d = decodeShare('p=0M&k=H-major&s=polka&t=9999');
    expect(d).toEqual({ chords: [{ rootPc: 0, type: 'M' }], key: null });
  });
});
