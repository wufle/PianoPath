/**
 * Frog Leap's sounds, all made here (no recordings): croaks, splashes, the
 * gator's growl and snap, night-time swamp noises, and the drum machine that
 * drives a run and drops the remix at the end.
 *
 * During a run it's drums and noises only, no tunes, so the interval the player
 * just played is always the clearest thing to hear.
 */
import { markAppSounding, micGate } from '../input/bus';
import { synth } from './synth';
import { VOICES, type VoiceDef } from './voices';

/** The lead in the remix: a fat, slightly dirty synth. */
const LEAD: VoiceDef = {
  ...VOICES.synth,
  label: 'Remix lead',
  partials: [
    { type: 'sawtooth', mult: 1, gain: 0.6, detune: -9 },
    { type: 'sawtooth', mult: 1, gain: 0.6, detune: 9 },
    { type: 'square', mult: 0.5, gain: 0.3 },
  ],
  attack: 0.006,
  decay: 0.16,
  sustain: 0.5,
  release: 0.14,
  filter: { base: 1300, vel: 3800, end: 0.35, time: 0.25, q: 3 },
  level: 0.1,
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
  /** The gator, somewhere behind you. */
  growl() {
    const g = synth.graph();
    if (!g) return;
    deafen(900);
    const t = g.ctx.currentTime + 0.01;
    croakPart(g.ctx, g.master, t, 46, 0.8, 0.9, 210);
    croakPart(g.ctx, g.master, t + 0.05, 61, 0.7, 0.5, 340);
  },
  /** Jaws. */
  snap() {
    const g = synth.graph();
    if (!g) return;
    deafen(900);
    const t = g.ctx.currentTime + 0.3;
    wash(g.ctx, g.master, t - 0.28, 0.3, 0.12, 700, 4200);
    wash(g.ctx, g.master, t, 0.05, 0.28, 7000, 1800);
    blip(g.ctx, g.master, t, 190, 38, 0.28, 0.34);
    wash(g.ctx, g.master, t + 0.03, 0.9, 0.22, 3800, 240);
    // Swallowed.
    blip(g.ctx, g.master, t + 1.05, 170, 60, 0.16, 0.22);
    blip(g.ctx, g.master, t + 1.24, 120, 260, 0.09, 0.12);
  },
  /** The multiplier goes up. */
  levelUp(step: number) {
    const g = synth.graph();
    if (!g) return;
    deafen(300);
    const t = g.ctx.currentTime + 0.005;
    wash(g.ctx, g.master, t, 0.35, 0.09, 1200, 9000);
    for (let i = 0; i < step; i++) blip(g.ctx, g.master, t + i * 0.06, 500, 1500, 0.07, 0.06, 'square');
  },
  /** A firefly reaches the jar. */
  fly(golden: boolean) {
    const g = synth.graph();
    if (!g) return;
    const t = g.ctx.currentTime + 0.003;
    blip(g.ctx, g.master, t, 1900, 3400, 0.05, 0.03, 'triangle');
    if (golden) blip(g.ctx, g.master, t + 0.06, 2400, 4200, 0.07, 0.03, 'triangle');
  },
};

/** Beats a minute. Half a beat is one note of the remix. */
const BPM = 112;
export const REMIX_NOTE = 60 / BPM / 2;
/** Drums sit under the player's piano. */
const BEAT_LEVEL = 0.62;
/** 16 steps to the bar: which drums play, by how hot the streak is (0–3). Upper case hits harder. */
const GROOVES = [
  { kick: 'X.....x...x.....', snare: '........o.......', hat: 'x...x...x...x...' },
  { kick: 'X.....x...X.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' },
  { kick: 'X..x..X...X..x..', snare: '....X.......X..o', hat: 'x.xxx.x.x.xxx.xx' },
  { kick: 'X..x..X.x.X..x.x', snare: '....X..o....X.oo', hat: 'xxxxx.xxxxxxxoxo' },
] as const;

/**
 * The beat under a run. It gets busier with the streak (`heat`), thumps like a
 * heart when the gator is close (`scare`), ducks for listening, and plays the
 * finished run back as a remix.
 */
export class SwampBeat {
  private bus: GainNode | null = null;
  private timer = 0;
  private nextAt = 0;
  private step = 0;
  heat = 0;
  scare = 0;
  private stopped = false;
  private remixing = false;
  private tuneOut: GainNode | null = null;
  /** Until when the remix keeps the microphone shut. */
  private gate = 0;

