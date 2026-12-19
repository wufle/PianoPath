/**
 * The jam band's instruments and mixing desk.
 *
 * Plays any instrument from instruments.ts at a time on the audio clock:
 * recorded notes (with loudness layers, alternating takes, loops for held
 * notes, string noises when a note ends) or small synths (organ, synth bass,
 * 808, pad, synth plucks, drum machine). Each band member has its own effects
 * (guitar amps, Rhodes tremolo, organ Leslie speaker, synth echo), a place in
 * the stereo picture, and a send to a shared reverb.
 */
import { synth } from '../synth';
import { VOICES } from '../voices';
import {
  drumGain,
  getInstrument,
  PARTS,
  sectionVoice,
  type Chain,
  type Instrument,
  type Part,
  type Source,
  type SynthId,
} from './instruments';
import { JamSamples } from './samples';

export type Stop = (at: number) => void;
const NO_STOP: Stop = () => {};

function freq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Recordings are balanced so the loudest layer of each has about this loudness (RMS). */
const TARGET_RMS = 0.1;
/** How much of each band member goes to the reverb. */
const SEND: Record<Part, number> = {
  drums: 0.1,
  perc: 0.14,
  bass: 0.02,
  guitar: 0.2,
  keys: 0.22,
  strings: 0.38,
  horns: 0.24,
  sparkle: 0.32,
  singers: 0.4,
};
/** Parts that play a little softer while the player plays, so the tune comes through. */
const DUCKED: readonly Part[] = ['guitar', 'keys', 'strings', 'horns', 'sparkle', 'singers'];
const DUCK_LEVEL = 0.63;
/** The whole band, below the player's piano. */
export const BAND_LEVEL = 0.5;

/** Percussion sits around this loudness, then a trim per instrument. */
const PERC_TARGET = 0.06;
const PERC_TRIM: Record<string, number> = { whistle: 0.6, sleighbells: 0.8, triangle: 0.8, shaker: 0.8, shakerUp: 0.7 };
/** Where each percussion instrument stands, left (−1) to right (1). */
const PERC_PAN: Record<string, number> = {
  tambourine: 0.45,
  tambourineShake: 0.45,
  shaker: -0.4,
  shakerUp: -0.4,
  cowbell: 0.3,
  conga: -0.25,
  congaHi: -0.1,
  congaLo: -0.4,
  congaMute: -0.25,
  bongoHi: 0.25,
  bongoLo: 0.35,
  woodblock: 0.2,
  claves: -0.2,
  triangle: 0.5,
  triangleMute: 0.5,
  guiro: -0.3,
  sleighbells: 0.4,
  agogoHi: 0.3,
  agogoLo: 0.25,
  snap: -0.15,
};
const DRAWBAR_RATIOS = [0.5, 1.5, 1, 2, 3, 4, 5, 6, 8];

function shaperCurve(k: number, asymmetry = 0): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(2048);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    const y = Math.tanh(k * (x + asymmetry)) - Math.tanh(k * asymmetry);
    curve[i] = y / Math.tanh(k);
  }
  return curve;
}

/** A smooth, slightly bright plate-like reverb tail. */
function plateImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const pre = Math.floor(ctx.sampleRate * 0.012);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / (len - pre);
      const k = 0.35 + 0.5 * t;
      lp = lp * k + (Math.random() * 2 - 1) * (1 - k);
      d[i] = lp * Math.exp(-5.5 * t) * 1.8;
    }
  }
  return buf;
}

/** Glide a level from wherever it is now, without jumping. */
function glide(p: AudioParam, target: number, now: number, at: number, tc: number): void {
  if (typeof p.cancelAndHoldAtTime === 'function') p.cancelAndHoldAtTime(now);
  else {
    const v = p.value;
    p.cancelScheduledValues(now);
    p.setValueAtTime(v, now);
  }
  p.setTargetAtTime(target, at, tc);
}

function holdAndFade(g: AudioParam, at: number, tc: number): void {
  if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(at);
  else g.cancelScheduledValues(at);
  g.setTargetAtTime(0, at, tc);
}

function both(a: Stop | null, b: Stop | null): Stop {
  return (at) => {
    a?.(at);
    b?.(at);
  };
}

type Side = 'C' | 'L' | 'R';

export interface NoteOptions {
  /** A short, muted note (guitar and bass chops, horn stabs, staccato strings). */
  short?: boolean;
  /** Seconds to fade in, instead of the instrument's own (string swells). */
  attack?: number;
}

export class JamSound {
  readonly out: GainNode;
  readonly samples: JamSamples;
  private partGain = {} as Record<Part, GainNode>;
  private duckers: GainNode[] = [];
  private ducked = false;
  private inputs = new Map<string, AudioNode>();
  private lfos: { horn: OscillatorNode; drum: OscillatorNode } | null = null;
  private leslieFast = false;
  private echoDelay: DelayNode | null = null;
  private noise: AudioBuffer;
  private openHat: GainNode | null = null;
  private drawbars = '888000000';
  private verbIn: GainNode;

