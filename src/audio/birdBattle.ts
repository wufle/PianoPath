/**
 * Echo Parrot's sound: the drum loop (patterns in music/parrotBeats.ts, played
 * by the jam band's instruments), the birds' singing voices, the sounds the
 * player can unlock, and the noises of a battle (record scratch, plucked
 * feathers, air horn), all made here.
 *
 * Everything is booked on the audio clock for the moment it will be *heard*, so
 * the picture, the drums and the player's presses share one beat. While the
 * microphone listens only drums play, and it's shut while a rival sings.
 */
import { markAppSounding, micGate } from '../input/bus';
import type { LeadSoundId, Rival, RivalId, TuneNote } from '../music/parrot';
import { beatStep, soundsFor } from '../music/parrotBeats';
import { JamSound } from './jam/sound';
import { getInstrument } from './jam/instruments';
import { synth } from './synth';
import { audioTimeAt } from './trainSound';
import { VOICES, type VoiceDef } from './voices';

const LOOKAHEAD = 0.25;
/** The band sits under the birds and the player. */
const BAND = 0.25;
const BAND_WHILE_SINGING = 0.17;

const voice = (def: Partial<VoiceDef>): VoiceDef => ({
  ...VOICES.bells,
  attack: 0.02,
  decay: 0.15,
  sustain: 0.75,
  fade: null,
  release: 0.12,
  filter: { base: 6000, vel: 0, end: 1, time: 1, q: 0.3 },
  level: 0.2,
  ...def,
});

/**
 * How each bird sings. Clear pitch first, character second: these have to be
 * copied by ear. Levels were set by measuring, so they're all about as loud.
 */
const SONG: Record<RivalId, VoiceDef> = {
  // A hollow coo.
  crumbs: voice({
    partials: [
      { type: 'sine', mult: 1, gain: 1 },
      { type: 'triangle', mult: 1, gain: 0.5, detune: 8 },
      { type: 'sine', mult: 2, gain: 0.25 },
    ],
    attack: 0.035,
    level: 0.26,
  }),
  // A honk.
  gary: voice({
    partials: [
      { type: 'sawtooth', mult: 1, gain: 0.7 },
      { type: 'square', mult: 1, gain: 0.35, detune: 7 },
    ],
    filter: { base: 1900, vel: 0, end: 0.55, time: 0.25, q: 3 },
    level: 0.37,
  }),
  // A hoot through a synth.
  hoot: voice({
    partials: [
      { type: 'triangle', mult: 1, gain: 1 },
      { type: 'square', mult: 1, gain: 0.18, detune: -6 },
      { type: 'sine', mult: 0.5, gain: 0.4 },
    ],
    attack: 0.012,
    level: 0.26,
  }),
  // Something metal, probably not hers.
  magda: voice({
    partials: [
      { type: 'square', mult: 1, gain: 0.5 },
      { type: 'triangle', mult: 2, gain: 0.35 },
      { type: 'sine', mult: 4, gain: 0.18 },
    ],
    decay: 0.22,
    sustain: 0.4,
    filter: { base: 3800, vel: 0, end: 0.6, time: 0.3, q: 1.5 },
    level: 0.5,
  }),
  // Opera, roughly.
  valentina: voice({
    partials: [
      { type: 'sawtooth', mult: 1, gain: 0.45, detune: -7 },
      { type: 'sawtooth', mult: 1, gain: 0.45, detune: 7 },
      { type: 'sine', mult: 2, gain: 0.35 },
    ],
    attack: 0.04,
    filter: { base: 2700, vel: 0, end: 1, time: 1, q: 2 },
    level: 0.42,
  }),
  // A creak with a tune in it.
  mortimer: voice({
    partials: [
      { type: 'sawtooth', mult: 1, gain: 0.6 },
      { type: 'sawtooth', mult: 0.5, gain: 0.3 },
      { type: 'sine', mult: 1, gain: 0.5, detune: 14 },
    ],
    filter: { base: 1500, vel: 0, end: 0.7, time: 0.6, q: 4 },
    level: 0.35,
  }),
  // The one everybody copies.
  echo: voice({
    partials: [
      { type: 'sine', mult: 1, gain: 1 },
      { type: 'triangle', mult: 2, gain: 0.2 },
      { type: 'sawtooth', mult: 1, gain: 0.22, detune: 11 },
    ],
    filter: { base: 4200, vel: 0, end: 1, time: 1, q: 1 },
    level: 0.25,
  }),
  mirror: voice({
    partials: [
      { type: 'sine', mult: 1, gain: 1 },
      { type: 'sine', mult: 3, gain: 0.12 },
      { type: 'triangle', mult: 1, gain: 0.3, detune: -10 },
    ],
    release: 0.3,
    level: 0.24,
  }),
};

