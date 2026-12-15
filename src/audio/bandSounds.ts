/**
 * The jam band's instruments and mixing desk.
 *
 * Drums, basses, guitars, the Rhodes and the strings are recordings
 * (bandSamples.ts); the organ, synths and the drum machine are made here.
 * Each band member has its own effects (guitar amp, Rhodes tremolo, organ
 * Leslie speaker, synth echo), a place in the stereo picture, and a send to a
 * shared reverb. Until recordings arrive, simple synth sounds stand in.
 */
import type {
  BassSound,
  DrumKind,
  Genre,
  GuitarSound,
  Instrument,
  Kit,
  KeysSound,
  StringsSound,
} from '../music/genres';
import { INSTRUMENTS } from '../music/genres';
import { BandSamples, type SampledInstrument, type SampleKit } from './bandSamples';
import { synth } from './synth';
import { VOICES } from './voices';

export type Stop = (at: number) => void;
const NO_STOP: Stop = () => {};

function freq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Loudness of each band member at full volume, balanced by measuring each alone. */
const PART_LEVEL: Record<Instrument, number> = { drums: 0.85, bass: 1, guitar: 1, keys: 1, strings: 1 };
/** How much of each member goes to the reverb. */
const SEND: Record<Instrument, number> = { drums: 0.1, bass: 0.02, guitar: 0.2, keys: 0.22, strings: 0.38 };
/**
 * The whole band. The player's piano is the star: at the usual settings it
 * sits a little above any one band member (the piano samples are recorded
 * about 2.8 times quieter than the band's recordings; see the keys' piano gain).
 */
export const BAND_LEVEL = 0.5;
/** The chord instruments while the player plays, so the tune comes through (about −4 dB). */
const DUCK_LEVEL = 0.63;
const DUCKED: readonly Instrument[] = ['guitar', 'keys', 'strings'];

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

/** Each drum's level relative to the kick (recordings are normalised per drum). */
const DRUM_TRIM: Record<DrumKind, number> = {
  kick: 1,
  snare: 0.85,
  rimshot: 0.62,
  cross: 0.8,
  clap: 0.8,
  hat: 0.42,
  open: 0.4,
  pedal: 0.5,
  ride: 0.75,
  bell: 0.45,
  crash: 0.5,
  shaker: 0.4,
  tomHi: 0.7,
  tomLo: 0.75,
};
const LOFI_DRUMS = new Set<DrumKind>(['kick', 'snare', 'cross', 'hat', 'open']);

const GUITAR_SOURCE: Record<GuitarSound, SampledInstrument> = {
  clean: 'guitar',
  crunch: 'guitar',
  drive: 'guitar',
  acoustic: 'acoustic',
  jazz: 'archtop',
};
const GUITAR_LEVEL: Record<GuitarSound, number> = { clean: 0.8, crunch: 0.7, drive: 0.6, acoustic: 1.2, jazz: 1.25 };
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

interface Chain {
  input: AudioNode;
}

export class BandSounds {
  readonly out: GainNode;
  readonly samples: BandSamples;
  private post = {} as Record<Instrument, GainNode>;
  private duckers: GainNode[] = [];
  private ducked = false;
  private drumIn: BiquadFilterNode;
  private bassIn: AudioNode;
  private pianoIn: AudioNode;
  private tremIn: AudioNode;
  private leslieIn: WaveShaperNode;
  private echoIn: AudioNode;
  private echoDelay: DelayNode;
  private stringsL: StereoPannerNode;
  private stringsR: StereoPannerNode;
  private amps = new Map<string, Chain>();
  private lfos: { horn: OscillatorNode; drum: OscillatorNode } | null = null;
  private leslieFast = false;
  private noise: AudioBuffer;
  private metal: AudioBuffer;
  private openHat: GainNode | null = null;
  private drawbars = '888000000';
  private genre: Genre | null = null;

