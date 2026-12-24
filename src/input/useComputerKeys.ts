import { useEffect } from 'react';
import { bus, touchDial } from './bus';

/**
 * Two rows of a computer keyboard laid out like piano keys:
 * bottom row Z X C V B N M , = C D E F G A B C (S D G H J are the black keys),
 * top row Q W E R T Y U I O P = the octave above (2 3 5 6 7 9 0 black keys).
 */
// prettier-ignore
const OFFSETS: Record<string, number> = {
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11,
  Comma: 12, KeyL: 13, Period: 14, Semicolon: 15, Slash: 16,
  KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21,
  Digit7: 22, KeyU: 23, KeyI: 24, Digit9: 25, KeyO: 26, Digit0: 27, KeyP: 28,
};

// prettier-ignore
const LABELS: Record<string, string> = {
  KeyZ: 'Z', KeyS: 'S', KeyX: 'X', KeyD: 'D', KeyC: 'C', KeyV: 'V', KeyG: 'G', KeyB: 'B', KeyH: 'H', KeyN: 'N',
  KeyJ: 'J', KeyM: 'M', KeyQ: 'Q', Digit2: '2', KeyW: 'W', Digit3: '3', KeyE: 'E', KeyR: 'R', Digit5: '5',
  KeyT: 'T', Digit6: '6', KeyY: 'Y', Digit7: '7', KeyU: 'U', KeyI: 'I', Digit9: '9', KeyO: 'O', Digit0: '0',
  KeyP: 'P',
};

/** Letter to show on each piano key for a given base C. */
export function computerKeyLabels(base: number): Map<number, string> {
  const map = new Map<number, string>();
  for (const [code, label] of Object.entries(LABELS)) {
    map.set(base + OFFSETS[code]!, label);
  }
  return map;
}

/** Boxes you can type in. Sliders and checkboxes are inputs too, but letters mean nothing to them. */
const NOT_TYPED = new Set(['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color', 'image']);

/** True when a key press on this element is typing, not playing. */
export function isTypingIn(tag: string, type = '', editable = false): boolean {
  if (tag === 'INPUT') return !NOT_TYPED.has(type);
  return tag === 'TEXTAREA' || tag === 'SELECT' || editable;
}

/** Play notes from the computer keyboard, with the bottom row starting at `base` (a C). */
export function useComputerKeys(base: number, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    const down = new Map<string, number>();
    const isTyping = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && isTypingIn(t.tagName, (t as HTMLInputElement).type, t.isContentEditable);
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping(e)) return;
      const off = OFFSETS[e.code];
      if (off === undefined || down.has(e.code)) return;
      const midi = base + off;
      down.set(e.code, midi);
      bus.emit({ type: 'on', midi, velocity: touchDial.keys, source: 'keys' });
    };
    const onUp = (e: KeyboardEvent) => {
      const midi = down.get(e.code);
      if (midi === undefined) return;
      down.delete(e.code);
      bus.emit({ type: 'off', midi, velocity: 0, source: 'keys' });
    };
    const releaseAll = () => {
      down.forEach((midi) => bus.emit({ type: 'off', midi, velocity: 0, source: 'keys' }));
      down.clear();
    };
    // A list keeps the focus after a choice, and letters would then pick from the list.
    // After a mouse or finger choice, give the letters back to the piano.
    let byPointer = false;
    const onPointer = () => (byPointer = true);
    const onAnyKey = () => (byPointer = false);
    const onChange = (e: Event) => {
      if (byPointer && e.target instanceof HTMLSelectElement) e.target.blur();
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onAnyKey, true);
    window.addEventListener('change', onChange);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', releaseAll);
    return () => {
      releaseAll();
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onAnyKey, true);
      window.removeEventListener('change', onChange);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', releaseAll);
    };
  }, [base, enabled]);
}
