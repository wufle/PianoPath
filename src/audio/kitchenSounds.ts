/**
 * Sounds of the Chord Chef kitchen, all made with Web Audio: plops, sizzles,
 * bells, coins, munching, customers humming their chord and a soft kitchen
 * beat of knives and shakers. Bells and coins are tuned to the chord just
 * cooked, so nothing ever clashes with what the player plays.
 */
import { markAppSounding } from '../input/bus';
import type { Guest } from '../music/chef';
import { synth } from './synth';
import { VOICES, type VoiceDef } from './voices';

/** How each customer sounds: speed of the recorded voice, and the octave they hum in. */
export const GUEST_VOICES: Record<Guest, { rate: number; octave: number }> = {
  bear: { rate: 0.84, octave: 0 },
  bunny: { rate: 1.24, octave: 1 },
  frog: { rate: 0.92, octave: 0 },
  cat: { rate: 1.12, octave: 1 },
  penguin: { rate: 1.18, octave: 1 },
  fox: { rate: 1.04, octave: 0 },
  pig: { rate: 1.08, octave: 1 },
  owl: { rate: 0.95, octave: 0 },
  critic: { rate: 0.8, octave: 0 },
};

/** A soft closed-mouth "mmm". */
const HUM: VoiceDef = {
  ...VOICES.bells,
  label: 'Hum',
  partials: [
    { type: 'triangle', mult: 1, gain: 1 },
    { type: 'sine', mult: 1, gain: 0.5, detune: 9 },
    { type: 'sine', mult: 2, gain: 0.18 },
  ],
  attack: 0.07,
  decay: 0.2,
  sustain: 0.8,
  fade: null,
  release: 0.25,
  filter: { base: 1300, vel: 900, end: 1, time: 1, q: 0.5 },
  level: 0.11,
};

let noise: AudioBuffer | null = null;

interface Hit {
  at?: number;
  length: number;
  gain: number;
  freq: number;
  type?: BiquadFilterType;
  q?: number;
  /** Filter slides to this frequency. */
  to?: number;
}

/** A burst of filtered noise: the raw material of chops, crumbs and sizzles. */
function hiss({ at = 0, length, gain, freq, type = 'bandpass', q = 1, to }: Hit): void {
  const g = synth.graph();
  if (!g) return;
  const { ctx } = g;
  if (!noise || noise.sampleRate !== ctx.sampleRate) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + 0.005 + at;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + length);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(gain, t + Math.min(0.004, length / 4));
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(f).connect(env).connect(g.dry);
  src.start(t, Math.random() * 0.8);
  src.stop(t + length + 0.02);
}

/** A tone sliding from one pitch to another. */
function slide(from: number, to: number, length: number, gain: number, type: OscillatorType = 'sine', at = 0): void {
  const g = synth.graph();
  if (!g) return;
  const { ctx } = g;
  const t = ctx.currentTime + 0.005 + at;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(env).connect(g.dry);
  o.start(t);
  o.stop(t + length + 0.02);
}

function bell(midi: number, at: number, velocity: number, length = 0.5): void {
  if (synth.suspended) return;
  synth.tone(VOICES.bells, midi, synth.now() + 0.01 + at, length, velocity);
  markAppSounding(midi, at + length);
}

/** The same note names, two octaves up from middle C or so. */
const high = (midi: number, octaves = 6) => 12 * (octaves + 1) + (midi % 12);