  constructor(
    readonly ctx: AudioContext,
    master: AudioNode,
  ) {
    this.samples = new BandSamples(ctx);
    this.noise = this.makeNoise();
    this.metal = this.makeMetal();

    this.out = ctx.createGain();
    this.out.gain.value = BAND_LEVEL;
    this.out.connect(master);
    const verb = ctx.createConvolver();
    verb.buffer = plateImpulse(ctx, 2.2);
    const verbIn = ctx.createGain();
    verbIn.connect(verb).connect(this.out);
    for (const inst of INSTRUMENTS) {
      const g = ctx.createGain();
      // Chord instruments get a second level that dips while the player plays.
      let dry: AudioNode = g;
      if (DUCKED.includes(inst)) {
        const d = ctx.createGain();
        g.connect(d);
        this.duckers.push(d);
        dry = d;
      }
      dry.connect(this.out);
      const send = ctx.createGain();
      send.gain.value = SEND[inst];
      dry.connect(send).connect(verbIn);
      this.post[inst] = g;
    }

    // Drums: tone (darker for lo-fi), then a compressor that glues the kit together.
    this.drumIn = ctx.createBiquadFilter();
    this.drumIn.type = 'lowpass';
    this.drumIn.frequency.value = 18000;
    const drumComp = ctx.createDynamicsCompressor();
    drumComp.threshold.value = -16;
    drumComp.ratio.value = 3;
    drumComp.attack.value = 0.012;
    drumComp.release.value = 0.15;
    drumComp.knee.value = 6;
    this.drumIn.connect(drumComp).connect(this.post.drums);

    // Bass: an even level, a little extra low end, no harsh top.
    const bassComp = ctx.createDynamicsCompressor();
    bassComp.threshold.value = -20;
    bassComp.ratio.value = 4;
    bassComp.attack.value = 0.006;
    bassComp.release.value = 0.12;
    const bassLow = ctx.createBiquadFilter();
    bassLow.type = 'lowshelf';
    bassLow.frequency.value = 110;
    bassLow.gain.value = 3;
    const bassTop = ctx.createBiquadFilter();
    bassTop.type = 'lowpass';
    bassTop.frequency.value = 4200;
    bassComp.connect(bassLow).connect(bassTop).connect(this.post.bass);
    this.bassIn = bassComp;

    // Keys: piano (dry, a little right), Rhodes (stereo tremolo), organ (Leslie), synth (echo).
    const keysPan = ctx.createStereoPanner();
    keysPan.pan.value = 0.25;
    keysPan.connect(this.post.keys);
    // The piano samples are recorded quieter than the band's other recordings.
    const piano = ctx.createGain();
    piano.gain.value = 2.8;
    piano.connect(keysPan);
    this.pianoIn = piano;
    this.tremIn = this.buildTremolo();
    this.leslieIn = this.buildLeslie();
    const echo = this.buildEcho();
    this.echoIn = echo.input;
    this.echoDelay = echo.delay;

    // Strings: every note twice, slightly apart in tuning, left and right: a wide section.
    this.stringsL = ctx.createStereoPanner();
    this.stringsL.pan.value = -0.55;
    this.stringsR = ctx.createStereoPanner();
    this.stringsR.pan.value = 0.55;
    this.stringsL.connect(this.post.strings);
    this.stringsR.connect(this.post.strings);
  }

  /** Set up the effects for a style, and load the recordings it uses. */
  prepare(genre: Genre, tempo: number): Promise<void> {
    this.genre = genre;
    const now = this.ctx.currentTime;
    this.drumIn.frequency.setTargetAtTime(genre.kit === 'lofi' ? 6500 : 18000, now, 0.05);
    this.drawbars = genre.organ ?? '888600000';
    this.leslieIn.curve = shaperCurve(genre.id === 'rock' ? 3 : 1.1);
    this.setTempo(tempo);
    const loads: Promise<void>[] = [this.samples.loadKit('acoustic')];
    if (genre.kit === 'lofi') loads.push(this.samples.loadKit('lofi'));
    if (genre.bass.sound === 'finger') loads.push(this.samples.loadInstrument('bass'));
    if (genre.bass.sound === 'upright') loads.push(this.samples.loadInstrument('upright'));
    loads.push(this.samples.loadInstrument(GUITAR_SOURCE[genre.guitar.sound]));
    if (genre.keys.sound === 'epiano') loads.push(this.samples.loadInstrument('rhodes'));
    if (genre.strings.sound === 'strings') loads.push(this.samples.loadInstrument('strings'));
    return Promise.all(loads).then(() => undefined);
  }

