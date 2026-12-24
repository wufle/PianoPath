/**
 * Everything Ghost House sounds like apart from the piano: wind, a slow dark
 * beat that changes with the room, and the ghosts. All made with Web Audio, no
 * recordings. It stays well under the piano, because hearing your own soft
 * notes is the point of the game.
 */
import { midiToFreq } from '../music/notes';

/** What the music is doing. */
export type SpookyMood = 'sneak' | 'danger' | 'knock' | 'lamps' | 'scream' | 'still' | 'silent';

const BPM = 74;
/** One sixteenth: four to a beat, sixteen to a bar. */
const STEP = 60 / BPM / 4;
const LOOP = 64;
/** The music sits below even a soft piano note (measured in the browser). */
const MUSIC = 0.27;
const WIND = 0.09;
/** Schedule this far ahead. */
const AHEAD = 0.25;

/** Four bars, one low note each: A, A, B flat (the nasty one), E. */
const BASS = [33, 33, 34, 28] as const;
const CHORDS = [
  [57, 60, 64],
  [57, 60, 65],
  [58, 62, 65],
  [56, 59, 64],
] as const;
/** A music box somebody should have thrown out: one note per sixteenth (0 = rest). */
// prettier-ignore
const BOX = [
  81, 0, 0, 0, 84, 0, 0, 0,  83, 0, 0, 0, 0, 0, 0, 0,
  81, 0, 0, 0, 84, 0, 0, 0,  87, 0, 86, 0, 0, 0, 0, 0,
  82, 0, 0, 0, 86, 0, 0, 0,  85, 0, 0, 0, 0, 0, 82, 0,
  80, 0, 0, 0, 0, 0, 83, 0,  0, 0, 0, 0, 76, 0, 0, 0,
];

export class Spooky {
  private bus: GainNode;
  private music: GainNode;
  private wind: AudioNode[] = [];
  private windGain: GainNode;
  private noise: AudioBuffer;
  private timer = 0;
  private step = 0;
  private nextAt = 0;
  private mood: SpookyMood = 'silent';
  /** 0–1: how close the ghost is, or how many lamps are lit. */
  private tension = 0;
  private musicOn = true;

  constructor(
    private ctx: BaseAudioContext,
    out: AudioNode,
  ) {
    this.bus = ctx.createGain();
    this.bus.connect(out);
    this.music = ctx.createGain();
    this.music.gain.value = MUSIC;
    this.music.connect(this.bus);
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windGain.connect(this.bus);
    const n = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }

  // ------------------------------------------------------------ background