/** What the player's keys can sound like. `own` is whatever instrument they play in the rest of the app. */
export const LEAD_VOICES: Record<LeadSoundId, VoiceDef | null> = {
  own: null,
  chip: voice({
    partials: [{ type: 'square', mult: 1, gain: 0.8 }],
    attack: 0.003,
    decay: 0.3,
    sustain: 0.45,
    release: 0.05,
    filter: { base: 5200, vel: 2000, end: 1, time: 1, q: 0.3 },
    level: 0.21,
  }),
  fuzz: voice({
    partials: [
      { type: 'sawtooth', mult: 1, gain: 0.6, detune: -9 },
      { type: 'sawtooth', mult: 1, gain: 0.6, detune: 9 },
      { type: 'square', mult: 0.5, gain: 0.4 },
    ],
    attack: 0.005,
    decay: 0.4,
    sustain: 0.5,
    filter: { base: 1400, vel: 3600, end: 0.4, time: 0.4, q: 4 },
    level: 0.21,
  }),
  whistle: SONG.echo,
  wobble: voice({
    partials: [
      { type: 'sawtooth', mult: 1, gain: 0.7 },
      { type: 'sawtooth', mult: 1.012, gain: 0.7 },
      { type: 'sine', mult: 0.5, gain: 0.7 },
    ],
    attack: 0.005,
    decay: 0.8,
    sustain: 0.6,
    filter: { base: 400, vel: 5200, end: 0.12, time: 0.5, q: 9 },
    level: 0.15,
  }),
  choir: voice({
    partials: [
      { type: 'sawtooth', mult: 1, gain: 0.4, detune: -14 },
      { type: 'sawtooth', mult: 1, gain: 0.4, detune: 13 },
      { type: 'triangle', mult: 2, gain: 0.3, detune: -5 },
    ],
    attack: 0.07,
    release: 0.5,
    filter: { base: 1100, vel: 500, end: 1, time: 1, q: 3 },
    level: 0.29,
  }),
};

/** Seconds a sung note lasts, for a gap of so many beats. */
const held = (gap: number, spb: number) => Math.min(0.9, gap * spb * 0.82);

interface Booked {
  beat: number;
  play: (when: number) => void;
}

export class BattleSound {
  private jam: JamSound | null = null;
  private timer = 0;
  /** performance.now() at beat 0. */
  private zero = 0;
  /** Set while paused: the beat it stopped on. */
  private stoppedAt: number | null = 0;
  /** audio time − performance time, in seconds, smoothed. */
  private offset: number | null = null;
  private step = 0;
  private queue: Booked[] = [];
  private cuts: ((at: number) => void)[] = [];
  private gate = 0;
  private noise: AudioBuffer | null = null;
  private readonly spb: number;
  /** 1–4: how many layers of the beat play. */
  layer = 1;
  drumsOnly = false;
  /** Beat and battle noises on. The birds always sing. */
  on = true;

  constructor(private readonly rival: Rival) {
    this.spb = 60 / rival.bpm;
  }

  prepare(): void {
    if (this.jam) return;
    const g = synth.graph();
    if (!g) return;
    this.jam = new JamSound(g.ctx, g.master);
    this.jam.out.gain.value = BAND;
    void this.jam.prepare(soundsFor(this.rival.id));
  }

  get running(): boolean {
    return this.stoppedAt === null;
  }

  /** The beat being heard at `perfMs`. */
  beatAt(perfMs: number): number {
    return this.stoppedAt ?? (perfMs - this.zero) / 1000 / this.spb;
  }

  /** Start, or carry on after a pause. */
  start(): void {
    if (this.stoppedAt === null) return;
    this.prepare();
    // A moment to get the first sounds booked.
    const beat = this.stoppedAt - 0.25 / this.spb;
    this.zero = performance.now() - beat * this.spb * 1000;
    this.step = Math.ceil(this.stoppedAt * 4);
    this.stoppedAt = null;
    this.offset = null;
    this.jam?.out.gain.setTargetAtTime(BAND, this.jam.ctx.currentTime, 0.02);
    this.tick();
    this.timer = window.setInterval(this.tick, 40);
    // Paused in the middle of a song: the microphone waits for the rest of it.
    const last = this.queue.at(-1);
    if (last) this.shutMic(last.beat, 0);
  }

