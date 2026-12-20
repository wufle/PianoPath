import { describe, expect, it } from 'vitest';
import { moveItem } from '../../music/chordfinder/progression';
import { insertionPoint, isNoMove, targetIndex, type Box } from './sortable';

// Two rows: chips 0–2 on top (y 0–40), chips 3–4 below (y 50–90), 100px wide with 10px gaps.
const box = (col: number, row: number): Box => ({ left: col * 110, top: row * 50, width: 100, height: 40 });
const BOXES = [box(0, 0), box(1, 0), box(2, 0), box(0, 1), box(1, 1)];

describe('insertionPoint', () => {
  it('finds the gap nearest the pointer on its row', () => {
    expect(insertionPoint(BOXES, 10, 20)).toBe(0); // left half of chip 0
    expect(insertionPoint(BOXES, 80, 20)).toBe(1); // right half of chip 0
    expect(insertionPoint(BOXES, 170, 20)).toBe(2); // right half of chip 1
    expect(insertionPoint(BOXES, 400, 20)).toBe(3); // past the end of the top row
  });

  it('uses the second row when the pointer is on it', () => {
    expect(insertionPoint(BOXES, 10, 70)).toBe(3);
    expect(insertionPoint(BOXES, 500, 70)).toBe(5); // end of the list
  });

  it('snaps to the nearest row when above or below everything', () => {
    expect(insertionPoint(BOXES, 10, -100)).toBe(0);
    expect(insertionPoint(BOXES, 500, 400)).toBe(5);
  });

  it('handles an empty list', () => {
    expect(insertionPoint([], 0, 0)).toBe(0);
  });
});

describe('targetIndex', () => {
  const list = ['C', 'Am', 'F', 'G'];
  const drop = (from: number, point: number) => moveItem(list, from, targetIndex(from, point)).join(' ');

  it('moves an item forward and backward', () => {
    expect(drop(0, 4)).toBe('Am F G C'); // C to the end
    expect(drop(3, 0)).toBe('G C Am F'); // G to the front
    expect(drop(0, 2)).toBe('Am C F G'); // C between Am and F
    expect(drop(3, 1)).toBe('C G Am F');
  });

  it('knows when a drop changes nothing', () => {
    expect(isNoMove(1, 1)).toBe(true);
    expect(isNoMove(1, 2)).toBe(true);
    expect(isNoMove(1, 3)).toBe(false);
    expect(drop(1, 2)).toBe('C Am F G');
  });
});
