import { useEffect, useRef, useState } from 'react';
import { settleDelay } from '../../music/chordfinder/settle';

/** Returns `notes` once they have stopped changing for the settle delay. */
export function useSettledNotes(notes: readonly number[]): readonly number[] {
  const [settled, setSettled] = useState<readonly number[]>(notes);
  const settledRef = useRef(settled);
  settledRef.current = settled;

  useEffect(() => {
    const delay = settleDelay(settledRef.current, notes);
    if (delay === 0) {
      if (settledRef.current.length !== notes.length) setSettled(notes);
      return;
    }
    const t = setTimeout(() => setSettled(notes), delay);
    return () => clearTimeout(t);
  }, [notes]);

  return settled;
}
