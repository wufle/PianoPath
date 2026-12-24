/**
 * Frog Leap's sounds, all made here (no recordings): croaks, plops, splashes,
 * a chime for each firefly, the frog choir's voice, and the pond around it
 * (lapping water, birds in the morning, crickets and far-off frogs at night).
 *
 * They stay soft and mostly unpitched, so the interval the player just played
 * is always the clearest thing to hear.
 */
import { markAppSounding, micGate } from '../input/bus';
import { synth } from './synth';
import { VOICES, type VoiceDef } from './voices';

/** The choir: a round, reedy "ohm" with a little wobble between its two halves. */
const CHOIR: VoiceDef = {
  ...VOICES.bells,
  label: 'Frog choir',
  partials: [
    { type: 'triangle', mult: 1, gain: 1 },
    { type: 'sawtooth', mult: 1, gain: 0.22, detune: 9 },
    { type: 'sine', mult: 0.5, gain: 0.5 },
    { type: 'sine', mult: 2, gain: 0.18 },
  ],
  attack: 0.018,
  decay: 0.16,
  sustain: 0.5,
  fade: null,
  release: 0.16,
  filter: { base: 1500, vel: 1200, end: 0.45, time: 0.3, q: 2.2 },
  level: 0.13,
};

let noiseBuffer: AudioBuffer | null = null;
function noise(ctx: AudioContext): AudioBuffer {
  if (!noiseBuffer || noiseBuffer.sampleRate !== ctx.sampleRate) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

/** A tone that slides from one pitch to another and fades. */
function blip(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  from: number,
  to: number,
  dur: number,
  gain: number,
  type: OscillatorType = 'sine',
) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.012, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** Filtered noise with a falling filter: water. */
function wash(ctx: AudioContext, out: AudioNode, at: number, dur: number, gain: number, from: number, to: number) {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 0.7;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(out);
  src.start(at, Math.random() * 2);
  src.stop(at + dur + 0.02);
}

/** One syllable of a croak: a buzzy pulse through two "mouth" filters. */
function croakPart(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  pitch: number,
  dur: number,
  gain: number,
  mouth: number,
) {
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(pitch * 0.9, at);
  o.frequency.linearRampToValueAtTime(pitch * 1.25, at + dur);
  // The throat flutters: that's what makes it a croak and not a buzz.
  const flutter = ctx.createGain();
  flutter.gain.value = 0.55;
  const lfo = ctx.createOscillator();
  lfo.type = 'square';
  lfo.frequency.value = 42;
  const depth = ctx.createGain();
  depth.gain.value = 0.45;
  lfo.connect(depth).connect(flutter.gain);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.02);
  env.gain.setValueAtTime(gain, at + dur * 0.6);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(flutter);
  for (const [freq, q, g] of [
    [mouth, 6, 1],
    [mouth * 2.3, 8, 0.45],
  ] as const) {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const mixer = ctx.createGain();
    mixer.gain.value = g;
    flutter.connect(bp).connect(mixer).connect(env);
  }
  env.connect(out);
  o.start(at);
  lfo.start(at);
  o.stop(at + dur + 0.02);
  lfo.stop(at + dur + 0.02);
}

/** Keep the microphone from taking an effect for a note. */
function deafen(ms: number) {
  micGate.until = Math.max(micGate.until, performance.now() + ms);
}