export const kitchen = {
  /** An ingredient lands in the dish. */
  plop(): void {
    slide(210, 420, 0.07, 0.07, 'sine', 0.24);
    hiss({ at: 0.24, length: 0.05, gain: 0.05, freq: 900 });
  },

  /** Every ingredient is in: a sizzle, a ding in the chord's own key. */
  done(keys: readonly number[], together: boolean): void {
    for (let i = 0; i < 9; i++)
      hiss({ at: 0.02 + i * 0.045 + Math.random() * 0.02, length: 0.07, gain: 0.035, freq: 5200, type: 'highpass' });
    const root = high(keys[0]!);
    bell(root, 0.3, 78, 0.9);
    if (together) {
      bell(high(keys[1] ?? keys[0]!), 0.38, 58, 0.8);
      bell(high(keys[2] ?? keys[0]!), 0.46, 58, 0.8);
    }
    hiss({ at: 0.52, length: 0.3, gain: 0.05, freq: 500, to: 2400 }); // the plate slides away
  },

  /** Munching, one bite per layer, then coins in the jar. */
  eat(keys: readonly number[], bites: number): void {
    for (let i = 0; i <= bites; i++) {
      hiss({ at: 1.05 + i * 0.2, length: 0.06, gain: 0.12, freq: 1500, q: 0.8 });
      hiss({ at: 1.1 + i * 0.2, length: 0.05, gain: 0.08, freq: 900, q: 0.8 });
    }
    const start = 1.05 + (bites + 1) * 0.2 + 0.4;
    keys.slice(0, 4).forEach((k, i) => bell(high(k, 6) + (i === 3 ? 12 : 0), start + i * 0.08, 46, 0.3));
  },

  /** The wrong thing lands in the pan. */
  clonk(): void {
    slide(190, 82, 0.2, 0.2, 'triangle', 0.22);
    hiss({ at: 0.22, length: 0.09, gain: 0.14, freq: 380, q: 0.8 });
    hiss({ at: 0.27, length: 0.4, gain: 0.05, freq: 2600, to: 500 }); // a puff of smoke
  },

  /** Right notes, wrong way up. */
  flip(): void {
    slide(300, 520, 0.14, 0.08, 'triangle');
    slide(520, 300, 0.16, 0.08, 'triangle', 0.15);
  },

  /** The little bell on the door. */
  door(): void {
    for (const [at, f] of [
      [0, 2650],
      [0.07, 3150],
      [0.16, 2650],
      [0.26, 3500],
    ] as const)
      slide(f, f * 0.995, 0.32, 0.022, 'sine', at);
  },

  /** Someone gives up and goes. */
  sigh(rate: number): void {
    slide(420 * rate, 210 * rate, 0.55, 0.1, 'triangle');
    hiss({ length: 0.5, gain: 0.04, freq: 1100, to: 500 });
  },

  /** A customer hums the chord: note by note, then all together. Returns how long it takes. */
  hum(notes: readonly number[], guest: Guest, delay = 0, slow = false): number {
    if (synth.suspended) return 0;
    const up = GUEST_VOICES[guest].octave * 12;
    const step = slow ? 0.42 : 0.16;
    const hold = slow ? 1.5 : 0.8;
    const t = synth.now() + 0.02 + delay;
    const vel = slow ? 100 : 62;
    notes.forEach((m, i) => {
      if (slow) synth.tone(HUM, m + up, t + i * step, step * 0.92, vel);
      synth.tone(HUM, m + up, t + (slow ? notes.length * step + 0.08 : i * 0.03), hold, vel * 0.9);
      markAppSounding(m + up, delay + notes.length * step + hold);
    });
    return slow ? notes.length * step + hold : hold;
  },

  /** The critic's menu played back as the tune it makes. Returns how long it takes. */
  feast(chords: readonly (readonly number[])[], delay: number): number {
    const beat = 0.62;
    if (synth.suspended) return 0;
    const t = synth.now() + delay;
    chords.forEach((keys, i) => {
      const at = t + i * beat;
      const last = i === chords.length - 1;
      synth.playChord([keys[0]! - 24, keys[0]! - 12], last ? 1.8 : beat, at, 74);
      synth.playChord(keys, last ? 1.8 : beat * 0.95, at, 78);
      keys.forEach((k, j) => synth.tone(VOICES.bells, k + 12, at + j * (beat / keys.length), 0.3, 48));
      keys.forEach((k) => [k, k + 12].forEach((m) => markAppSounding(m, delay + i * beat + 2)));
    });
    return chords.length * beat + 1.2;
  },
};

/**
 * The kitchen beat: chopping on a board, a shaker of salt, a soft thump from
 * the oven door. It keeps time by the audio clock; call `tick` often.
 */
export class KitchenBeat {
  private next = 0;
  private step = 0;

  /** Schedule whatever is due soon. `rush` 0–1 makes it faster and busier. */
  tick(rush: number): void {
    const g = synth.graph();
    if (!g) return;
    const now = g.ctx.currentTime;
    // First time, or back from a pause: start on the beat.
    if (this.next < now - 0.2) {
      this.next = now + 0.08;
      this.step = 0;
    }
    const sixteenth = 60 / (92 + rush * 22) / 4;
    while (this.next < now + 0.12) {
      const at = this.next - now;
      const s = this.step % 16;
      const swing = s % 2 ? sixteenth * 0.22 : 0;
      if (s % 8 === 0) slide(105, 52, 0.16, 0.13, 'sine', at);
      if (s % 2 === 0 || rush > 0.55)
        hiss({ at: at + swing, length: 0.04, gain: s % 4 === 2 ? 0.022 : 0.012, freq: 7500, type: 'highpass' });
      if ([4, 12].includes(s)) this.chop(at, 0.07);
      if ([7, 10, 15].includes(s)) this.chop(at + swing, 0.03);
      if (rush > 0.4 && [13, 14].includes(s)) this.chop(at + swing, 0.035);
      // A spoon on a glass now and then.
      if (this.step % 64 === 58) slide(2900, 2890, 0.18, 0.012, 'sine', at);
      this.next += sixteenth;
      this.step++;
    }
  }

  private chop(at: number, gain: number): void {
    hiss({ at, length: 0.035, gain, freq: 1250, q: 3 });
    slide(760, 520, 0.04, gain * 0.6, 'triangle', at);
  }
}