  constructor(
    readonly ctx: AudioContext,
    master: AudioNode,
  ) {
    this.samples = new JamSamples(ctx);
    this.noise = this.makeNoise();
    this.out = ctx.createGain();
    this.out.gain.value = BAND_LEVEL;
    this.out.connect(master);
    const verb = ctx.createConvolver();
    verb.buffer = plateImpulse(ctx, 2.2);
    const verbIn = ctx.createGain();
    verbIn.connect(verb).connect(this.out);
    this.verbIn = verbIn;
    for (const part of PARTS) {
      const g = ctx.createGain();
      let dry: AudioNode = g;
      if (DUCKED.includes(part)) {
        const d = ctx.createGain();
        g.connect(d);
        this.duckers.push(d);
        dry = d;
      }
      dry.connect(this.out);
      const send = ctx.createGain();
      send.gain.value = SEND[part];
      dry.connect(send).connect(verbIn);
      this.partGain[part] = g;
    }
  }

  /** Load what these instruments need. */
  async prepare(ids: readonly string[]): Promise<void> {
    const loads: Promise<void>[] = [];
    for (const id of ids) {
      const inst = getInstrument(id);
      const s = inst.source;
      if (s.type === 'kit') {
        loads.push(this.samples.loadKit(s.kit));
        if (s.kit !== 'studio' && s.kit !== 'perc') loads.push(this.samples.loadKit('studio'));
        loads.push(this.samples.loadKit('perc', ['clap', 'clap2']));
      } else if (s.type === 'sampled') {
        for (const set of [s.set, s.short, s.release]) if (set) loads.push(this.samples.loadSet(set));
      } else if (s.type === 'section') {
        for (const set of ['trumpet', 'trumpet-short', 'trombone', 'trombone-short'])
          loads.push(this.samples.loadSet(set));
      }
    }
    await Promise.all(loads);
  }

  setPart(part: Part, volume: number): void {
    this.partGain[part].gain.setTargetAtTime(volume, this.ctx.currentTime, 0.03);
  }

  /** How much of the band's studio reverb to keep (1 = all); places with their own echo use less. */
  setPlate(amount: number): void {
    this.verbIn.gain.setTargetAtTime(amount, this.ctx.currentTime, 0.2);
  }

  /** Make room for the player: the chord instruments dip quickly, and come back gently after. */
  duck(on: boolean): void {
    if (on === this.ducked) return;
    this.ducked = on;
    const now = this.ctx.currentTime;
    for (const d of this.duckers) glide(d.gain, on ? DUCK_LEVEL : 1, now, on ? now : now + 0.5, on ? 0.05 : 0.6);
  }

