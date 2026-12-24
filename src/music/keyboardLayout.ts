import { isBlack } from './notes';

/** Standard keyboard sizes and the MIDI range each one covers. */
export const KEYBOARD_RANGES = {
  25: { low: 48, high: 72 }, // C3–C5
  37: { low: 48, high: 84 }, // C3–C6
  49: { low: 36, high: 84 }, // C2–C6
  61: { low: 36, high: 96 }, // C2–C7
  76: { low: 28, high: 103 }, // E1–G7
  88: { low: 21, high: 108 }, // A0–C8
} as const;

export type KeyboardSize = keyof typeof KEYBOARD_RANGES;

export const KEYBOARD_SIZES = Object.keys(KEYBOARD_RANGES).map(Number) as KeyboardSize[];

export interface KeyLayout {
  midi: number;
  black: boolean;
  /** Left edge as a fraction (0–1) of the keyboard width. */
  left: number;
  /** Width as a fraction (0–1) of the keyboard width. */
  width: number;
}

/** Width of a black key relative to a white key, matching the mockups. */
const BLACK_WIDTH_RATIO = 0.58;

/**
 * Lay out keys from `low` to `high` inclusive. White keys share the width
 * equally; each black key is centred on the boundary between its neighbours.
 * A range that starts or ends on a black key is widened to the nearest white.
 */
export function layoutKeyboard(low: number, high: number): KeyLayout[] {
  if (high < low) throw new Error(`Invalid range ${low}–${high}`);
  let lo = low;
  let hi = high;
  if (isBlack(lo)) lo -= 1;
  if (isBlack(hi)) hi += 1;

  let whiteCount = 0;
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) whiteCount++;
  const whiteWidth = 1 / whiteCount;
  const blackWidth = whiteWidth * BLACK_WIDTH_RATIO;

  const keys: KeyLayout[] = [];
  let whiteIndex = 0;
  for (let m = lo; m <= hi; m++) {
    if (isBlack(m)) {
      // Black key sits on the boundary after the previous white key.
      keys.push({ midi: m, black: true, left: whiteIndex * whiteWidth - blackWidth / 2, width: blackWidth });
    } else {
      keys.push({ midi: m, black: false, left: whiteIndex * whiteWidth, width: whiteWidth });
      whiteIndex++;
    }
  }
  return keys;
}

export type KeyboardChoice = KeyboardSize | 'auto';

/** Lowest and highest notes on an 88-key piano. */
const PIANO_LOW = 21;
const PIANO_HIGH = 108;

/** Number of keys that fit comfortably at a given screen width. */
export function autoSize(width: number): KeyboardSize {
  if (width >= 1100) return 61;
  if (width >= 800) return 49;
  if (width >= 560) return 37;
  return 25;
}

/**
 * The on-screen range: the chosen size (or one that fits the screen), moved by
 * `shift` octaves. Small automatic keyboards centre on the chord area (F3–F5).
 */
export function visibleRange(
  choice: KeyboardChoice,
  width: number,
  shift: number,
): { low: number; high: number; size: KeyboardSize; canShiftDown: boolean; canShiftUp: boolean } {
  const size = choice === 'auto' ? autoSize(width) : choice;
  const base = choice === 'auto' && size === 25 ? { low: 53, high: 77 } : KEYBOARD_RANGES[size];
  // Clamp the shift so the range stays on the piano.
  const maxDown = Math.floor((base.low - PIANO_LOW) / 12);
  const maxUp = Math.floor((PIANO_HIGH - base.high) / 12);
  const octaves = Math.max(-maxDown, Math.min(maxUp, shift));
  const low = base.low + octaves * 12;
  const high = base.high + octaves * 12;
  return { low, high, size, canShiftDown: low - 12 >= PIANO_LOW, canShiftUp: high + 12 <= PIANO_HIGH };
}

/** Highest note the big play-anything keyboards can show (C8). */
const WINDOW_HIGH = 108;

/**
 * The keys on screen in Free play, Jam and Chord finder: `octaves` wide, moved
 * by `shift` octaves but never off the piano. `base` is the C the computer
 * keyboard's bottom row plays, always one of the keys shown. Move from the
 * returned `shift` (the asked-for one may have been too far).
 */
export function keyboardWindow(
  octaves: number,
  shift: number,
): { low: number; high: number; base: number; shift: number; canLower: boolean; canHigher: boolean } {
  // Wide keyboards start an octave lower, with the computer keys in the middle.
  const below = octaves > 2 ? 12 : 0;
  const first = 48 - below;
  const min = Math.ceil((PIANO_LOW - first) / 12);
  const max = Math.floor((WINDOW_HIGH - octaves * 12 - first) / 12);
  const s = Math.max(min, Math.min(max, shift));
  const low = first + s * 12;
  return { low, high: low + octaves * 12, base: low + below, shift: s, canLower: s > min, canHigher: s < max };
}