  pause(): void {
    if (this.stoppedAt !== null) return;
    this.stoppedAt = this.beatAt(performance.now());
    window.clearInterval(this.timer);
    this.jam?.out.gain.setTargetAtTime(0, this.jam.ctx.currentTime, 0.05);
    this.hush();
  }

  /** Stop the notes being sung, without forgetting the ones still to come. */
  private hush(): void {
    const t = synth.graph()?.ctx.currentTime;
    if (t !== undefined) this.cuts.forEach((cut) => cut(t));
    this.cuts = [];
    if (this.gate && micGate.until === this.gate) micGate.until = performance.now() + 250;
    this.gate = 0;
  }

  /** The battle is over: let the beat fade. */
  end(fade = 0.5): void {
    this.queue = [];
    this.hush();
    const jam = this.jam;
    window.clearInterval(this.timer);
    this.stoppedAt ??= this.beatAt(performance.now());
    jam?.out.gain.setTargetAtTime(0, jam.ctx.currentTime, fade);
  }

  dispose(): void {
    this.end(0.1);
    const jam = this.jam;
    this.jam = null;
    window.setTimeout(() => jam?.out.disconnect(), 1500);
  }

  private tick = () => {
    const g = synth.graph();
    if (!g || this.stoppedAt !== null) return;
    this.prepare();
    const { ctx } = g;
    const now = performance.now();
    const measured = audioTimeAt(ctx, now) - now / 1000;
    if (this.offset === null || Math.abs(measured - this.offset) > 0.06) this.offset = measured;
    else this.offset += (measured - this.offset) * 0.05;
    const timeOf = (beat: number) => this.zero / 1000 + beat * this.spb + this.offset!;
    const edge = ctx.currentTime + LOOKAHEAD;

    for (;;) {
      const when = timeOf(this.step / 4);
      if (when > edge) break;
      if (when > ctx.currentTime - 0.02 && this.on) this.playStep(this.step, Math.max(when, ctx.currentTime));
      this.step++;
    }
    this.queue = this.queue.filter((b) => {
      const when = timeOf(b.beat);
      if (when > edge) return true;
      if (when > ctx.currentTime - 0.08) b.play(Math.max(when, ctx.currentTime));
      return false;
    });
  };

  private playStep(step: number, when: number): void {
    const jam = this.jam;
    if (!jam) return;
    for (const e of beatStep(this.rival.id, step, this.layer, this.drumsOnly)) {
      if (e.type === 'drum') {
        jam.drum(e.kit, e.kind, when, e.vel);
        continue;
      }
      const dur = (e.steps * this.spb) / 4;
      if (e.midis.length > 1) jam.chord(e.sound, e.midis, when, dur, e.vel, { short: e.steps === 1 });
      else {
        const [low] = getInstrument(e.sound).range;
        let m = e.midis[0]!;
        while (m < low) m += 12;
        jam.play(e.sound, m, when, dur, e.vel);
      }
    }
  }

  /** The rival sings `notes` from beat `from`; on note `slip` it squawks and stops. */
  sing(notes: readonly TuneNote[], from: number, slip: number | null): void {
    this.queue = [];
    this.hush();
    const def = SONG[this.rival.id];
    const upTo = slip === null ? notes : notes.slice(0, slip);
    for (const n of upTo)
      this.queue.push({
        beat: from + n.at,
        play: (when) => {
          const dur = held(n.gap, this.spb);
          this.cuts.push(synth.tone(def, n.midi, when, dur, 100));
          markAppSounding(n.midi, when - synth.now() + dur + 0.2);
        },
      });
    const bad = slip === null ? undefined : notes[slip];
    if (bad) this.queue.push({ beat: from + bad.at, play: (when) => this.squawk(when, bad.midi) });
    const last = (bad ?? notes[notes.length - 1]!).at;
    // The band makes room, and the microphone waits.
    const jam = this.jam;
    this.queue.push({ beat: from, play: () => jam?.out.gain.setTargetAtTime(BAND_WHILE_SINGING, synth.now(), 0.08) });
    this.queue.push({
      beat: from + last + 0.6,
      play: () => jam?.out.gain.setTargetAtTime(BAND, synth.now(), 0.15),
    });
    this.shutMic(from, last + 0.45);
  }

