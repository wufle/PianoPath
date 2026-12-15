import { useEffect, useRef } from 'react';
import { bus, midiButtons } from './bus';

/**
 * Lets any key or button on the MIDI keyboard press the button the screen is
 * waiting on (Next, Play, Continue…), so hands can stay on the piano.
 *
 * Pass null to switch it off. `armKey` re-arms it for each new prompt, and
 * nothing counts for `delayMs` afterwards, so the last notes of a song (or a
 * chord's second note) don't press the button by accident.
 */
export function useMidiPress(action: (() => void) | null, armKey: unknown = 0, delayMs = 700): void {
  const ref = useRef(action);
  ref.current = action;
  const enabled = action !== null;
  useEffect(() => {
    if (!enabled) return;
    let armedAt = performance.now() + delayMs;
    const fire = () => {
      const now = performance.now();
      if (now < armedAt) return;
      armedAt = now + delayMs;
      ref.current?.();
    };
    const offNotes = bus.on((e) => e.type === 'on' && e.source === 'midi' && fire());
    const offButtons = midiButtons.on(fire);
    return () => {
      offNotes();
      offButtons();
    };
  }, [enabled, armKey, delayMs]);
}