  setTempo(tempo: number): void {
    // Synth echo: a dotted eighth, the classic dance echo.
    this.echoDelay.delayTime.setTargetAtTime((60 / tempo) * 0.75, this.ctx.currentTime, 0.05);
  }

  setPart(inst: Instrument, on: boolean, volume: number): void {
    const g = this.post[inst].gain;
    g.setTargetAtTime(on ? volume * volume * PART_LEVEL[inst] * 1.6 : 0, this.ctx.currentTime, 0.03);
  }

  /**
   * Make room for the player: the chord instruments dip quickly when they
   * play, and come back gently a moment after they stop.
   */
  duck(on: boolean): void {
    if (on === this.ducked) return;
    this.ducked = on;
    const now = this.ctx.currentTime;
    for (const d of this.duckers) glide(d.gain, on ? DUCK_LEVEL : 1, now, on ? now : now + 0.5, on ? 0.05 : 0.6);
  }

  /** Organ speaker: fast for big moments, slow otherwise (it takes a moment to speed up, like a real one). */
  setLeslie(fast: boolean): void {
    if (!this.lfos || fast === this.leslieFast) return;
    this.leslieFast = fast;
    const now = this.ctx.currentTime;
    this.lfos.horn.frequency.setTargetAtTime(fast ? 6.8 : 0.85, now, fast ? 0.5 : 1.1);
    this.lfos.drum.frequency.setTargetAtTime(fast ? 5.9 : 0.7, now, fast ? 1.2 : 2);
  }

  // ------------------------------------------------------------ effects

  private buildTremolo(): AudioNode {
    const ctx = this.ctx;
    const warm = ctx.createBiquadFilter();
    warm.type = 'lowshelf';
    warm.frequency.value = 250;
    warm.gain.value = 2;
    const pan = ctx.createStereoPanner();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 4.4;
    const depth = ctx.createGain();
    depth.gain.value = 0.45;
    lfo.connect(depth).connect(pan.pan);
    lfo.start();
    warm.connect(pan).connect(this.post.keys);
    return warm;
  }

