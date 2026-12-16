import { describe, expect, it } from 'vitest';
import manifest from '../../../public/samples/jam/manifest.json';
import { DRUM_LEVEL, INSTRUMENTS, drumGain, getInstrument, sectionVoice } from './instruments';

const level = (kit: string, kind: string) => {
  const k = (manifest.kits as Record<string, Record<string, { rms: number }>>)[kit]![kind]!;
  return k.rms * drumGain(kit, kind, k.rms);
};

describe('drum balance', () => {
  it('brings every kit to the same balance', () => {
    expect(level('studio', 'snare')).toBeCloseTo(DRUM_LEVEL.snare!, 5);
    expect(level('studio', 'ride')).toBeCloseTo(DRUM_LEVEL.ride!, 5);
  });

  it('keeps the brush cymbals well below the brush snare', () => {
    for (const cymbal of ['ride', 'hat', 'open', 'crash']) {
      expect(level('brush', cymbal) / level('brush', 'snare')).toBeLessThan(0.5);
    }
    // Before this balance the brush ride was as loud as its snare.
    expect(level('brush', 'ride')).toBeLessThan(0.5 * 0.1301 * 0.75);
  });
});

describe('instruments', () => {
  it('have unique ids, and every recorded one has its samples', () => {
    expect(new Set(INSTRUMENTS.map((i) => i.id)).size).toBe(INSTRUMENTS.length);
    for (const i of INSTRUMENTS) {
      const s = i.source;
      if (s.type !== 'sampled') continue;
      for (const set of [s.set, s.short, s.release])
        if (set) expect(manifest.sets, `${i.id}: ${set}`).toHaveProperty(set);
    }
  });

  it('sends horn notes to the horn that suits them', () => {
    expect(sectionVoice(72)).toBe('trumpet');
    expect(sectionVoice(60)).toBe('sax');
    expect(sectionVoice(50)).toBe('trombone');
    expect(getInstrument('horns').part).toBe('horns');
  });
});
