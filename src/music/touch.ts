/**
 * How softly or loudly a key was pressed, on a scale made for this player:
 * 0 is their own soft, 1 their own loud. Keyboards (and hands) differ a lot,
 * so a short check learns both ends first.
 */

/** The four ways a loudness can arrive. */
export type TouchSource = 'midi' | 'mic' | 'screen' | 'keys';

export interface TouchProfile {
  /** Raw strength (1–127) of this player's soft and loud notes. */
  soft: number;
  loud: number;
  /** The keyboard sends the same strength however it's pressed, so the loudness slider is used instead. */
  flat?: boolean;
}
export type TouchProfiles = Partial<Record<'midi' | 'mic', TouchProfile>>;

/** Used until the player has done the touch check. */
export const DEFAULT_TOUCH: TouchProfile = { soft: 40, loud: 100 };
/** The on-screen keys, computer keys and slider always run over exactly this range. */
export const DIAL_TOUCH: TouchProfile = { soft: 28, loud: 112 };

export function isTouchProfiles(v: unknown): v is TouchProfiles {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Object.values(v).every(
    (p) =>
      !!p &&
      typeof p === 'object' &&
      Number.isFinite((p as TouchProfile).soft) &&
      Number.isFinite((p as TouchProfile).loud) &&
      (p as TouchProfile).loud > (p as TouchProfile).soft,
  );
}

/** Loudness of a note, 0 (the player's soft) to 1 (their loud). */
export function touchLevel(strength: number, p: TouchProfile): number {
  return Math.max(0, Math.min(1, (strength - p.soft) / (p.loud - p.soft)));
}

/** The strength to send for a level on the slider. */
export function dialStrength(level: number): number {
  return Math.round(DIAL_TOUCH.soft + Math.max(0, Math.min(1, level)) * (DIAL_TOUCH.loud - DIAL_TOUCH.soft));
}

/**
 * On-screen keys: further down the key is louder, the way a real key is easier
 * to swing from its front edge. `y` is 0 at the top of the key, 1 at the bottom.
 */
export function strengthAt(y: number): number {
  return dialStrength((y - 0.35) / 0.55);
}

/** Microphone level (RMS, 0–1) as a strength 1–127, on a decibel scale like velocity. */
export function micStrength(rms: number): number {
  const db = 20 * Math.log10(Math.max(1e-6, rms));
  return Math.max(1, Math.min(127, Math.round(1 + ((db + 50) / 48) * 126)));
}

/** Soft and loud notes needed in the touch check. */
export const CHECK_NOTES = 4;
/** Closer than this and the two can't be told apart. */
const MIN_SPREAD = 14;

const median = (xs: readonly number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

export type CheckResult = { type: 'ok'; profile: TouchProfile } | { type: 'flat' } | { type: 'close' };

/** Work out a player's range from their soft notes and their loud notes. */
export function readTouch(soft: readonly number[], loud: readonly number[]): CheckResult {
  const all = [...soft, ...loud];
  if (all.length > 0 && Math.max(...all) - Math.min(...all) <= 1) return { type: 'flat' };
  const s = median(soft);
  const l = median(loud);
  if (l - s < MIN_SPREAD) return { type: 'close' };
  return { type: 'ok', profile: { soft: Math.round(s), loud: Math.round(l) } };
}