  start(): void {
    this.startWind();
    this.nextAt = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(this.ctx.currentTime + AHEAD), 60);
  }

  stop(): void {
    window.clearInterval(this.timer);
    this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    window.setTimeout(() => {
      this.wind.forEach((w) => {
        if (w instanceof AudioScheduledSourceNode) w.stop();
      });
      this.bus.disconnect();
    }, 900);
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    this.music.gain.setTargetAtTime(on ? MUSIC : 0, this.ctx.currentTime, 0.1);
    this.windGain.gain.setTargetAtTime(on ? WIND : 0, this.ctx.currentTime, 0.4);
  }

  setMood(mood: SpookyMood, tension = 0): void {
    this.tension = tension;
    if (mood === this.mood) return;
    // A new mood starts on a new bar.
    if (this.mood === 'silent' || mood === 'silent') this.nextAt = Math.max(this.nextAt, this.ctx.currentTime + 0.05);
    this.mood = mood;
    this.step = (Math.ceil(this.step / 16) * 16) % LOOP;
  }

  private startWind(): void {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420;
    bp.Q.value = 5;
    // Two slow, unrelated wobbles make it rise and fall like gusts.
    for (const [rate, depth] of [
      [0.11, 190],
      [0.27, 90],
    ] as const) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rate;
      const g = ctx.createGain();
      g.gain.value = depth;
      lfo.connect(g).connect(bp.frequency);
      lfo.start();
      this.wind.push(lfo);
    }
    src.connect(bp).connect(this.windGain);
    src.start();
    this.wind.push(src);
    this.windGain.gain.setTargetAtTime(this.musicOn ? WIND : 0, ctx.currentTime, 1.5);
  }

  /** Schedule the music up to `until` (audio time). */
  schedule(until: number): void {
    if (this.nextAt < this.ctx.currentTime - 0.5) this.nextAt = this.ctx.currentTime + 0.05;
    while (this.nextAt < until) {
      if (this.musicOn && this.mood !== 'silent') this.playStep(this.step, this.nextAt);
      this.step = (this.step + 1) % LOOP;
      this.nextAt += STEP;
    }
  }

  private playStep(step: number, t0: number): void {
    const bar = Math.floor(step / 16);
    const i = step % 16;
    // Off-beats lean back a little.
    const t = t0 + (i % 2 ? STEP * 0.14 : 0);
    const out = this.music;
    const root = BASS[bar]!;
    const chord = CHORDS[bar]!;
    const k = this.tension;
    switch (this.mood) {
      case 'sneak':
        if (i === 0) this.sub(root, t, 0.3, 0.9, out);
        if (i === 10) this.sub(root + (bar === 2 ? 1 : 0), t, 0.2, 0.4, out);
        if (i === 0 || i === 7) this.kick(t, 0.16, out);
        if (i === 8) this.snap(t, 0.1, out);
        if (i % 2 === 0) this.hat(t, i % 4 ? 0.014 : 0.024, out);
        if (bar % 2 && i >= 13) this.hat(t, 0.016, out);
        if (BOX[step]) this.box(BOX[step]!, t, 0.042, out, 14);
        break;
      case 'danger': {
        // The closer it gets, the busier it gets.
        if ([0, 3, 6, 10].includes(i)) this.growl(i === 6 ? root + 1 : root, t, 0.1 + k * 0.08, STEP * 2.4, out);
        if (i === 0 || i === 6 || i === 10) this.kick(t, 0.3, out);
        if (i === 8) this.snap(t, 0.2, out);
        if (i % 2 === 0 || k > 0.35) this.hat(t, 0.03 + (i % 4 ? 0 : 0.014), out);
        if (k > 0.65) this.hat(t + STEP / 2, 0.03, out);
        if (i === 14) this.stab(chord, t, 0.05 + k * 0.04, out);
        break;
      }
      case 'knock':
        if (i === 0 || i === 6) this.sub(root, t, 0.26, 0.4, out);
        if (i === 0 || i === 10) this.kick(t, 0.2, out);
        if (i === 8) this.snap(t, 0.13, out);
        if ([2, 5, 12, 14].includes(i)) this.wood(i % 3 ? 620 : 840, t, 0.06, out);
        if (i % 2 === 0) this.hat(t, 0.018, out);
        break;
      case 'lamps': {
        // Climbs as more lamps are lit.
        const up = [0, 1, 2, 0, 1, 2, 0, 1].map((n, q) => chord[n]! + 12 * Math.floor(q / 3) - 12);
        const lit = 3 + Math.round(k * 5);
        if (i % 2 === 0 && i / 2 < lit) this.pizz(up[i / 2]!, t, 0.1 + k * 0.07, out);
        if (i === 0) this.sub(root, t, 0.24, 0.8, out);
        if (i % 4 === 0 && k > 0.2) this.kick(t, 0.1 + k * 0.14, out);
        if (k > 0.5) this.hat(t, 0.022, out);
        break;
      }
      case 'scream': {
        // Wound up tight to begin with, and coming apart as she quietens.
        const calm = 1 - k;
        if (i % 4 === 0 && k < 0.7) this.kick(t, 0.2 * calm, out);
        if (i % 8 === 0) this.stab(chord, t, 0.055 * calm + 0.01, out);
        if (BOX[step]) this.box(BOX[step]! - 12, t, 0.07, out, 40 * calm);
        if (i === 0) this.sub(root, t, 0.2, 1.2, out);
        break;
      }
      case 'still':
        // Only your own heart.
        if (i === 0 || i === 8 || (k > 0.5 && i === 12)) {
          this.thump(t, 0.42, out);
          this.thump(t + 0.19, 0.28, out);
        }
        if (step === 0 || step === 32)
          this.glide(
            [
              [0, 1390],
              [6, 1480],
            ],
            t,
            0.012,
            { attack: 2, vibrato: 25, rate: 5, out },
          );
        break;
    }
  }

  // ------------------------------------------------------------ building blocks

  /** Up, then dying away like a plucked string; or, with `hold`, sung for a while first. */
  private env(t: number, attack: number, peak: number, length: number, out: AudioNode, hold = false): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    if (hold) g.gain.setValueAtTime(Math.max(0.0002, peak), t + Math.max(attack, length * 0.55));
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    g.connect(out);
    return g;
  }

  /** A voice sliding through some pitches (Hz), with a wobble: every ghost noise starts here. */
  private glide(
    path: readonly [at: number, hz: number][],
    t: number,
    peak: number,
    opts: {
      type?: OscillatorType;
      vibrato?: number;
      rate?: number;
      attack?: number;
      cutoff?: number;
      hold?: boolean;
      out?: AudioNode;
    } = {},
  ): void {
    const { ctx } = this;
    const length = path[path.length - 1]![0];
    const o = ctx.createOscillator();
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(path[0]![1], t);
    for (const [at, hz] of path.slice(1)) o.frequency.exponentialRampToValueAtTime(hz, t + at);
    if (opts.vibrato) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = opts.rate ?? 6.5;
      const depth = ctx.createGain();
      depth.gain.value = opts.vibrato;
      lfo.connect(depth).connect(o.detune);
      lfo.start(t);
      lfo.stop(t + length + 0.05);
    }
    const g = this.env(t, opts.attack ?? 0.04, peak, length, opts.out ?? this.bus, opts.hold ?? true);
    if (opts.cutoff) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = opts.cutoff;
      o.connect(lp).connect(g);
    } else o.connect(g);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  private hiss(
    t: number,
    length: number,
    peak: number,
    from: number,
    to: number,
    q = 1,
    attack = 0.02,
    out: AudioNode = this.bus,
  ): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = q;
    bp.frequency.setValueAtTime(from, t);
    bp.frequency.exponentialRampToValueAtTime(to, t + length);
    src.connect(bp).connect(this.env(t, attack, peak, length, out));
    src.start(t, Math.random());
    src.stop(t + length + 0.05);
  }

  /** A deep sine that bends up into its note. */
  private sub(midi: number, t: number, peak: number, length: number, out: AudioNode): void {
    const f = midiToFreq(midi + 12);
    const path: [number, number][] = [
      [0, f * 0.86],
      [0.07, f],
      [length, f],
    ];
    this.glide(path, t, peak, { attack: 0.01, out });
    // A little edge, so small speakers can hear it too.
    this.glide(path, t, peak * 0.16, { type: 'sawtooth', cutoff: 420, attack: 0.01, out });
  }

  /** A dirty bass note. */
  private growl(midi: number, t: number, peak: number, length: number, out: AudioNode): void {
    const f = midiToFreq(midi + 12);
    for (const d of [0.994, 1.007])
      this.glide(
        [
          [0, f * d],
          [length, f * d],
        ],
        t,
        peak,
        { type: 'sawtooth', cutoff: 520 + this.tension * 900, attack: 0.008, out },
      );
  }

  private stab(chord: readonly number[], t: number, peak: number, out: AudioNode): void {
    // The extra note is a half step out, on purpose.
    for (const m of [...chord, chord[0]! + 13]) {
      const f = midiToFreq(m);
      this.glide(
        [
          [0, f],
          [0.3, f * 0.985],
        ],
        t,
        peak,
        { type: 'sawtooth', cutoff: 1500, attack: 0.006, hold: false, out },
      );
    }
  }

  private kick(t: number, peak: number, out: AudioNode): void {
    this.glide(
      [
        [0, 150],
        [0.05, 58],
        [0.28, 44],
      ],
      t,
      peak,
      { attack: 0.003, hold: false, out },
    );
  }

  private snap(t: number, peak: number, out: AudioNode): void {
    this.hiss(t, 0.05, peak, 1900, 1700, 2.2, 0.002, out);
    this.hiss(t + 0.012, 0.16, peak * 0.7, 2300, 1500, 1.1, 0.002, out);
  }

  private hat(t: number, peak: number, out: AudioNode): void {
    this.hiss(t, 0.045, peak, 8500, 8000, 0.8, 0.001, out);
  }

  /** A plucked double bass. */
  private pizz(midi: number, t: number, peak: number, out: AudioNode): void {
    const f = midiToFreq(midi);
    this.glide(
      [
        [0, f * 1.01],
        [0.05, f],
        [0.42, f],
      ],
      t,
      peak,
      { type: 'triangle', attack: 0.006, cutoff: 900, hold: false, out },
    );
    this.glide(
      [
        [0, f * 2],
        [0.2, f * 2],
      ],
      t,
      peak * 0.3,
      { attack: 0.004, hold: false, out },
    );
  }

  /** A little music box, more or less in tune (`sour`, in hundredths of a half step). */
  private box(midi: number, t: number, peak: number, out: AudioNode = this.bus, sour = 0): void {
    const f = midiToFreq(midi + (Math.random() * 2 - 1) * (sour / 100));
    this.glide(
      [
        [0, f],
        [1.3, f],
      ],
      t,
      peak,
      { attack: 0.003, hold: false, out },
    );
    this.glide(
      [
        [0, f * 3.01],
        [0.35, f * 3.01],
      ],
      t,
      peak * 0.3,
      { attack: 0.002, hold: false, out },
    );
  }

  private thump(t: number, peak: number, out: AudioNode = this.bus): void {
    this.glide(
      [
        [0, 105],
        [0.12, 48],
        [0.45, 44],
      ],
      t,
      peak,
      { attack: 0.005, hold: false, out },
    );
  }

  private wood(hz: number, t: number, peak: number, out: AudioNode = this.bus): void {
    this.glide(
      [
        [0, hz],
        [0.07, hz * 0.8],
      ],
      t,
      peak,
      { type: 'triangle', attack: 0.002, hold: false, out },
    );
    this.hiss(t, 0.03, peak * 0.8, hz * 2, hz * 2, 2, 0.002, out);
  }

  private get soon(): number {
    return this.ctx.currentTime + 0.01;
  }

  // ------------------------------------------------------------ things that happen

  /** The low notes that answer the player's tune. */
  answer(midi: number, level: number): void {
    this.pizz(midi, this.soon, 0.07 + level * 0.2, this.bus);
    if (level > 0.75) this.thump(this.soon, level * 0.18);
  }

  /** A sock on a floorboard. */
  tiptoe(): void {
    this.glide(
      [
        [0, 190],
        [0.06, 120],
      ],
      this.soon + 0.06,
      0.035,
      { attack: 0.005 },
    );
    this.hiss(this.soon + 0.06, 0.07, 0.02, 700, 400);
  }

  /** An old floorboard. */
  creak(peak = 0.05): void {
    const f = 260 + Math.random() * 90;
    this.glide(
      [
        [0, f],
        [0.1, f * 1.25],
        [0.24, f * 0.92],
      ],
      this.soon,
      peak,
      { type: 'sawtooth', vibrato: 90, rate: 38, cutoff: 1300 },
    );
  }

  /** One of them turning over. */
  stir(): void {
    this.glide(
      [
        [0, 150],
        [0.18, 128],
        [0.6, 190],
      ],
      this.soon,
      0.13,
      { type: 'sawtooth', vibrato: 60, rate: 19, cutoff: 800, attack: 0.08 },
    );
    this.hiss(this.soon, 0.6, 0.05, 500, 300, 1.5, 0.2);
  }

  /** It's got you. Sudden rather than loud: about as loud as a strong piano note. */
  wake(): void {
    const t = this.soon;
    for (const [m, d] of [
      [69, 0],
      [70, 0],
      [75, 0.01],
      [76, 0.01],
      [82, 0.02],
    ] as const) {
      const f = midiToFreq(m);
      this.glide(
        [
          [0, f * 0.7],
          [0.05, f * 1.06],
          [0.5, f],
          [0.9, f * 0.8],
        ],
        t + d,
        0.055,
        { type: 'sawtooth', vibrato: 90, rate: 17, cutoff: 3200, attack: 0.008 },
      );
    }
    this.glide(
      [
        [0, 500],
        [0.07, 1500],
        [0.4, 1300],
        [0.75, 500],
      ],
      t,
      0.12,
      { vibrato: 140, rate: 23, attack: 0.01 },
    );
    this.hiss(t, 0.7, 0.2, 2600, 700, 0.6, 0.005);
    this.thump(t, 0.4);
    // The torch stutters.
    for (const d of [0.95, 1.02, 1.12]) this.wood(2400, t + d, 0.04);
  }

  /** The eye closes. */
  eyeShuts(): void {
    const t = this.soon;
    this.hiss(t, 0.14, 0.12, 900, 300, 2, 0.02);
    this.wood(140, t + 0.12, 0.2);
    this.hiss(t + 0.3, 1.1, 0.07, 420, 240, 1.2, 0.35);
  }

  /** A lamp goes out. */
  blow(delay = 0): void {
    this.hiss(this.soon + delay, 0.4, 0.13, 1800, 500, 0.8, 0.05);
  }

  /** It bursts: a shriek cut short, then slime everywhere. */
  flee(big: boolean): void {
    const t = this.soon;
    const k = big ? 0.6 : 1;
    this.glide(
      [
        [0, 420 * k],
        [0.12, 1250 * k],
        [0.2, 1500 * k],
      ],
      t,
      0.13,
      { type: 'sawtooth', vibrato: 120, rate: 28, cutoff: 2600, attack: 0.01 },
    );
    this.thump(t + 0.18, big ? 0.55 : 0.4);
    this.hiss(t + 0.18, big ? 0.5 : 0.3, 0.34, 1500, 220, 0.7, 0.004);
    // Wet bits landing.
    const bits = big ? 12 : 7;
    for (let i = 0; i < bits; i++) {
      const at = t + 0.28 + i * 0.07 + Math.random() * 0.05;
      const f = 240 + Math.random() * 420;
      this.glide(
        [
          [0, f],
          [0.03, f * 0.45],
          [0.09, f * 1.25],
        ],
        at,
        0.12 * (1 - i / (bits + 3)),
        { attack: 0.004, hold: false },
      );
      this.hiss(at, 0.06, 0.09 * (1 - i / (bits + 3)), 1100, 400, 1.5, 0.003);
    }
  }

  /** A shout that lands, but it isn't gone yet. */
  hit(): void {
    const t = this.soon;
    this.thump(t, 0.35);
    this.hiss(t, 0.14, 0.2, 1200, 300, 0.8, 0.003);
    this.glide(
      [
        [0, 310],
        [0.1, 190],
        [0.42, 120],
      ],
      t + 0.02,
      0.17,
      { type: 'sawtooth', vibrato: 110, rate: 31, cutoff: 1300 },
    );
  }

  /** "Heh. Heh. Heh." Not impressed. */
  giggle(): void {
    const t = this.soon + 0.05;
    [0, 1, 2, 3].forEach((i) => {
      const f = 205 - i * 14;
      this.glide(
        [
          [0, f * 1.12],
          [0.05, f],
          [0.15, f * 0.78],
        ],
        t + i * 0.2,
        0.2 - i * 0.025,
        { type: 'sawtooth', cutoff: 1100, attack: 0.02, vibrato: 40, rate: 24 },
      );
      this.hiss(t + i * 0.2, 0.12, 0.05, 1100, 700, 2, 0.02);
    });
  }

  knock(level: number): void {
    const t = this.soon;
    this.wood(330, t, 0.1 + level * 0.32);
    this.thump(t, 0.05 + level * 0.18);
  }

  doorOpens(): void {
    const t = this.soon + 0.12;
    this.wood(1500, t, 0.08);
    this.glide(
      [
        [0, 85],
        [0.35, 150],
        [0.6, 120],
        [0.95, 210],
      ],
      t + 0.08,
      0.09,
      { type: 'sawtooth', vibrato: 160, rate: 23, cutoff: 1500, attack: 0.1 },
    );
  }

  /** Lamp number `i` comes on, as brightly as it was played. */
  lamp(i: number, level: number): void {
    const t = this.soon;
    this.glide(
      [
        [0, 100],
        [0.3 + level * 0.3, 100],
      ],
      t,
      0.04 + level * 0.07,
      { type: 'sawtooth', cutoff: 900 + level * 1600, attack: 0.004 },
    );
    this.hiss(t, 0.16 + level * 0.35, 0.04 + level * 0.13, 700, 2600, 0.8, 0.03);
    this.box([69, 72, 76, 79, 81, 84][Math.min(5, i)]!, t + 0.04, 0.03 + level * 0.08);
  }

  lampsBright(): void {
    [69, 72, 76, 81, 84, 88].forEach((m, i) => this.box(m, this.soon + 0.12 + i * 0.06, 0.09));
    this.hiss(this.soon, 0.9, 0.1, 600, 4200, 0.7, 0.2);
  }

  lampsOut(): void {
    [0, 0.09, 0.18].forEach((d) => this.blow(d));
  }

  /** Winding down, one notch at a time. */
  soothe(i: number): void {
    this.glide(
      [
        [0, 760 - i * 90],
        [0.12, 840 - i * 100],
        [0.55, 420 - i * 45],
      ],
      this.soon + 0.08,
      0.1 - i * 0.015,
      { type: 'triangle', vibrato: 90 - i * 15, rate: 13 - i, cutoff: 2200 },
    );
  }

  /** Dolly, at full blast. */
  sob(): void {
    const t = this.soon + 0.04;
    for (const d of [1, 1.06])
      this.glide(
        [
          [0, 620 * d],
          [0.1, 1180 * d],
          [0.5, 1080 * d],
          [0.75, 640 * d],
        ],
        t,
        0.07,
        { type: 'sawtooth', vibrato: 130, rate: 21, cutoff: 2800 },
      );
  }

  /** Out cold: a long breath out, and something heavy hits the floor. */
  asleep(): void {
    const t = this.soon + 0.1;
    this.hiss(t, 1.0, 0.08, 600, 240, 1.4, 0.3);
    this.thump(t + 0.95, 0.24);
  }

  win(): void {
    const t = this.soon + 0.25;
    // A riff, a gap, and one big chord.
    [33, 33, 36, 33, 38, 36].forEach((m, i) => {
      const at = t + [0, 0.16, 0.32, 0.56, 0.72, 0.88][i]!;
      this.growl(m, at, 0.08, 0.15, this.bus);
      this.kick(at, 0.16, this.bus);
    });
    const end = t + 1.2;
    for (const m of [33, 40, 45]) this.growl(m, end, 0.08, 1.6, this.bus);
    for (const m of [69, 73, 76, 81]) this.box(m, end, 0.08);
    this.kick(end, 0.3, this.bus);
    this.hiss(end, 1.2, 0.1, 7000, 3000, 0.5, 0.004);
  }

  lose(): void {
    // The torch dies.
    const t = this.soon + 0.2;
    this.glide(
      [
        [0, 190],
        [1.1, 34],
      ],
      t,
      0.2,
      { type: 'sawtooth', cutoff: 900, attack: 0.01 },
    );
    this.wood(1800, t, 0.08);
    this.thump(t + 1.15, 0.4);
    window.setTimeout(() => this.giggle(), 1700);
  }
}