export const pondSounds = {
  /** Rib-bit! `size` below 1 is a smaller, higher frog. */
  croak(size = 1, loud = 1) {
    const g = synth.graph();
    if (!g) return;
    deafen(420);
    const t = g.ctx.currentTime + 0.01;
    croakPart(g.ctx, g.master, t, 105 / size, 0.11, 0.5 * loud, 620 / size);
    croakPart(g.ctx, g.master, t + 0.15, 135 / size, 0.16, 0.6 * loud, 980 / size);
  },
  /** Feet landing on a wet leaf. */
  land() {
    const g = synth.graph();
    if (!g) return;
    const t = g.ctx.currentTime + 0.003;
    blip(g.ctx, g.master, t, 210, 95, 0.09, 0.16);
    wash(g.ctx, g.master, t, 0.09, 0.07, 2600, 500);
    blip(g.ctx, g.master, t + 0.05, 520, 1050, 0.05, 0.035);
  },
  splash() {
    const g = synth.graph();
    if (!g) return;
    deafen(380);
    const t = g.ctx.currentTime + 0.003;
    wash(g.ctx, g.master, t, 0.55, 0.2, 5200, 420);
    wash(g.ctx, g.master, t + 0.12, 0.5, 0.075, 8000, 1500);
    blip(g.ctx, g.master, t, 260, 70, 0.16, 0.18);
    // Bubbles coming up.
    for (let i = 0; i < 6; i++) {
      const f = 380 + Math.random() * 500;
      blip(g.ctx, g.master, t + 0.25 + i * 0.07 + Math.random() * 0.03, f, f * 1.9, 0.055, 0.05);
    }
  },
  /** A firefly reaches the jar. */
  fly(golden: boolean) {
    const now = synth.now();
    const notes = golden ? [91, 96, 103] : [96, 103];
    notes.forEach((m, i) => {
      synth.tone(VOICES.bells, m, now + i * 0.06, 0.12, 26);
      markAppSounding(m, 0.4);
    });
  },
  /** One note of the crossing, sung by a frog. */
  sing(midi: number, seconds: number) {
    synth.tone(CHOIR, midi, synth.now(), seconds, 105);
    synth.tone(CHOIR, midi - 12, synth.now(), seconds, 45);
    markAppSounding(midi, seconds + 0.2);
    markAppSounding(midi - 12, seconds + 0.2);
  },
  /** The whole choir at the end: a major chord on the home note. */
  chord(root: number) {
    [root - 12, root, root + 4, root + 7, root + 12].forEach((m, i) => {
      synth.tone(CHOIR, m, synth.now() + i * 0.035, 0.9, 78);
      markAppSounding(m, 1.4);
    });
  },
};

/**
 * The pond in the background. Returns a function that stops it. Nothing plays
 * until the browser allows sound, so it keeps trying.
 */
export function startPondAmbience(sky: 'morning' | 'sunset' | 'night'): () => void {
  let stopWater: (() => void) | null = null;
  let bus: GainNode | null = null;
  let stopped = false;

  const begin = () => {
    const g = synth.graph();
    if (!g || bus) return;
    const { ctx } = g;
    bus = ctx.createGain();
    bus.gain.setValueAtTime(0, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(1.5, ctx.currentTime + 2);
    bus.connect(g.master);
    // Lapping water: low noise that swells and fades, slowly.
    const src = ctx.createBufferSource();
    src.buffer = noise(ctx);
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const level = ctx.createGain();
    level.gain.value = 0.022;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.21;
    const depth = ctx.createGain();
    depth.gain.value = 0.012;
    lfo.connect(depth).connect(level.gain);
    src.connect(lp).connect(level).connect(bus);
    src.start();
    lfo.start();
    stopWater = () => {
      src.stop();
      lfo.stop();
    };
  };

  /** Now and then something chirps. */
  const tick = () => {
    begin();
    const g = synth.graph();
    if (!g || !bus || document.hidden) return;
    const { ctx } = g;
    const t = ctx.currentTime + 0.05;
    const r = Math.random();
    if (sky === 'morning' && r < 0.3) {
      const f = 2500 + Math.random() * 1300;
      const n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) blip(ctx, bus, t + i * 0.13, f * (1 + (i % 2) * 0.16), f * 0.86, 0.08, 0.012);
    } else if (sky !== 'morning' && r < 0.55) {
      const f = 4300 + Math.random() * 300;
      for (let i = 0; i < 7; i++) blip(ctx, bus, t + i * 0.055, f, f * 0.99, 0.035, 0.007);
    } else if (sky !== 'morning' && r < 0.68) {
      croakPart(ctx, bus, t, 90 + Math.random() * 60, 0.13, 0.035, 500);
      croakPart(ctx, bus, t + 0.18, 120, 0.15, 0.035, 700);
    } else if (r > 0.9) {
      blip(ctx, bus, t, 320, 760, 0.07, 0.03);
    }
  };
  tick();
  const timer = window.setInterval(() => !stopped && tick(), 900);

  return () => {
    stopped = true;
    clearInterval(timer);
    if (!bus) return;
    const g = synth.graph();
    const now = g?.ctx.currentTime ?? 0;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(0, now, 0.15);
    const [b, stop] = [bus, stopWater];
    setTimeout(() => {
      stop?.();
      b.disconnect();
    }, 900);
  };
}
