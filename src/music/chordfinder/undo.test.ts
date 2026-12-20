import { describe, expect, it } from 'vitest';
import { commit, initHistory, redo, undo, UNDO_LIMIT } from './undo';

describe('undo history', () => {
  it('undoes and redoes in order', () => {
    let h = initHistory<string[]>([]);
    h = commit(h, ['C']);
    h = commit(h, ['C', 'Am']);
    h = commit(h, ['C', 'Am', 'F']);
    h = undo(h);
    expect(h.present).toEqual(['C', 'Am']);
    h = undo(h);
    expect(h.present).toEqual(['C']);
    h = redo(h);
    expect(h.present).toEqual(['C', 'Am']);
    h = redo(h);
    expect(h.present).toEqual(['C', 'Am', 'F']);
  });

  it('does nothing at either end', () => {
    const h = initHistory(1);
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });

  it('clears redo after a new change', () => {
    let h = commit(commit(initHistory(0), 1), 2);
    h = commit(undo(h), 5);
    expect(h.future).toEqual([]);
    expect(redo(h).present).toBe(5);
  });

  it('ignores a commit of the same value', () => {
    const value = ['C'];
    const h = commit(initHistory<string[]>([]), value);
    expect(commit(h, value)).toBe(h);
  });

  it('keeps at most UNDO_LIMIT steps', () => {
    let h = initHistory(0);
    for (let i = 1; i <= UNDO_LIMIT + 20; i++) h = commit(h, i);
    expect(h.past).toHaveLength(UNDO_LIMIT);
  });
});
