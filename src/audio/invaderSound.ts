/**
 * Note Invaders' sounds, all made here: the march (four low thumps, faster as
 * the invaders get close), the invaders singing their notes, the cannon, the
 * explosions, shields, specials and the end of a wave.
 *
 * The player's piano note is the shot itself, so the laser sits on top of it,
 * short and bright. While the microphone listens, pitched effects are left out
 * and the noisy ones shut the mic for a moment; the singing is marked so the
 * mic never takes it for the player.
 */
import { markAppSounding, micGate } from '../input/bus';
import type { InvaderKind } from '../music/invaders';
import { synth } from './synth';
import { VOICES, type VoiceDef } from './voices';

/** The invaders' singing voice: a hollow, slightly detuned "ooo" with a bit of buzz. */
const SINGING: VoiceDef = {
  ...VOICES.bells,
  label: 'Invader',
  partials: [
    { type: 'sine', mult: 1, gain: 1 },
    { type: 'triangle', mult: 1, gain: 0.4, detune: 22 },
    { type: 'square', mult: 1, gain: 0.06, detune: -9 },
    { type: 'sine', mult: 2, gain: 0.1 },
  ],
  attack: 0.02,
  decay: 0.1,
  sustain: 0.65,
  fade: null,
  release: 0.1,
  filter: { base: 2200, vel: 2000, end: 0.8, time: 0.3, q: 1.2 },
  level: 0.24,
};

/** The march's four steps, falling, like footsteps. */
const MARCH = [62, 56, 51, 47];

export class InvaderSound {
  private noise: AudioBuffer | null = null;
  /** All game sounds on (the speaker button). */
  on = true;
  /** The microphone is listening: no pitched effects. */
  mic = false;

  private get now(): number | null {
    return synth.graph()?.ctx.currentTime ?? null;
  }

  private deafen(ms: number): void {
    micGate.until = Math.max(micGate.until, performance.now() + ms);
  }

