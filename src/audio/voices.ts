/** Instrument presets for the built-in synth. All plain Web Audio, no samples. */

export type VoiceId = 'epiano' | 'piano' | 'organ' | 'strings' | 'pad' | 'pluck' | 'bells' | 'synth';

export interface PartialDef {
  type: OscillatorType;
  /** Frequency multiple of the note. */
  mult: number;
  gain: number;
  /** Detune in cents, for chorus-like width. */
  detune?: number;
}

export interface VoiceDef {
  id: VoiceId;
  label: string;
  partials: PartialDef[];
  /** Seconds to full level. */
  attack: number;
  /** Seconds from full level down to the sustain level. */
  decay: number;
  /** Sustain level as a fraction of full. */
  sustain: number;
  /** Decaying instruments (piano, guitar) keep fading while held. */
  fade: { time: number; to: number } | null;
  /** Seconds to fade out after release. */
  release: number;
  /** Low-pass filter: cutoff = base + vel × velocity, then sweeps to cutoff × end over `time`. */
  filter: { base: number; vel: number; end: number; time: number; q: number };
  /** Overall loudness per note. */
  level: number;
}

export const VOICES: Record<VoiceId, VoiceDef> = {
  epiano: {
    id: 'epiano',
    label: 'Electric piano',
    partials: [
      { type: 'triangle', mult: 1, gain: 1 },
      { type: 'sine', mult: 2, gain: 0.28 },
      { type: 'sine', mult: 1, gain: 0.35, detune: 5 },
    ],
    attack: 0.006,
    decay: 0.5,
    sustain: 0.45,
    fade: { time: 2.5, to: 0.45 },
    release: 0.35,
    filter: { base: 900, vel: 4200, end: 0.35, time: 1.5, q: 0.7 },
    level: 0.22,
  },
  piano: {
    id: 'piano',
    label: 'Grand piano',
    partials: [
      { type: 'triangle', mult: 1, gain: 1 },
      { type: 'sine', mult: 2, gain: 0.45 },
      { type: 'sine', mult: 3, gain: 0.18 },
      { type: 'sine', mult: 4, gain: 0.08 },
      { type: 'sine', mult: 1, gain: 0.3, detune: 3 },
    ],
    attack: 0.003,
    decay: 0.25,
    sustain: 0.5,
    fade: { time: 4, to: 0.04 },
    release: 0.25,
    filter: { base: 1500, vel: 5000, end: 0.25, time: 2, q: 0.5 },
    level: 0.2,
  },
  organ: {
    id: 'organ',
    label: 'Organ',
    partials: [
      { type: 'sine', mult: 0.5, gain: 0.5 },
      { type: 'sine', mult: 1, gain: 1 },
      { type: 'sine', mult: 2, gain: 0.6 },
      { type: 'sine', mult: 3, gain: 0.35 },
      { type: 'sine', mult: 4, gain: 0.25 },
    ],
    attack: 0.01,
    decay: 0.05,
    sustain: 1,
    fade: null,
    release: 0.08,
    filter: { base: 5000, vel: 0, end: 1, time: 1, q: 0.3 },
    level: 0.11,
  },
  strings: {
    id: 'strings',
    label: 'Strings',
    partials: [
      { type: 'sawtooth', mult: 1, gain: 0.6, detune: -8 },
      { type: 'sawtooth', mult: 1, gain: 0.6, detune: 8 },
      { type: 'sawtooth', mult: 2, gain: 0.12 },
    ],
    attack: 0.3,
    decay: 0.5,
    sustain: 0.9,
    fade: null,
    release: 0.9,
    filter: { base: 1400, vel: 1500, end: 1, time: 1, q: 0.5 },
    level: 0.11,
  },
  pad: {
    id: 'pad',
    label: 'Warm pad',
    partials: [
      { type: 'triangle', mult: 1, gain: 1, detune: -6 },
      { type: 'triangle', mult: 1, gain: 1, detune: 6 },
      { type: 'sine', mult: 0.5, gain: 0.5 },
    ],
    attack: 0.6,
    decay: 1,
    sustain: 0.8,
    fade: null,
    release: 1.5,
    filter: { base: 1000, vel: 800, end: 0.8, time: 3, q: 0.5 },
    level: 0.13,
  },
  pluck: {
    id: 'pluck',
    label: 'Guitar pluck',
    partials: [
      { type: 'sawtooth', mult: 1, gain: 0.5 },
      { type: 'triangle', mult: 1, gain: 0.8 },
      { type: 'sine', mult: 2, gain: 0.2 },
    ],
    attack: 0.002,
    decay: 0.15,
    sustain: 0.35,
    fade: { time: 1.8, to: 0.02 },
    release: 0.2,
    filter: { base: 2500, vel: 3000, end: 0.12, time: 0.4, q: 1 },
    level: 0.2,
  },
  bells: {
    id: 'bells',
    label: 'Bells',
    partials: [
      { type: 'sine', mult: 1, gain: 1 },
      { type: 'sine', mult: 2.76, gain: 0.25 },
      { type: 'sine', mult: 4, gain: 0.3 },
      { type: 'sine', mult: 5.4, gain: 0.1 },
    ],
    attack: 0.002,
    decay: 0.4,
    sustain: 0.5,
    fade: { time: 3.5, to: 0.03 },
    release: 0.6,
    filter: { base: 8000, vel: 0, end: 1, time: 1, q: 0.3 },
    level: 0.16,
  },
  synth: {
    id: 'synth',
    label: 'Synth',
    partials: [
      { type: 'square', mult: 1, gain: 0.5 },
      { type: 'sawtooth', mult: 1, gain: 0.6, detune: 7 },
    ],
    attack: 0.01,
    decay: 0.3,
    sustain: 0.6,
    fade: null,
    release: 0.3,
    filter: { base: 700, vel: 3500, end: 0.4, time: 0.6, q: 4 },
    level: 0.11,
  },
};

export const VOICE_IDS = Object.keys(VOICES) as VoiceId[];

/** The sounds a player can pick for their own keyboard (in Settings and in the bar at the top). */
export const PLAYER_VOICES: readonly VoiceId[] = ['piano', 'epiano', 'bells', 'organ', 'pluck'];

export function isVoiceId(v: unknown): v is VoiceId {
  return typeof v === 'string' && v in VOICES;
}
