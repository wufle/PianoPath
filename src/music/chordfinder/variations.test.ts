import { describe, expect, it } from 'vitest';
import { pitchClass } from '../notes';
import { chordPitchClasses, formatChord } from './chordName';
import { DEFAULT_KEY, spellPitchClass } from './key';
import type { ProgressionItem } from './progression';
import { bassVariations, flavourVariations, inContext, replaceItem, voiceWithBass } from './variations';

const name = (pc: number) => spellPitchClass(pc, DEFAULT_KEY);
const text = (item: ProgressionItem) => formatChord(item.id, DEFAULT_KEY).text;
const C: ProgressionItem = { id: { rootPc: 0, type: 'M' }, notes: [60, 64, 67] };
const G_WITH_BASS: ProgressionItem = { id: { rootPc: 7, type: 'M', bassPc: null }, notes: [43, 59, 62, 67] };

describe('voiceWithBass', () => {
  it('stacks a close chord up from the bass, near where the hand was', () => {
    expect(voiceWithBass([60, 64, 67], [0, 4, 7], 4)).toEqual([64, 67, 72]);
    expect(voiceWithBass([60, 64, 67], [0, 4, 7], 7)).toEqual([55, 60, 64]);
    expect(voiceWithBass([60, 64, 67], [0, 4, 7], 0)).toEqual([60, 64, 67]);
  });

  it('keeps a separate low bass note apart from the chord', () => {
    const notes = voiceWithBass([43, 59, 62, 67], [7, 11, 2], 11);
    expect(notes[0]).toBe(47); // B low in the bass
    expect(notes.slice(1).every((n) => n > 52)).toBe(true);
    expect(new Set(notes.slice(1).map(pitchClass))).toEqual(new Set([7, 11, 2]));
  });
});

describe('bassVariations', () => {
  it('offers every chord note at the bottom, the one in use first', () => {
    const v = bassVariations(C, name);
    expect(v.map((x) => text(x.item))).toEqual(['C', 'C/E', 'C/G']);
    expect(v.map((x) => x.label)).toEqual(['C at the bottom', 'E at the bottom', 'G at the bottom']);
    for (const x of v) {
      const lowest = Math.min(...x.item.notes);
      expect(pitchClass(lowest)).toBe(x.item.id.bassPc ?? 0);
    }
  });

  it('starts from the current bass of a slash chord', () => {
    const cOverE = bassVariations(C, name)[1]!.item;
    expect(bassVariations(cOverE, name).map((x) => text(x.item))).toEqual(['C/E', 'C', 'C/G']);
  });

  it('works for four-note chords', () => {
    const g7: ProgressionItem = { id: { rootPc: 7, type: '7' }, notes: [55, 59, 62, 65] };
    expect(bassVariations(g7, name).map((x) => text(x.item))).toEqual(['G7', 'G7/B', 'G7/D', 'G7/F']);
  });
});

describe('flavourVariations', () => {
  it('offers other flavours of the same root, not the one in use', () => {
    const v = flavourVariations(C);
    expect(v.map((x) => text(x.item))).toEqual(['Cm', 'C7', 'Cmaj7', 'Cm7', 'Csus2', 'Csus4', 'Cadd9']);
    expect(v[0]!.label).toBe('sad');
  });

  it('gives each one the right notes, root at the bottom', () => {
    for (const x of flavourVariations(G_WITH_BASS)) {
      expect(new Set(x.item.notes.map(pitchClass))).toEqual(new Set(chordPitchClasses(x.item.id)));
      expect(pitchClass(Math.min(...x.item.notes))).toBe(7);
    }
  });

  it('keeps a slash bass when the new chord still has that note', () => {
    const cOverE = bassVariations(C, name)[1]!.item;
    const names = flavourVariations(cOverE).map((x) => text(x.item));
    expect(names).toContain('C7/E');
    expect(names).toContain('Csus4'); // no E in sus4, so back to C at the bottom
  });
});

describe('helpers', () => {
  it('finds a chord with its neighbours', () => {
    expect(inContext([1, 2, 3, 4], 0)).toEqual([1, 2]);
    expect(inContext([1, 2, 3, 4], 2)).toEqual([2, 3, 4]);
    expect(inContext([1, 2, 3, 4], 3)).toEqual([3, 4]);
  });

  it('replaces one chord', () => {
    expect(replaceItem([1, 2, 3], 1, 9)).toEqual([1, 9, 3]);
  });
});