  private hiss(at: number, dur: number, gain: number, from: number, to: number, q = 0.8, type: BiquadFilterType = 'bandpass'): void {
    const g = synth.graph();
    if (!g) return;
    const { ctx, master } = g;
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.012, dur / 3));
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(env).connect(master);
    src.start(at, Math.random());
    src.stop(at + dur + 0.02);
    src.onended = () => env.disconnect();
  }

  private slide(at: number, freqs: readonly number[], dur: number, gain: number, type: OscillatorType, cut = 5000): void {
    const g = synth.graph();
    if (!g) return;
    const { ctx, master } = g;
    const o = ctx.createOscillator();
    o.type = type;
    freqs.forEach((f, i) => {
      if (i === 0) o.frequency.setValueAtTime(f, at);
      else o.frequency.exponentialRampToValueAtTime(f, at + (dur * i) / (freqs.length - 1));
    });
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cut;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(lp).connect(env).connect(master);
    o.start(at);
    o.stop(at + dur + 0.02);
    o.onended = () => env.disconnect();
  }

  /** One step of the march: a low thump, below anything the mic listens for. */
  march(beat: number, loudness: number): void {
    const t = this.now;
    if (t === null || !this.on) return;
    const f = 440 * 2 ** ((MARCH[beat % 4]! - 69 - 24) / 12);
    this.slide(t, [f * 1.6, f, f * 0.8], 0.16, 0.22 + 0.2 * loudness, 'sine', 400);
    this.hiss(t, 0.05, 0.04 + 0.05 * loudness, 300, 120, 1, 'lowpass');
  }

  /** The invader in front sings its note; loudness 0–1. */
  sing(midi: number, loudness: number): void {
    const t = this.now;
    if (t === null || !this.on) return;
    const dur = 0.22;
    synth.tone(SINGING, midi, t, dur, Math.round(25 + 100 * loudness));
    markAppSounding(midi, dur + 0.15);
  }

  /** The formation sings its whole tune once as it arrives. */
  singTune(midis: readonly number[]): void {
    const t = this.now;
    if (t === null || !this.on) return;
    midis.forEach((m, k) => {
      synth.tone(SINGING, m, t + 0.15 + k * 0.28, 0.22, 90);
      markAppSounding(m, 0.15 + k * 0.28 + 0.4);
    });
  }

  /** The shot: a bright downward zap on top of the piano note, and the pop of the invader. */
  zap(kind: InvaderKind, boss: boolean): void {
    const t = this.now;
    if (t === null || !this.on) return;
    if (!this.mic) {
      this.slide(t, [2400, 900, 320], 0.13, 0.07, 'square', 4500);
      this.slide(t, [3600, 1400], 0.08, 0.04, 'sawtooth', 6000);
    }
    this.deafen(220);
    // The pop: a burst of noise, bigger for formation notes.
    this.hiss(t + 0.04, boss ? 0.35 : 0.22, boss ? 0.32 : 0.22, 2400, 160, 0.7);
    this.slide(t + 0.04, [160, 45], boss ? 0.3 : 0.2, 0.3, 'sine', 300);
    if (kind !== 'normal' && !this.mic) this.pickup(kind, t + 0.08);
  }

  private pickup(kind: InvaderKind, t: number): void {
    if (kind === 'gold') [1568, 2093, 2637].forEach((f, i) => this.slide(t + i * 0.05, [f, f], 0.12, 0.05, 'square'));
    if (kind === 'repair') this.slide(t, [440, 880, 1320], 0.3, 0.08, 'triangle');
    if (kind === 'ice') {
      this.hiss(t, 0.6, 0.08, 6000, 9000, 4, 'highpass');
      [2637, 3136, 2349].forEach((f, i) => this.slide(t + i * 0.07, [f, f * 0.99], 0.25, 0.03, 'sine'));
    }
  }

  /** A wrong key: the cannon chokes. */
  jam(): void {
    const t = this.now;
    if (t === null || !this.on) return;
    this.deafen(300);
    this.slide(t, [140, 90], 0.22, 0.14, 'sawtooth', 700);
    this.hiss(t, 0.18, 0.1, 900, 400, 2);
  }

  /** A shield goes: crunch, and a falling whine. */
  shield(): void {
    const t = this.now;
    if (t === null || !this.on) return;
    this.deafen(700);
    this.hiss(t, 0.55, 0.36, 3000, 90, 0.6);
    this.slide(t, [90, 38], 0.5, 0.4, 'sine', 300);
    if (!this.mic) this.slide(t + 0.05, [1400, 300], 0.5, 0.04, 'sawtooth', 2500);
  }

  /** The streak's multiplier goes up. */
  levelUp(multiplier: number): void {
    const t = this.now;
    if (t === null || !this.on || this.mic) return;
    for (let i = 0; i < multiplier; i++) this.slide(t + i * 0.05, [700 + i * 200, 1500 + i * 260], 0.07, 0.05, 'square');
    this.hiss(t, 0.25, 0.05, 2000, 9000, 1, 'highpass');
  }

  /** A wave cleared: a rising sweep; with a sparkle on top when it was perfect. */
  cleared(perfect: boolean): void {
    const t = this.now;
    if (t === null || !this.on) return;
    this.deafen(900);
    this.hiss(t, 0.8, 0.12, 400, 6000, 1.5);
    if (!this.mic && perfect) [1047, 1319, 1568, 2093].forEach((f, i) => this.slide(t + 0.3 + i * 0.07, [f, f], 0.18, 0.05, 'square'));
  }

  /** The base goes down. */
  lost(): void {
    const t = this.now;
    if (t === null || !this.on) return;
    this.deafen(1500);
    this.hiss(t, 1.4, 0.4, 2000, 60, 0.5);
    this.slide(t, [120, 30], 1.3, 0.45, 'sine', 250);
  }
}
