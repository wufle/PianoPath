/**
 * Small pure helpers for playing recorded notes: which loudness layer to use,
 * which recording is nearest a pitch, round robin between takes, and where a
 * held note's loop sits in a decoded MP3. Kept free of Web Audio so they can be
 * tested.
 */

/** Which velocity layer, and how loud within it, for a velocity 0–127. */
export function layerFor(velocity: number, layers: number): { layer: number; gain: number } {
  const v = Math.max(1, Math.min(127, velocity)) / 127;
  const layer = Math.min(layers - 1, Math.floor(v * layers * 0.999));
  const nominal = (layer + 0.75) / layers;
  return { layer, gain: Math.max(0.3, Math.min(1.2, (v / nominal) ** 1.3)) };
}

export interface Pitched {
  /** MIDI note the recording plays. */
  m: number;
  /** Velocity layer. */
  l: number;
}

/**
 * The recordings to choose from for a note: those in the layer whose pitch is
 * nearest. If the layer has nothing (some libraries skip notes in soft layers),
 * the nearest layer that has something. Ties in pitch go to the recording
 * above, as playing a recording slower sounds more natural than faster.
 */
export function nearestTakes<T extends Pitched>(samples: readonly T[], midi: number, layer: number): T[] {
  if (samples.length === 0) return [];
  const layers = [...new Set(samples.map((s) => s.l))].sort(
    (a, b) => Math.abs(a - layer) - Math.abs(b - layer) || b - a,
  );
  const inLayer = samples.filter((s) => s.l === layers[0]);
  let best = inLayer[0]!.m;
  for (const s of inLayer) {
    const d = Math.abs(s.m - midi);
    const bd = Math.abs(best - midi);
    if (d < bd || (d === bd && s.m > best)) best = s.m;
  }
  return inLayer.filter((s) => s.m === best);
}

/** A take different from the last one when there's a choice. `random` is 0–1. */
export function roundRobin(count: number, last: number, random: number): number {
  if (count <= 1) return 0;
  const i = Math.floor(random * (count - 1));
  return i >= last ? i + 1 : i;
}

/** How far a held note's loop is moved earlier, to allow for not knowing exactly where the MP3 starts. */
export const LOOP_SAFETY = 0.005;

/**
 * A recording's loop in a decoded buffer. The manifest gives it in seconds
 * from the start of the sound; the decoded MP3 may have a little silence first
 * (`offset`). Moving both ends earlier by the same small amount keeps the loop
 * seamless (the crossfade ends just before the loop end), whereas a loop end
 * even slightly too late would run into the silence after the sound.
 */
export function loopIn(loop: readonly [number, number], offset: number, duration: number): [number, number] | null {
  const start = loop[0] + offset - LOOP_SAFETY;
  const end = Math.min(loop[1] + offset - LOOP_SAFETY, duration);
  return start > 0 && end - start > 0.05 ? [start, end] : null;
}

/** Where a sound starts in a decoded buffer: the first sample above `threshold`, less a hair. */
export function soundStart(data: Float32Array, sampleRate: number, threshold = 0.002, maxSeconds = 0.08): number {
  const limit = Math.min(data.length, Math.floor(sampleRate * maxSeconds));
  let i = 0;
  while (i < limit && Math.abs(data[i]!) < threshold) i++;
  return Math.max(0, i / sampleRate - 0.0015);
}
