import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProgressionItem } from '../../music/chordfinder/progression';
import { synth } from '../../audio/synth';
import { markAppSounding } from '../../input/bus';

/** Plays a progression one chord per bar (4 beats) at `bpm`, optionally looping. */
export function usePlayer(items: readonly ProgressionItem[], bpm: number, loop: boolean) {
  const [step, setStep] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const state = useRef({ items, bpm, loop });
  state.current = { items, bpm, loop };

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    synth.stopScheduled();
    setStep(null);
  }, []);

  const play = useCallback(
    /** Play from chord `from`. Pass `items` when they were just changed and haven't rendered yet. */
    (from = 0, items?: readonly ProgressionItem[]) => {
      stop();
      synth.unlock();
      let i = from;
      let pending = items;
      const tick = () => {
        const { bpm: tempo, loop: looping } = state.current;
        const list = pending ?? state.current.items;
        pending = undefined;
        if (i >= list.length) {
          if (!looping || list.length === 0) return stop();
          i = 0;
        }
        const bar = (60 / tempo) * 4;
        synth.playChord(list[i]!.notes, bar * 0.92);
        list[i]!.notes.forEach((n) => markAppSounding(n, bar));
        setStep(i);
        i++;
        timer.current = setTimeout(tick, bar * 1000);
      };
      tick();
    },
    [stop],
  );

  useEffect(() => stop, [stop]);

  return { playing: step !== null, step, play, stop };
}
