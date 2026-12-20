import { describe, expect, it } from 'vitest';
import { ChordType } from '@tonaljs/tonal';
import { formatChord } from './chordName';
import { detectChord } from './detect';
import { DEFAULT_KEY, type MusicalKey } from './key';
import { STYLE_IDS } from './styles';
import { allTemplates, surprise, voiceProgression } from './surprise';

const C = DEFAULT_KEY;
const A_MINOR: MusicalKey = { tonic: 'A', mode: 'minor' };

/** Deterministic random numbers. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('surprise', () => {
  it('every template uses real chord types and never repeats a chord back to back', () => {
    for (const { template } of allTemplates()) {
      expect(template.steps).toHaveLength(4);
      template.steps.forEach(([, type], i) => {
        expect(ChordType.get(type).empty, `${template.name}: ${type}`).toBe(false);
        const prev = template.steps[i - 1];
        if (prev) expect(prev[0] === template.steps[i]![0] && prev[1] === type, template.name).toBe(false);
      });
    }
  });

  it.each(STYLE_IDS)('%s gives four chords in major and minor keys', (style) => {
    for (const key of [C, A_MINOR]) {
      for (let seed = 1; seed <= 20; seed++) {
        const s = surprise(key, style, undefined, seeded(seed));
        expect(s.items).toHaveLength(4);
        expect(s.name.length).toBeGreaterThan(0);
      }
    }
  });

  it('voices each chord so it reads back as the same chord, with the root in the bass', () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const item of surprise(C, 'pop', undefined, seeded(seed)).items) {
        const d = detectChord(item.notes, C);
        expect(d.kind).toBe('chord');
        if (d.kind === 'chord') expect(d.name.text).toBe(formatChord(item.id, C).text);
      }
    }
  });

  it('keeps the hands near middle C', () => {
    const items = voiceProgression(
      Array.from({ length: 16 }, (_, i) => ({ rootPc: (i * 7) % 12, type: 'M' })),
      [60, 64, 67],
    );
    for (const { notes } of items) {
      const upper = notes.slice(1);
      expect(Math.min(...upper)).toBeGreaterThanOrEqual(53);
      expect(Math.min(...upper)).toBeLessThanOrEqual(67);
      expect(notes[0]).toBeLessThan(48);
    }
  });

  it('can avoid repeating the last progression', () => {
    const rng = seeded(3);
    const names = new Set<string>();
    let last: string | undefined;
    for (let i = 0; i < 10; i++) {
      const s = surprise(C, 'jazz', undefined, rng, last);
      if (s.name !== 'A fresh idea') expect(s.name).not.toBe(last);
      names.add(s.name);
      last = s.name;
    }
    expect(names.size).toBeGreaterThan(2);
  });

  it('gives the four-chord pop song as I V vi IV', () => {
    const pop = allTemplates().find((t) => t.template.name === 'The four-chord pop song')!;
    const items = voiceProgression(pop.template.steps.map(([s, type]) => ({ rootPc: s, type })));
    expect(items.map((i) => formatChord(i.id, C).text)).toEqual(['C', 'G', 'Am', 'F']);
  });
});
