import { describe, expect, it } from 'vitest';
import { DEFAULT_KEY } from './key';
import {
  appendChord,
  isProgressionItem,
  MAX_PROGRESSION,
  moveItem,
  progressionText,
  removeItem,
  type ProgressionItem,
} from './progression';

const item = (rootPc: number, type: string, notes = [60]): ProgressionItem => ({ id: { rootPc, type }, notes });
const CMAJ7 = item(0, 'maj7', [60, 64, 67, 71]);
const AM7 = item(9, 'm7', [57, 60, 64, 67]);
const DM7 = item(2, 'm7', [62, 65, 69, 72]);
const G7 = item(7, '7', [55, 59, 62, 65]);

describe('progression', () => {
  it('appends chords and skips direct repeats', () => {
    let p = appendChord([], CMAJ7);
    p = appendChord(p, CMAJ7);
    p = appendChord(p, AM7);
    expect(p).toHaveLength(2);
  });

  it('caps the length, keeping the newest', () => {
    let p: ProgressionItem[] = [];
    for (let i = 0; i < MAX_PROGRESSION + 5; i++) p = appendChord(p, item(i % 12, i % 2 ? 'M' : 'm'));
    expect(p).toHaveLength(MAX_PROGRESSION);
  });

  it('moves and removes items', () => {
    const p = [CMAJ7, AM7, DM7, G7];
    expect(progressionText(moveItem(p, 3, 0), DEFAULT_KEY)).toBe('G7 Cmaj7 Am7 Dm7');
    expect(progressionText(moveItem(p, 0, 3), DEFAULT_KEY)).toBe('Am7 Dm7 G7 Cmaj7');
    expect(progressionText(removeItem(p, 1), DEFAULT_KEY)).toBe('Cmaj7 Dm7 G7');
  });

  it('writes the progression as chord text', () => {
    expect(progressionText([CMAJ7, AM7, DM7, G7], DEFAULT_KEY)).toBe('Cmaj7 Am7 Dm7 G7');
  });

  it('validates stored items', () => {
    expect(isProgressionItem(CMAJ7)).toBe(true);
    expect(isProgressionItem({ id: { rootPc: 'C' }, notes: [] })).toBe(false);
    expect(isProgressionItem(null)).toBe(false);
  });
});