  private shutMic(from: number, beats: number): void {
    const beat = this.beatAt(performance.now());
    this.gate = performance.now() + (from - beat + beats) * this.spb * 1000;
    micGate.until = Math.max(micGate.until, this.gate);
  }

  // ---------------------------------------------------------------- noises

  private hiss(at: number, dur: number, gain: number, from: number, to: number, q = 0.8): void {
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
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = q;
    bp.frequency.setValueAtTime(from, at);
    bp.frequency.exponentialRampToValueAtTime(to, at + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.015, dur / 3));
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(bp).connect(env).connect(master);
    src.start(at, Math.random());
    src.stop(at + dur + 0.02);
    src.onended = () => env.disconnect();
  }

  /** A pitched noise sliding through some frequencies. */
  private slide(at: number, freqs: readonly number[], dur: number, gain: number, type: OscillatorType, cut = 4000) {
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
    env.gain.exponentialRampToValueAtTime(gain, at + 0.012);
    env.gain.setValueAtTime(gain, at + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(lp).connect(env).connect(master);
    o.start(at);
    o.stop(at + dur + 0.02);
    o.onended = () => env.disconnect();
  }

  private get time(): number | null {
    return synth.graph()?.ctx.currentTime ?? null;
  }

  private deafen(ms: number): void {
    micGate.until = Math.max(micGate.until, performance.now() + ms);
  }

  /** A note going horribly wrong, near where it should have been. */
  private squawk(when: number, midi: number): void {
    const f = 440 * 2 ** ((midi - 69) / 12);
    this.slide(when, [f * 1.1, f * 1.9, f * 0.8, f * 1.5, f * 0.45], 0.42, 0.16, 'sawtooth', 3200);
    this.slide(when, [f * 1.16, f * 2.05, f * 0.84, f * 1.6, f * 0.42], 0.42, 0.1, 'square', 2600);
    this.hiss(when, 0.4, 0.12, 2600, 900, 2);
    this.deafen(900);
  }

  /** The player's wrong note: the record scratches. */
  scratch(): void {
    const t = this.time;
    if (t === null || !this.on) return;
    this.deafen(450);
    this.hiss(t, 0.1, 0.3, 700, 3600, 3);
    this.hiss(t + 0.1, 0.16, 0.26, 3200, 500, 3);
  }

  /** Feathers coming out: pop, pop. */
  pluck(count = 1): void {
    const t = this.time;
    if (t === null || !this.on) return;
    this.deafen(350);
    for (let i = 0; i <= count; i++) {
      this.slide(t + i * 0.07, [420 + i * 90, 1300 + i * 160], 0.05, 0.12, 'sine');
      this.hiss(t + i * 0.07 + 0.02, 0.12, 0.08, 5200, 2200);
    }
  }

  /** BWAAAP. */
  horn(): void {
    const t = this.time;
    if (t === null || !this.on) return;
    this.deafen(1300);
    [0, 0.17, 0.34].forEach((d, i) => {
      const dur = i === 2 ? 0.75 : 0.12;
      for (const f of [466, 587, 698]) this.slide(t + d, [f * 1.03, f, f, f * 0.94], dur, 0.05, 'sawtooth', 3000);
    });
  }

  /** The crowd likes it: a rising "ooooh". */
  ooh(big: boolean): void {
    const t = this.time;
    if (t === null || !this.on) return;
    this.deafen(big ? 900 : 600);
    const dur = big ? 1.1 : 0.6;
    this.hiss(t, dur, big ? 0.24 : 0.12, 420, big ? 900 : 640, 3.5);
    this.hiss(t + 0.04, dur, big ? 0.14 : 0.06, 900, 1700, 3);
  }

  /** The streak goes up a step. */
  levelUp(step: number): void {
    const t = this.time;
    if (t === null || !this.on || this.drumsOnly) return;
    this.hiss(t, 0.3, 0.1, 1400, 8000);
    for (let i = 0; i < step; i++) this.slide(t + i * 0.06, [600, 1500], 0.06, 0.05, 'square');
  }
}

/** Try a sound out in the locker. */
export function previewLead(id: LeadSoundId): void {
  const def = LEAD_VOICES[id];
  if (!def) return synth.playChord([60], 0.4);
  const t = synth.now() + 0.03;
  [60, 64, 67].forEach((m, i) => {
    synth.tone(def, m, t + i * 0.13, i === 2 ? 0.45 : 0.12, 95);
    markAppSounding(m, 1);
  });
}