  /** A rotating speaker: a horn and a drum, each swirling the sound around at its own speed. */
  private buildLeslie(): WaveShaperNode {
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
      drive.connect(f).connect(d).connect(p).connect(am).connect(this.post.keys);
    };
    path('highpass', horn, 0.0006, 0.7, 0.22);
    path('lowpass', drum, 0.0003, 0.3, 0.1);
    horn.start();
    drum.start();
    this.lfos = { horn, drum };
    return drive;
  }

  private buildEcho(): { input: AudioNode; delay: DelayNode } {
    const ctx = this.ctx;
    const input = ctx.createGain();
    const dry = ctx.createStereoPanner();
    dry.pan.value = -0.15;
    input.connect(dry).connect(this.post.keys);
    const delay = ctx.createDelay(2);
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
    tone.connect(wetPan).connect(wet).connect(this.post.keys);
    return { input, delay };
  }

  /** Guitar amp and speaker, per sound. Side: centre-left, or hard left/right for double-tracked rock guitars. */
  private amp(sound: GuitarSound, side: 'C' | 'L' | 'R'): AudioNode {
    const key = `${sound}:${side}`;
    const existing = this.amps.get(key);
    if (existing) return existing.input;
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
      case 'clean':
        filter('highpass', 80);
        filter('peaking', 250, -2);
        shaper(1.2);
        filter('peaking', 2600, 3, 0.8);
        filter('lowpass', 6500);
        break;
      case 'crunch':
        filter('highpass', 100);
        gain(3);
        shaper(5, 0.15);
        filter('peaking', 900, 4, 0.8);
        filter('lowpass', 4200);
        filter('lowpass', 6000);
        gain(0.22);
        break;
      case 'drive':
        filter('highpass', 140);
        filter('peaking', 800, 7, 0.8);
        gain(6);
        shaper(22, 0.1);
        filter('lowpass', 4200);
        filter('lowpass', 5200);
        filter('peaking', 1800, 3);
        filter('highpass', 90);
        gain(0.14);
        break;
      case 'acoustic':
        filter('highpass', 80);
        filter('peaking', 200, 2);
        filter('highshelf', 5000, 3);
        break;
      case 'jazz':
        filter('highpass', 70);
        filter('lowpass', 3400);
        filter('peaking', 500, 2);
        break;
    }
    const pan = ctx.createStereoPanner();
    pan.pan.value = side === 'L' ? -0.7 : side === 'R' ? 0.7 : -0.28;
    nodes.push(pan);
    for (let i = 0; i < nodes.length - 1; i++) nodes[i]!.connect(nodes[i + 1]!);
    pan.connect(this.post.guitar);
    // Clean guitars get a gentle chorus, for shimmer.
    if (sound === 'clean' && side === 'C') {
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
      nodes[nodes.length - 2]!.connect(d).connect(level).connect(wet).connect(this.post.guitar);
    }
    this.amps.set(key, { input: nodes[0]! });
    return nodes[0]!;
  }

  // ------------------------------------------------------------ playing recordings

  /** Play a recorded note into `dest`; null if the recording isn't loaded. */
  private recorded(
    name: SampledInstrument,
    midi: number,
    t: number,
    dur: number,
    velocity: number,
    dest: AudioNode,
    o: { level: number; release: number; attack?: number; cents?: number },
  ): Stop | null {
    const hit = this.samples.note(name, midi, velocity);
    if (!hit) return null;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = hit.sample.buffer;
    src.playbackRate.value = hit.rate * 2 ** ((o.cents ?? 0) / 1200);
    const env = ctx.createGain();
    const level = o.level * hit.gain;
    if (o.attack) {
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(level, t + o.attack);
    } else env.gain.setValueAtTime(level, t);
    // Never past the end of the recording.
    const playable = (hit.sample.buffer.duration - hit.sample.offset) / src.playbackRate.value;
    const end = t + Math.min(dur, Math.max(0.05, playable - o.release * 1.5));
    env.gain.setTargetAtTime(0, end, o.release / 4);
    src.connect(env).connect(dest);
    src.start(t, hit.sample.offset);
    src.stop(end + o.release * 2);
    let cut = false;
    return (at: number) => {
      if (cut || at >= end) return;
      cut = true;
      const when = Math.max(t, at);
      if (typeof env.gain.cancelAndHoldAtTime === 'function') env.gain.cancelAndHoldAtTime(when);
      else env.gain.cancelScheduledValues(when);
      env.gain.setTargetAtTime(0, when, 0.015);
      try {
        src.stop(when + 0.12);
      } catch {
        /* already stopped */
      }
    };
  }

  // ------------------------------------------------------------ drums

  drum(kind: DrumKind, t: number, velocity: number, kit: Kit): void {
    if (kit === 'electronic' && (kind === 'kick' || kind === 'clap' || kind === 'snare')) {
      this.machineDrum(kind, t, velocity);
      return;
    }
    if (kind === 'clap') {
      this.machineDrum('clap', t, velocity);
      return;
    }
    const source: SampleKit = kit === 'lofi' && LOFI_DRUMS.has(kind) ? 'lofi' : 'acoustic';
    const hit = this.samples.drum(source, kind, velocity);
    if (kind === 'hat' || kind === 'pedal' || kind === 'open') this.chokeOpenHat(t);
    if (!hit) {
      this.fallbackDrum(kind, t, velocity);
      return;
    }
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = hit.sample.buffer;
    const g = ctx.createGain();
    g.gain.value = hit.gain * DRUM_TRIM[kind];
    let node: AudioNode = src.connect(g);
    // Drum-machine styles: thinner, brighter cymbals.
    if (kit === 'electronic') {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5500;
      node = node.connect(hp);
    }
    node.connect(this.drumIn);
    src.start(t, hit.sample.offset);
    if (kind === 'open') this.openHat = g;
  }

  /** A closed hi-hat stops the open one, like a drummer's foot. */
  private chokeOpenHat(t: number): void {
    if (!this.openHat) return;
    const g = this.openHat.gain;
    if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(t);
    g.setTargetAtTime(0, t, 0.012);
    this.openHat = null;
  }

  private makeNoise(): AudioBuffer {
    const n = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  /** Six out-of-tune square waves: the classic drum-machine cymbal (only until recordings load). */
  private makeMetal(): AudioBuffer {
    const sr = this.ctx.sampleRate;
    const n = sr * 2;
    const buf = this.ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    const freqs = [205.3, 304.4, 369.6, 522.7, 540, 800].map((f) => f * 1.7);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (const f of freqs) s += ((i * f) / sr) % 1 < 0.5 ? 1 : -1;
      d[i] = s / freqs.length + (Math.random() * 2 - 1) * 0.15;
    }
    return buf;
  }

  private burst(
    src: AudioBuffer,
    t: number,
    gain: number,
    decay: number,
    filters: [BiquadFilterType, number, number?][],
    attack = 0.001,
  ): GainNode {
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = src;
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
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    node.connect(g).connect(this.drumIn);
    s.start(t, Math.random() * 0.15);
    s.stop(t + attack + decay + 0.05);
    return g;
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
    node.connect(this.drumIn);
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  /** Drum machine kick, clap and snare (dance). */
  private machineDrum(kind: 'kick' | 'clap' | 'snare', t: number, velocity: number): void {
    const v = velocity / 127;
    if (kind === 'kick') {
      this.thump(t, 230, 50, 0.09, 0.55 * v, 0.5, 1.6);
      this.burst(this.noise, t, 0.22 * v, 0.006, [['highpass', 3000]]);
    } else if (kind === 'clap') {
      for (const d of [0, 0.01, 0.021]) this.burst(this.noise, t + d, 0.5 * v, 0.011, [['bandpass', 1250, 1.3]]);
      this.burst(this.noise, t + 0.03, 0.42 * v, 0.2, [['bandpass', 1250, 1.1]]);
    } else {
      this.thump(t, 230, 180, 0.05, 0.3 * v, 0.11);
      this.burst(this.noise, t, 0.45 * v, 0.18, [['highpass', 1800]]);
    }
  }

  /** Synthesised drums for before the recordings load. */
  private fallbackDrum(kind: DrumKind, t: number, velocity: number): void {
    const v = velocity / 127;
    switch (kind) {
      case 'kick':
        this.thump(t, 140, 46, 0.11, 0.95 * v, 0.42);
        break;
      case 'snare':
      case 'rimshot':
        this.thump(t, 200, 150, 0.06, 0.3 * v, 0.12);
        this.burst(this.noise, t, 0.45 * v, 0.17, [
          ['highpass', 1200],
          ['bandpass', 3200, 0.6],
        ]);
        break;
      case 'cross':
        this.thump(t, 1700, 1600, 0.02, 0.18 * v, 0.03);
        this.burst(this.noise, t, 0.3 * v, 0.025, [['bandpass', 2800, 2]]);
        break;
      case 'hat':
      case 'pedal':
        this.burst(this.metal, t, 0.3 * v, 0.045, [['highpass', 7500]]);
        break;
      case 'open':
        this.openHat = this.burst(this.metal, t, 0.26 * v, 0.4, [['highpass', 6500]]);
        break;
      case 'ride':
      case 'bell':
        this.burst(this.metal, t, 0.16 * v, 0.9, [['bandpass', 5200, 0.7]]);
        break;
      case 'crash':
        this.burst(this.noise, t, 0.3 * v, 1.7, [['highpass', 4500]]);
        break;
      case 'shaker':
        this.burst(this.noise, t, 0.18 * v, 0.07, [['bandpass', 7000, 1.5]], 0.012);
        break;
      case 'tomHi':
        this.thump(t, 220, 150, 0.15, 0.6 * v, 0.32);
        break;
      case 'tomLo':
        this.thump(t, 140, 92, 0.18, 0.7 * v, 0.4);
        break;
      default:
        this.machineDrum('clap', t, velocity);
    }
  }

  // ------------------------------------------------------------ bass

  bass(sound: BassSound, midi: number, t: number, dur: number, velocity: number): Stop {
    if (sound === 'finger' || sound === 'upright') {
      const stop = this.recorded(sound === 'finger' ? 'bass' : 'upright', midi, t, dur, velocity, this.bassIn, {
        level: sound === 'finger' ? 1.1 : 0.75,
        release: sound === 'finger' ? 0.07 : 0.12,
      });
      if (stop) return stop;
      return synth.tone(VOICES.pluck, midi, t, dur, velocity, this.bassIn);
    }
    return this.synthBass(sound, midi, t, dur, velocity);
  }

  private synthBass(sound: 'synth' | 'sub', midi: number, t: number, dur: number, velocity: number): Stop {
    const ctx = this.ctx;
    const v = (velocity / 127) ** 1.2;
    const f = freq(midi);
    const env = ctx.createGain();
    const oscs: OscillatorNode[] = [];
    const end = t + dur;
    if (sound === 'synth') {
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
    env.connect(this.bassIn);
    const stopAll = (at: number, r: number) => {
      if (typeof env.gain.cancelAndHoldAtTime === 'function') env.gain.cancelAndHoldAtTime(at);
      else env.gain.cancelScheduledValues(at);
      env.gain.setTargetAtTime(0, at, r / 4);
      for (const o of oscs) {
        try {
          o.stop(at + r * 2);
        } catch {
          /* already stopped */
        }
      }
    };
    oscs.forEach((o) => o.start(t));
    stopAll(end, 0.06);
    let cut = false;
    return (at: number) => {
      if (cut || at >= end) return;
      cut = true;
      stopAll(Math.max(t, at), 0.03);
    };
  }

  // ------------------------------------------------------------ guitar

  guitar(sound: GuitarSound, midi: number, t: number, dur: number, velocity: number, short: boolean): Stop {
    const name = GUITAR_SOURCE[sound];
    const double = sound === 'drive' || sound === 'crunch';
    const d = short ? Math.min(dur, 0.08) : dur;
    const opts = { level: GUITAR_LEVEL[sound] * (short ? 1.5 : 1), release: short ? 0.03 : 0.14 };
    const first = this.recorded(name, midi, t, d, velocity, this.amp(sound, double ? 'L' : 'C'), opts);
    if (!first) return synth.tone(VOICES.pluck, midi, t, d, velocity, this.amp(sound, 'C'));
    if (!double) return first;
    // Rock guitars are recorded twice and panned apart: a second take, a hair later and a hair sharper.
    const second = this.recorded(name, midi, t + 0.013, d, velocity * 0.96, this.amp(sound, 'R'), {
      ...opts,
      cents: 6,
    });
    return (at) => {
      first(at);
      second?.(at);
    };
  }

  // ------------------------------------------------------------ keys

  keys(sound: KeysSound, midi: number, t: number, dur: number, velocity: number): Stop {
    switch (sound) {
      case 'piano':
        return synth.tone(VOICES.piano, midi, t, dur, velocity * 0.9, this.pianoIn);
      case 'epiano':
        return (
          this.recorded('rhodes', midi, t, dur, velocity, this.tremIn, { level: 0.45, release: 0.3 }) ??
          synth.tone(VOICES.epiano, midi, t, dur, velocity, this.tremIn)
        );
      case 'organ':
        return this.organ(midi, t, dur, velocity);
      case 'synth':
        return this.pluckSynth(midi, t, dur, velocity);
    }
  }

  /** A tonewheel organ: sine-wave drawbars plus a little key click, into the Leslie. */
  private organ(midi: number, t: number, dur: number, velocity: number): Stop {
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
    // Key click.
    const click = ctx.createBufferSource();
    click.buffer = this.noise;
    const cf = ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.value = 2800;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.05, t);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.008);
    click.connect(cf).connect(cg).connect(this.leslieIn);
    click.start(t, Math.random());
    click.stop(t + 0.02);
    env.connect(this.leslieIn);
    const end = t + dur;
    const stopAll = (at: number) => {
      if (typeof env.gain.cancelAndHoldAtTime === 'function') env.gain.cancelAndHoldAtTime(at);
      else env.gain.cancelScheduledValues(at);
      env.gain.setTargetAtTime(0, at, 0.012);
      for (const o of oscs) {
        try {
          o.stop(at + 0.1);
        } catch {
          /* already stopped */
        }
      }
    };
    oscs.forEach((o) => o.start(t));
    stopAll(end);
    let cut = false;
    return (at) => {
      if (cut || at >= end) return;
      cut = true;
      stopAll(Math.max(t, at));
    };
  }

  /** A bright synth pluck (dance): detuned saws through a filter that snaps shut. */
  private pluckSynth(midi: number, t: number, dur: number, velocity: number): Stop {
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
    filter.connect(env).connect(this.echoIn);
    const end = t + Math.min(dur, 0.6);
    env.gain.setTargetAtTime(0, end, 0.05);
    oscs.forEach((o) => {
      o.start(t);
      o.stop(end + 0.3);
    });
    return NO_STOP;
  }

  // ------------------------------------------------------------ strings

  strings(sound: StringsSound, midi: number, t: number, dur: number, velocity: number): Stop {
    if (sound === 'strings') {
      const opts = { level: 0.75, release: 0.6, attack: 0.09 };
      const left = this.recorded('strings', midi, t, dur, velocity, this.stringsL, { ...opts, cents: -6 });
      if (left) {
        const right = this.recorded('strings', midi, t + 0.01, dur, velocity, this.stringsR, { ...opts, cents: 6 });
        return (at) => {
          left(at);
          right?.(at);
        };
      }
      return synth.tone(VOICES.strings, midi, t, dur, velocity, this.stringsL);
    }
    const l = this.pad(midi, t, dur, velocity, this.stringsL, -8);
    const r = this.pad(midi, t, dur, velocity, this.stringsR, 8);
    return (at) => {
      l(at);
      r(at);
    };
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
    const level = 0.13 * (velocity / 127);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + 0.45);
    const oscs = [
      ['sawtooth', detune, 1],
      ['triangle', -detune, 0.8],
    ].map(([type, d, g]) => {
      const o = ctx.createOscillator();
      o.type = type as OscillatorType;
      o.frequency.value = f;
      o.detune.value = d as number;
      const og = ctx.createGain();
      og.gain.value = g as number;
      o.connect(og).connect(filter);
      return o;
    });
    filter.connect(env).connect(dest);
    const end = t + dur;
    const stopAll = (at: number, r: number) => {
      if (typeof env.gain.cancelAndHoldAtTime === 'function') env.gain.cancelAndHoldAtTime(at);
      else env.gain.cancelScheduledValues(at);
      env.gain.setTargetAtTime(0, at, r / 4);
      for (const o of oscs) {
        try {
          o.stop(at + r * 2);
        } catch {
          /* already stopped */
        }
      }
    };
    oscs.forEach((o) => o.start(t));
    stopAll(end, 1.1);
    let cut = false;
    return (at) => {
      if (cut || at >= end) return;
      cut = true;
      stopAll(Math.max(t, at), 0.25);
    };
  }

  /** Which genre the effects are set up for. */
  get current(): Genre | null {
    return this.genre;
  }
}