  start() {
    const tick = () => {
      const g = synth.graph();
      if (!g || this.stopped || document.hidden) return;
      if (!this.bus) {
        this.bus = g.ctx.createGain();
        this.bus.gain.value = BEAT_LEVEL;
        this.bus.connect(g.master);
      }
      const now = g.ctx.currentTime;
      if (this.nextAt < now) this.nextAt = now + 0.06;
      while (this.nextAt < now + 0.18) {
        this.playStep(g.ctx, this.bus, this.nextAt);
        this.nextAt += REMIX_NOTE / 2;
        this.step++;
      }
    };
    tick();
    this.timer = window.setInterval(tick, 45);
  }

  private playStep(ctx: AudioContext, out: AudioNode, at: number) {
    const i = this.step % 16;
    const groove = GROOVES[this.remixing ? 3 : Math.min(3, this.heat)]!;
    const k = groove.kick[i];
    if (k !== '.') blip(ctx, out, at, 135, 44, 0.24, k === 'X' ? 0.42 : 0.26);
    const s = groove.snare[i];
    if (s !== '.') {
      wash(ctx, out, at, 0.13, s === 'X' ? 0.17 : 0.06, 7500, 1300);
      if (s === 'X') blip(ctx, out, at, 230, 150, 0.09, 0.12);
    }
    const h = groove.hat[i];
    if (h !== '.') this.hat(ctx, out, at, h === 'o' ? 0.13 : 0.035);
    // A heartbeat when it's right behind you.
    if (this.scare > 0 && !this.remixing && (i % 8 === 0 || i % 8 === 2))
      blip(ctx, out, at, 78, 40, 0.2, 0.3 * this.scare);
  }

  private hat(ctx: AudioContext, out: AudioNode, at: number, dur: number) {
    const src = ctx.createBufferSource();
    src.buffer = noise(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(hp).connect(g).connect(out);
    src.start(at, Math.random() * 2);
    src.stop(at + dur + 0.01);
  }

  /** Drop out for a moment so a hop can be heard. */
  duck(seconds: number) {
    const g = synth.graph();
    if (!g || !this.bus) return;
    const t = g.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setTargetAtTime(0.12, t, 0.03);
    this.bus.gain.setTargetAtTime(BEAT_LEVEL, t + seconds, 0.12);
  }

  /**
   * The run as a tune over the full beat with a sub bass. Returns the seconds
   * until its first note, so the picture can keep time (each note is REMIX_NOTE).
   */
  remix(tune: readonly number[]): number {
    const g = synth.graph();
    if (!g) return 0.6;
    this.remixing = true;
    // Its own way out, so the tune stops too if the player leaves half-way.
    const out = g.ctx.createGain();
    out.connect(g.master);
    this.tuneOut = out;
    this.step = 0;
    this.nextAt = g.ctx.currentTime + 0.5;
    const t0 = this.nextAt;
    const root = tune[0]!;
    tune.forEach((m, i) => {
      const at = t0 + i * REMIX_NOTE;
      synth.tone(LEAD, m, at, REMIX_NOTE * 0.8, 100, out);
      markAppSounding(m, at - synth.now() + REMIX_NOTE + 0.2);
      if (i % 4 === 0 || i % 8 === 3)
        blip(g.ctx, out, at, 65.4 * 2 ** ((root % 12) / 12), 63 * 2 ** ((root % 12) / 12), 0.42, 0.22);
    });
    const end = t0 + tune.length * REMIX_NOTE;
    [root, root + 7, root + 12].forEach((m) => {
      synth.tone(LEAD, m, end, 0.9, 85, out);
      markAppSounding(m, end - synth.now() + 1.2);
    });
    this.gate = performance.now() + (end - synth.now() + 1) * 1000;
    micGate.until = Math.max(micGate.until, this.gate);
    return t0 - g.ctx.currentTime;
  }

  stop(fade = 0.12) {
    if (this.stopped) return;
    this.stopped = true;
    clearInterval(this.timer);
    if (this.gate && micGate.until === this.gate) micGate.until = performance.now() + 300;
    const g = synth.graph();
    if (!g) return;
    for (const out of [this.bus, this.tuneOut]) {
      if (!out) continue;
      out.gain.cancelScheduledValues(g.ctx.currentTime);
      out.gain.setTargetAtTime(0, g.ctx.currentTime, fade);
      setTimeout(() => out.disconnect(), fade * 8000 + 300);
    }
  }
}

/**
 * The swamp in the background. Returns a function that stops it. Nothing plays
 * until the browser allows sound, so it keeps trying.
 */
export function startPondAmbience(): () => void {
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
    if (r < 0.55) {
      const f = 4300 + Math.random() * 300;
      for (let i = 0; i < 7; i++) blip(ctx, bus, t + i * 0.055, f, f * 0.99, 0.035, 0.007);
    } else if (r < 0.68) {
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
