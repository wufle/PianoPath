/**
 * Speed: the range the band plays in, and tap tempo (tap along to set it).
 */

export const MIN_TEMPO = 50;
export const MAX_TEMPO = 180;

/** Taps more than this many seconds apart start a new count. */
const TAP_GAP = 2;

/**
 * The speed of the last few taps (times in seconds), or null until there are
 * two taps close enough together. Kept between MIN_TEMPO and MAX_TEMPO.
 */
export function tapTempo(times: readonly number[]): number | null {
  // Only the taps since the last long pause.
  let first = times.length - 1;
  while (first > 0 && times[first]! - times[first - 1]! <= TAP_GAP) first--;
  const recent = times.slice(Math.max(first, times.length - 5));
  if (recent.length < 2) return null;
  const gap = (recent.at(-1)! - recent[0]!) / (recent.length - 1);
  return clampTempo(60 / gap);
}

export function clampTempo(bpm: number): number {
  return Math.max(MIN_TEMPO, Math.min(MAX_TEMPO, Math.round(bpm)));
}