  /** How loud a part is right now (RMS of its output), for balancing the mix. */
  meter(part: Part): () => number {
    const a = this.ctx.createAnalyser();
    a.fftSize = 2048;
    this.partGain[part].connect(a);
    const buf = new Float32Array(a.fftSize);
    return () => {
      a.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const x of buf) sum += x * x;
      return Math.sqrt(sum / buf.length);
    };
  }

  /** Organ speaker: fast for big moments, slow otherwise. */
  setLeslie(fast: boolean): void {
    this.input('leslie');
    if (!this.lfos || fast === this.leslieFast) return;
    this.leslieFast = fast;
    const now = this.ctx.currentTime;
    this.lfos.horn.frequency.setTargetAtTime(fast ? 6.8 : 0.85, now, fast ? 0.5 : 1.1);
    this.lfos.drum.frequency.setTargetAtTime(fast ? 5.9 : 0.7, now, fast ? 1.2 : 2);
  }

  setTempo(tempo: number): void {
    this.input('echo');
    // Synth echo: a dotted eighth, the classic dance echo.
    this.echoDelay?.delayTime.setTargetAtTime((60 / tempo) * 0.75, this.ctx.currentTime, 0.05);
  }

  setDrawbars(drawbars: string): void {
    this.drawbars = drawbars;
  }

  // ------------------------------------------------------------ playing

  /** One note. Returns a function that stops it early. */
  play(id: string, midi: number, t: number, dur: number, velocity: number, o: NoteOptions = {}): Stop {
    const inst = getInstrument(id);
    const s = inst.source;
    switch (s.type) {
      case 'sampled':
        return this.playSampled(inst, s, midi, t, dur, velocity, o) ?? this.stand_in(inst, midi, t, dur, velocity);
      case 'section': {
        const voice = sectionVoice(midi);
        return (
          this.note(
            o.short ? `${voice}-short` : voice,
            midi,
            t,
            dur,
            velocity,
            this.dest(inst, voice === 'trumpet' ? 'R' : 'L'),
            {
              level: 1,
              fade: 0.15,
              attack: o.short ? 0 : 0.02,
            },
          ) ?? NO_STOP
        );
      }
      case 'synth':
        return this.playSynth(s.synth, inst, midi, t, dur, velocity);
      case 'kit':
        return NO_STOP;
    }
  }

  /**
   * A chord. Strummed instruments sound the notes one after another (down:
   * low to high; up: high to low, and only the top strings), the rest together.
   */
  chord(
    id: string,
    midis: readonly number[],
    t: number,
    dur: number,
    velocity: number,
    o: NoteOptions & { strum?: 'down' | 'up' } = {},
  ): Stop {
    const inst = getInstrument(id);
    const strum = inst.strum ? (o.strum ?? 'down') : null;
    const notes = strum === 'up' ? [...midis].reverse().slice(0, 4) : midis;
    // Harder strums are faster; up-strums and chops are quick flicks.
    const gap = !strum ? 0 : o.short ? 0.005 : strum === 'up' ? 0.009 : 0.017 - (velocity / 127) * 0.007;
    const stops = notes.map((m, i) => {
      // On a down-stroke the low strings ring a little louder than the top ones.
      const v = strum === 'down' ? velocity * (1 - i * 0.025) : velocity;
      return this.play(id, m, t + i * gap, Math.max(0.05, dur - i * gap), v, o);
    });
    return (at) => stops.forEach((s) => s(at));
  }

  /** A drum or percussion hit. `id` is a drum instrument (kit-…, perc). */
  drum(id: string, kind: string, t: number, velocity: number): void {
    const s = getInstrument(id).source;
    if (s.type !== 'kit') return;
    if (s.machine && (kind === 'kick' || kind === 'snare' || kind === 'clap')) {
      this.machineDrum(kind, t, velocity);
      return;
    }
    if (kind === 'hat' || kind === 'pedal' || kind === 'open') this.chokeOpenHat(t);
    if (s.kit === 'perc') {
      this.perc(kind, t, velocity, getInstrument(id).level);
      return;
    }
    if (kind === 'clap') {
      // A few people clapping, a hair apart.
      const level = getInstrument(id).level;
      this.perc('clap', t, velocity * 0.9, level);
      this.perc('clap2', t + 0.006, velocity * 0.8, level);
      return;
    }
    const kit = this.samples.kind(s.kit, kind) ? s.kit : 'studio';
    const hit = this.samples.hit(kit, kind, velocity);
    if (!hit) {
      this.fallbackDrum(kind, t, velocity);
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = hit.buffer;
    const g = this.ctx.createGain();
    g.gain.value = hit.gain * drumGain(kit, kind, this.samples.kind(kit, kind)!.rms) * getInstrument(id).level;
    let node: AudioNode = src.connect(g);
    if (s.machine) {
      // Drum-machine styles: thinner, brighter cymbals.
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5500;
      node = node.connect(hp);
    }
    node.connect(this.input(s.kit === 'lofi' ? 'lofi' : 'kit'));
    src.start(t, hit.offset);
    if (kind === 'open') this.openHat = g;
  }

  private perc(kind: string, t: number, velocity: number, level: number): void {
    const hit = this.samples.hit('perc', kind, velocity);
    if (!hit) return;
    const info = this.samples.kind('perc', kind)!;
    const src = this.ctx.createBufferSource();
    src.buffer = hit.buffer;
    // Tiny tuning differences between hits, like a real player.
    src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.015;
    const g = this.ctx.createGain();
    g.gain.value = hit.gain * (PERC_TARGET / Math.max(0.005, info.rms)) * (PERC_TRIM[kind] ?? 1) * level;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = PERC_PAN[kind] ?? 0;
    src.connect(g).connect(pan).connect(this.input('perc'));
    src.start(t, hit.offset);
  }

  // ------------------------------------------------------------ recorded notes

  private playSampled(
    inst: Instrument,
    s: Extract<Source, { type: 'sampled' }>,
    midi: number,
    t: number,
    dur: number,
    velocity: number,
    o: NoteOptions,
  ): Stop | null {
    const short = !!o.short;
    const set = short && s.short ? s.short : s.set;
    // Without muted recordings, a short note is the normal one, stopped quickly.
    const d = short ? Math.min(dur, s.short ? 0.25 : 0.12) : dur;
    const opts = {
      level: 1,
      fade: short ? Math.min(0.05, s.fade) : s.fade,
      attack: short ? 0 : (o.attack ?? s.attack),
    };
    if (!s.double) {
      const stop = this.note(set, midi, t, d, velocity, this.dest(inst), opts);
      if (stop && s.release && !short && dur > 0.15) {
        // String noise as the note ends, cancelled if the note is cut short.
        const rel = this.note(s.release, midi, t + d, 0.4, velocity * 0.7, this.dest(inst), {
          level: 0.3,
          fade: 0.08,
        });
        return both(stop, rel);
      }
      return stop;
    }
    // Two copies, left and right, a little apart in time and tuning.
    const spread = s.double / 2;
    const left = this.note(set, midi, t, d, velocity, this.dest(inst, 'L'), {
      ...opts,
      level: opts.level * 0.75,
      cents: s.honky ? 0 : -spread,
    });
    if (!left) return null;
    const right = this.note(set, midi, t + 0.011, d, velocity * 0.96, this.dest(inst, 'R'), {
      ...opts,
      level: opts.level * 0.75,
      cents: s.honky ? s.double : spread,
    });
    return both(left, right);
  }

  /** Play a recorded note into `dest`; null if the recording isn't loaded. */
  private note(
    set: string,
    midi: number,
    t: number,
    dur: number,
    velocity: number,
    dest: AudioNode,
    o: { level: number; fade: number; attack?: number; cents?: number },
  ): Stop | null {
    const hit = this.samples.note(set, midi, velocity);
    const info = this.samples.set(set);
    if (!hit || !info) return null;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = hit.buffer;
    src.playbackRate.value = hit.rate * 2 ** ((o.cents ?? 0) / 1200);
    if (hit.loop) {
      src.loop = true;
      src.loopStart = hit.loop[0];
      src.loopEnd = hit.loop[1];
    }
    const env = ctx.createGain();
    const level = o.level * hit.gain * (TARGET_RMS / Math.max(0.01, info.rms));
    if (o.attack) {
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(level, t + o.attack);
    } else env.gain.setValueAtTime(level, t);
    // Never past the end of the recording (unless it loops).
    const playable = hit.loop ? Infinity : (hit.buffer.duration - hit.offset) / src.playbackRate.value;
    const end = t + Math.min(dur, Math.max(0.05, playable - o.fade * 1.5));
    env.gain.setTargetAtTime(0, end, o.fade / 4);
    src.connect(env).connect(dest);
    src.start(t, hit.offset);
    src.stop(end + o.fade * 2 + 0.05);
    let cut = false;
    return (at: number) => {
      if (cut || at >= end) return;
      cut = true;
      const when = Math.max(t, at);
      holdAndFade(env.gain, when, 0.015);
      try {
        src.stop(when + 0.12);
      } catch {
        /* already stopped */
      }
    };
  }

  /** Until an instrument's recordings arrive, a simple synth stands in. */
  private stand_in(inst: Instrument, midi: number, t: number, dur: number, velocity: number): Stop {
    const voice = inst.part === 'strings' || inst.part === 'singers' ? VOICES.strings : VOICES.pluck;
    return synth.tone(voice, midi, t, dur, velocity, this.dest(inst));
  }

  // ------------------------------------------------------------ synths

  private playSynth(id: SynthId, inst: Instrument, midi: number, t: number, dur: number, velocity: number): Stop {
    const dest = this.dest(inst);
    switch (id) {
      case 'grand':
        return synth.tone(VOICES.piano, midi, t, dur, velocity * 0.9, dest);
      case 'organ':
        return this.organ(midi, t, dur, velocity, dest);
      case 'synthBass':
      case 'sub':
        return this.synthBass(id, midi, t, dur, velocity, dest);
      case 'pad':
        return both(
          this.pad(midi, t, dur, velocity, this.dest(inst, 'L'), -8),
          this.pad(midi, t, dur, velocity, this.dest(inst, 'R'), 8),
        );
      case 'pluck':
        return this.pluckSynth(midi, t, dur, velocity, dest);
      case 'choir':
        return both(
          this.choir(midi, t, dur, velocity, this.dest(inst, 'L'), -7),
          this.choir(midi, t, dur, velocity, this.dest(inst, 'R'), 7),
        );
    }
  }

  /**
   * A made-up choir voice: a few slightly different buzzy tones (like vocal
   * cords), each with its own gentle vibrato, through the mouth shapes of an
   * "aah" (three formant filters). Swells in and out slowly.
   */
  private choir(midi: number, t: number, dur: number, velocity: number, dest: AudioNode, spread: number): Stop {
    const ctx = this.ctx;
    const f = freq(midi);
    const sum = ctx.createGain();
    sum.gain.value = 0.3;
    const oscs: OscillatorNode[] = [];
    for (const [detune, rate] of [
      [-spread, 4.8],
      [spread * 0.4, 5.3],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = detune;
      const vib = ctx.createOscillator();
      vib.frequency.value = rate + Math.random() * 0.4;
      const depth = ctx.createGain();
      depth.gain.value = 9;
      vib.connect(depth).connect(o.detune);
      o.connect(sum);
      oscs.push(o, vib);
    }
    const env = ctx.createGain();
    // "aah" for a light voice: formants about 800, 1150 and 2900 Hz.
    for (const [fc, q, g] of [
      [800, 6, 1],
      [1150, 7, 0.5],
      [2900, 9, 0.22],
    ] as const) {
      const b = ctx.createBiquadFilter();
      b.type = 'bandpass';
      b.frequency.value = fc;
      b.Q.value = q;
      const bg = ctx.createGain();
      bg.gain.value = g;
      sum.connect(b).connect(bg).connect(env);
    }
    const level = 0.5 * (0.5 + 0.5 * (velocity / 127));
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + 0.18);
    env.connect(dest);
    return this.envelopeStop(env, oscs, t, t + dur, 0.15, 0.05);
  }

  /** A tonewheel organ: sine-wave drawbars, a click, and a decaying "percussion" harmonic, into the Leslie. */
  private organ(midi: number, t: number, dur: number, velocity: number, dest: AudioNode): Stop {
    const ctx = this.ctx;
    const f = freq(midi);
    const env = ctx.createGain();
    // Short organ "bubble" chops need more level to be heard than held chords.
    const level = 0.055 * (0.6 + 0.4 * (velocity / 127)) * (dur < 0.15 ? 1.7 : 1);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + 0.006);
    const oscs: OscillatorNode[] = [];
    [...this.drawbars].forEach((digit, i) => {
      const d = Number(digit);
      const hz = f * DRAWBAR_RATIOS[i]!;
      if (!d || hz > 11000) return;
      const o = ctx.createOscillator();
      o.frequency.value = hz;
      const g = ctx.createGain();
      g.gain.value = (d / 8) ** 1.5;
      o.connect(g).connect(env);
      oscs.push(o);
    });
    // Percussion: the third harmonic, plucked and fading, on top.
    if (f * 3 < 11000) {
      const p = ctx.createOscillator();
      p.frequency.value = f * 3;
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(0.5 * (velocity / 127), t);
      pg.gain.setTargetAtTime(0, t + 0.01, 0.12);
      p.connect(pg).connect(env);
      oscs.push(p);
    }
    const click = ctx.createBufferSource();
    click.buffer = this.noise;
    const cf = ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.value = 2800;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.05, t);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.008);
    click.connect(cf).connect(cg).connect(dest);
    click.start(t, Math.random());
    click.stop(t + 0.02);
    env.connect(dest);
    return this.envelopeStop(env, oscs, t, t + dur, 0.012, 0.012);
  }

  private synthBass(
    sound: 'synthBass' | 'sub',
    midi: number,
    t: number,
    dur: number,
    velocity: number,
    dest: AudioNode,
  ): Stop {
    const ctx = this.ctx;
    const v = (velocity / 127) ** 1.2;
    const f = freq(midi);
    const env = ctx.createGain();
    const oscs: OscillatorNode[] = [];
    if (sound === 'synthBass') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 5;
      filter.frequency.setValueAtTime(2600, t);
      filter.frequency.exponentialRampToValueAtTime(380, t + 0.2);
      for (const [type, detune, g] of [
        ['sawtooth', 0, 0.5],
        ['square', -8, 0.35],
      ] as const) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f;
        o.detune.value = detune;
        const og = ctx.createGain();
        og.gain.value = g;
        o.connect(og).connect(filter);
        oscs.push(o);
      }
      // A clean sine underneath keeps the low end solid.
      const sub = ctx.createOscillator();
      sub.frequency.value = f;
      const sg = ctx.createGain();
      sg.gain.value = 0.6;
      sub.connect(sg).connect(env);
      oscs.push(sub);
      filter.connect(env);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.24 * v, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.15 * v, t + 0.2);
    } else {
      // "808": a deep sine that punches in from above, warmed so small speakers can hear it.
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(f * 1.6, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      const warm = ctx.createWaveShaper();
      warm.curve = shaperCurve(2.2);
      o.connect(warm).connect(env);
      oscs.push(o);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.18 * v, t + 0.005);
      env.gain.exponentialRampToValueAtTime(0.06 * v, t + 1.5);
    }
    env.connect(dest);
    return this.envelopeStop(env, oscs, t, t + dur, 0.015, 0.03);
  }

  /** A warm synth pad: detuned saws, softened, swelling in slowly. */
  private pad(midi: number, t: number, dur: number, velocity: number, dest: AudioNode, detune: number): Stop {
    const ctx = this.ctx;
    const f = freq(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1300 + (velocity / 127) * 700;
    filter.Q.value = 0.6;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.13 * (velocity / 127), t + 0.45);
    const oscs = (
      [
        ['sawtooth', detune, 1],
        ['triangle', -detune, 0.8],
      ] as const
    ).map(([type, d, g]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = d;
      const og = ctx.createGain();
      og.gain.value = g;
      o.connect(og).connect(filter);
      return o;
    });
    filter.connect(env).connect(dest);
    return this.envelopeStop(env, oscs, t, t + dur, 0.28, 0.06);
  }

  /** A bright synth pluck: detuned saws through a filter that snaps shut. */
  private pluckSynth(midi: number, t: number, dur: number, velocity: number, dest: AudioNode): Stop {
    const ctx = this.ctx;
    const f = freq(midi);
    const v = velocity / 127;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3;
    filter.frequency.setValueAtTime(5200, t);
    filter.frequency.exponentialRampToValueAtTime(700, t + 0.2);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.3 * v, t + 0.003);
    env.gain.exponentialRampToValueAtTime(0.1 * v, t + 0.3);
    const oscs = [-11, 0, 11].map((detune) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = detune;
      o.connect(filter);
      return o;
    });
    filter.connect(env).connect(dest);
    return this.envelopeStop(env, oscs, t, t + Math.min(dur, 0.6), 0.05, 0.03);
  }

  /** Start oscillators, fade them at `end`, and return a function that fades them earlier. */
  private envelopeStop(env: GainNode, oscs: OscillatorNode[], t: number, end: number, tc: number, cutTc: number): Stop {
    const stopAll = (at: number, c: number) => {
      holdAndFade(env.gain, at, c);
      for (const o of oscs) {
        try {
          o.stop(at + c * 8 + 0.05);
        } catch {
          /* already stopped */
        }
      }
    };
    oscs.forEach((o) => o.start(t));
    stopAll(end, tc);
    let cut = false;
    return (at) => {
      if (cut || at >= end) return;
      cut = true;
      stopAll(Math.max(t, at), cutTc);
    };
  }

  // ------------------------------------------------------------ drum machine and stand-in drums

  private chokeOpenHat(t: number): void {
    if (!this.openHat) return;
    holdAndFade(this.openHat.gain, t, 0.012);
    this.openHat = null;
  }

  private makeNoise(): AudioBuffer {
    const n = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  private burst(t: number, gain: number, decay: number, filters: [BiquadFilterType, number, number?][]): void {
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    let node: AudioNode = s;
    for (const [type, f, q] of filters) {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      if (q !== undefined) b.Q.value = q;
      node = node.connect(b);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.001 + decay);
    node.connect(g).connect(this.input('kit'));
    s.start(t, Math.random() * 0.15);
    s.stop(t + decay + 0.06);
  }

  private thump(t: number, from: number, to: number, drop: number, gain: number, decay: number, drive = 0): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + drop);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    let node: AudioNode = o.connect(g);
    if (drive) {
      const s = ctx.createWaveShaper();
      s.curve = shaperCurve(drive);
      node = node.connect(s);
    }
    node.connect(this.input('kit'));
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  /** Drum machine kick, clap and snare. */
  private machineDrum(kind: 'kick' | 'clap' | 'snare', t: number, velocity: number): void {
    const v = velocity / 127;
    if (kind === 'kick') {
      this.thump(t, 230, 50, 0.09, 0.55 * v, 0.5, 1.6);
      this.burst(t, 0.22 * v, 0.006, [['highpass', 3000]]);
    } else if (kind === 'clap') {
      for (const d of [0, 0.01, 0.021]) this.burst(t + d, 0.5 * v, 0.011, [['bandpass', 1250, 1.3]]);
      this.burst(t + 0.03, 0.42 * v, 0.2, [['bandpass', 1250, 1.1]]);
    } else {
      this.thump(t, 230, 180, 0.05, 0.3 * v, 0.11);
      this.burst(t, 0.45 * v, 0.18, [['highpass', 1800]]);
    }
  }

  /** Simple made-up drums for before the recordings load. */
  private fallbackDrum(kind: string, t: number, velocity: number): void {
    const v = velocity / 127;
    if (kind === 'kick') this.thump(t, 140, 46, 0.11, 0.95 * v, 0.42);
    else if (kind === 'snare' || kind === 'rimshot') {
      this.thump(t, 200, 150, 0.06, 0.3 * v, 0.12);
      this.burst(t, 0.45 * v, 0.17, [['highpass', 1200]]);
    } else if (kind === 'tomHi' || kind === 'tomLo')
      this.thump(t, kind === 'tomHi' ? 220 : 140, 100, 0.15, 0.6 * v, 0.35);
    else this.burst(t, 0.2 * v, kind === 'crash' || kind === 'ride' ? 0.9 : 0.05, [['highpass', 6500]]);
  }

  // ------------------------------------------------------------ effects

  /** Where an instrument's notes go: through its own loudness trim to its effects chain. */
  private dest(inst: Instrument, side: Side = 'C'): AudioNode {
    const key = `trim:${inst.id}:${side}`;
    let node = this.inputs.get(key);
    if (!node) {
      const g = this.ctx.createGain();
      g.gain.value = inst.level;
      g.connect(this.input(inst.chain, side));
      this.inputs.set(key, g);
      node = g;
    }
    return node;
  }

  /** The input of an effects chain (built the first time it's needed). */
  private input(chain: Chain, side: Side = 'C'): AudioNode {
    const key = `${chain}:${side}`;
    let node = this.inputs.get(key);
    if (!node) {
      node = this.build(chain, side);
      this.inputs.set(key, node);
    }
    return node;
  }

  private build(chain: Chain, side: Side): AudioNode {
    const ctx = this.ctx;
    const pan = (value: number, dest: AudioNode) => {
      const p = ctx.createStereoPanner();
      p.pan.value = value;
      p.connect(dest);
      return p;
    };
    const sidePan = (centre: number, wide: number) => (side === 'L' ? -wide : side === 'R' ? wide : centre);
    switch (chain) {
      case 'kit':
      case 'lofi': {
        if (chain === 'lofi') {
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 6500;
          lp.connect(this.input('kit'));
          return lp;
        }
        // A compressor that glues the kit together.
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.ratio.value = 3;
        comp.attack.value = 0.012;
        comp.release.value = 0.15;
        comp.knee.value = 6;
        comp.connect(this.partGain.drums);
        return comp;
      }
      case 'perc': {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 90;
        hp.connect(this.partGain.perc);
        return hp;
      }
      case 'bass': {
        // An even level, a little extra low end, no harsh top.
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.ratio.value = 4;
        comp.attack.value = 0.006;
        comp.release.value = 0.12;
        const low = ctx.createBiquadFilter();
        low.type = 'lowshelf';
        low.frequency.value = 110;
        low.gain.value = 3;
        const top = ctx.createBiquadFilter();
        top.type = 'lowpass';
        top.frequency.value = 4200;
        comp.connect(low).connect(top).connect(this.partGain.bass);
        return comp;
      }
      case 'amp-clean':
      case 'amp-crunch':
      case 'amp-drive':
      case 'amp-jazz':
      case 'acoustic':
        return this.amp(chain, side);
      case 'piano': {
        // The grand piano's recordings are quieter than the band's.
        const g = ctx.createGain();
        g.gain.value = 1;
        g.connect(pan(sidePan(0.2, 0.6), this.partGain.keys));
        return g;
      }
      case 'tremolo': {
        // Rhodes: the sound swirls from side to side.
        const warm = ctx.createBiquadFilter();
        warm.type = 'lowshelf';
        warm.frequency.value = 250;
        warm.gain.value = 2;
        const p = ctx.createStereoPanner();
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 4.4;
        const depth = ctx.createGain();
        depth.gain.value = 0.45;
        lfo.connect(depth).connect(p.pan);
        lfo.start();
        warm.connect(p).connect(this.partGain.keys);
        return warm;
      }
      case 'wurli': {
        // Wurlitzer: a gentle volume wobble and a little bark when played hard.
        const drive = ctx.createWaveShaper();
        drive.curve = shaperCurve(1.6);
        const trem = ctx.createGain();
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 5.6;
        const depth = ctx.createGain();
        depth.gain.value = 0.18;
        trem.gain.value = 0.82;
        lfo.connect(depth).connect(trem.gain);
        lfo.start();
        const tone = ctx.createBiquadFilter();
        tone.type = 'lowpass';
        tone.frequency.value = 5200;
        drive.connect(trem).connect(tone).connect(pan(0.2, this.partGain.keys));
        return drive;
      }
      case 'leslie':
        return this.buildLeslie();
      case 'echo':
        return this.buildEcho();
      case 'strings':
        return pan(sidePan(0, 0.55), this.partGain.strings);
      case 'horns': {
        const comp = this.inputs.get('horns:bus') ?? this.hornBus();
        return pan(side === 'R' ? 0.3 : side === 'L' ? -0.3 : -0.05, comp);
      }
      case 'sparkle': {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 120;
        hp.connect(pan(0.35, this.partGain.sparkle));
        return hp;
      }
      case 'voices': {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 140;
        hp.connect(pan(sidePan(0, 0.5), this.partGain.singers));
        return hp;
      }
    }
  }

  /** The horn section shares a gentle compressor, like one mic'd section. */
  private hornBus(): AudioNode {
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 2.5;
    comp.attack.value = 0.01;
    comp.release.value = 0.2;
    comp.connect(this.partGain.horns);
    this.inputs.set('horns:bus', comp);
    return comp;
  }

  /** A rotating speaker: a horn and a drum, each swirling the sound around at its own speed. */
  private buildLeslie(): AudioNode {
    const ctx = this.ctx;
    const drive = ctx.createWaveShaper();
    drive.curve = shaperCurve(1.1);
    const horn = ctx.createOscillator();
    horn.frequency.value = 0.85;
    const drum = ctx.createOscillator();
    drum.frequency.value = 0.7;
    const path = (
      type: BiquadFilterType,
      lfo: OscillatorNode,
      delayDepth: number,
      panDepth: number,
      amDepth: number,
    ) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = 850;
      const d = ctx.createDelay(0.01);
      d.delayTime.value = 0.002;
      const dd = ctx.createGain();
      dd.gain.value = delayDepth;
      lfo.connect(dd).connect(d.delayTime);
      const p = ctx.createStereoPanner();
      const pd = ctx.createGain();
      pd.gain.value = panDepth;
      lfo.connect(pd).connect(p.pan);
      const am = ctx.createGain();
      am.gain.value = 1 - amDepth;
      const ad = ctx.createGain();
      ad.gain.value = amDepth;
      lfo.connect(ad).connect(am.gain);
      drive.connect(f).connect(d).connect(p).connect(am).connect(this.partGain.keys);
    };
    path('highpass', horn, 0.0006, 0.7, 0.22);
    path('lowpass', drum, 0.0003, 0.3, 0.1);
    horn.start();
    drum.start();
    this.lfos = { horn, drum };
    return drive;
  }

  private buildEcho(): AudioNode {
    const ctx = this.ctx;
    const input = ctx.createGain();
    const dry = ctx.createStereoPanner();
    dry.pan.value = -0.15;
    input.connect(dry).connect(this.partGain.keys);
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.36;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2600;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const wetPan = ctx.createStereoPanner();
    wetPan.pan.value = 0.45;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    input.connect(delay).connect(tone).connect(fb).connect(delay);
    tone.connect(wetPan).connect(wet).connect(this.partGain.keys);
    this.echoDelay = delay;
    return input;
  }

  /** Guitar amp and speaker, per sound. Double-tracked guitars go hard left and right. */
  private amp(sound: 'amp-clean' | 'amp-crunch' | 'amp-drive' | 'amp-jazz' | 'acoustic', side: Side): AudioNode {
    const ctx = this.ctx;
    const nodes: AudioNode[] = [];
    const filter = (type: BiquadFilterType, f: number, gain = 0, q = 0.7) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.gain.value = gain;
      b.Q.value = q;
      nodes.push(b);
    };
    const shaper = (k: number, asym = 0) => {
      const s = ctx.createWaveShaper();
      s.curve = shaperCurve(k, asym);
      s.oversample = '4x';
      nodes.push(s);
    };
    const gain = (g: number) => {
      const n = ctx.createGain();
      n.gain.value = g;
      nodes.push(n);
    };
    switch (sound) {
      case 'amp-clean':
        filter('highpass', 80);
        filter('peaking', 250, -2);
        shaper(1.2);
        filter('peaking', 2600, 3, 0.8);
        filter('lowpass', 6500);
        break;
      case 'amp-crunch':
        filter('highpass', 100);
        gain(3);
        shaper(5, 0.15);
        filter('peaking', 900, 4, 0.8);
        filter('lowpass', 4200);
        filter('lowpass', 6000);
        // Output level set by measuring (a trim before the distortion hardly changes how loud it comes out).
        gain(0.147);
        break;
      case 'amp-drive':
        filter('highpass', 140);
        filter('peaking', 800, 7, 0.8);
        gain(6);
        shaper(22, 0.1);
        filter('lowpass', 4200);
        filter('lowpass', 5200);
        filter('peaking', 1800, 3);
        filter('highpass', 90);
        gain(0.099);
        break;
      case 'acoustic':
        filter('highpass', 80);
        filter('peaking', 200, 2);
        filter('highshelf', 5000, 3);
        break;
      case 'amp-jazz':
        filter('highpass', 70);
        filter('lowpass', 3000);
        filter('peaking', 500, 2);
        break;
    }
    const p = ctx.createStereoPanner();
    p.pan.value = side === 'L' ? -0.7 : side === 'R' ? 0.7 : -0.28;
    nodes.push(p);
    for (let i = 0; i < nodes.length - 1; i++) nodes[i]!.connect(nodes[i + 1]!);
    p.connect(this.partGain.guitar);
    // Clean guitars get a gentle chorus, for shimmer.
    if (sound === 'amp-clean' && side === 'C') {
      const d = ctx.createDelay(0.05);
      d.delayTime.value = 0.008;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.7;
      const depth = ctx.createGain();
      depth.gain.value = 0.0025;
      lfo.connect(depth).connect(d.delayTime);
      lfo.start();
      const wet = ctx.createStereoPanner();
      wet.pan.value = 0.35;
      const level = ctx.createGain();
      level.gain.value = 0.45;
      nodes[nodes.length - 2]!.connect(d).connect(level).connect(wet).connect(this.partGain.guitar);
    }
    return nodes[0]!;
  }
}
