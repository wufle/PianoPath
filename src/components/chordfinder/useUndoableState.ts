import { useCallback, useEffect, useState } from 'react';
import { markChanged } from '../../saveSync';
import { readStored } from '../../usePersistentState';
import {
  commit,
  initHistory,
  redo as redoHistory,
  undo as undoHistory,
  type History,
} from '../../music/chordfinder/undo';

/**
 * Like usePersistentState, with undo and redo. Only the current value is
 * saved to localStorage; the history lasts for the visit.
 */
export function useUndoableState<T>(key: string, initial: T, isValid: (v: unknown) => v is T, fallbackKey?: string) {
  const [history, setHistory] = useState<History<T>>(() => initHistory(readStored(key, initial, isValid, fallbackKey)));

  useEffect(() => {
    try {
      const raw = JSON.stringify(history.present);
      if (localStorage.getItem(key) === raw) return;
      localStorage.setItem(key, raw);
      markChanged();
    } catch {
      /* ignore */
    }
  }, [key, history.present]);

  const set = useCallback((update: T | ((prev: T) => T)) => {
    setHistory((h) => commit(h, typeof update === 'function' ? (update as (prev: T) => T)(h.present) : update));
  }, []);
  const undo = useCallback(() => setHistory(undoHistory), []);
  const redo = useCallback(() => setHistory(redoHistory), []);

  return {
    value: history.present,
    set,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
