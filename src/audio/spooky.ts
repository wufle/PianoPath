/**
 * Everything Ghost House sounds like apart from the piano: wind, sneaky music
 * that changes with the room, and the ghosts. All made with Web Audio, no
 * recordings. It stays well under the piano, because hearing your own soft
 * notes is the point of the game.
 */
import { midiToFreq } from '../music/notes';

/** What the music is doing. */
export type SpookyMood = 'sneak' | 'danger' | 'knock' | 'lamps' | 'lullaby' | 'silent';

const BPM = 100;
/** One eighth note. */
const STEP = 60 / BPM / 2;
/** The music sits below even a soft piano note (measured in the browser). */
const MUSIC = 0.27;
const WIND = 0.09;
/** Schedule this far ahead. */
const AHEAD = 0.25;

/** Four bars, one chord each: root, third, fifth. */
const MINOR = [
  [45, 48, 52],
  [45, 48, 52],
  [50, 53, 57],
  [40, 44, 47],
] as const;
const SLEEPY = [
  [48, 52, 55],
  [53, 57, 60],
  [55, 59, 62],
  [48, 52, 55],
] as const;
/** The tiptoe tune: one note per eighth over four bars (0 = rest). */
// prettier-ignore
const TIPTOE = [
  0, 0, 76, 0, 0, 77, 76, 0,  0, 0, 72, 0, 0, 0, 0, 0,
  0, 0, 74, 0, 0, 77, 74, 0,  0, 71, 0, 68, 0, 0, 0, 0,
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
    this.step = (Math.ceil(this.step / 8) * 8) % 32;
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
      this.step = (this.step + 1) % 32;
      this.nextAt += STEP;
    }
  }

  private playStep(step: number, t0: number): void {
    const bar = Math.floor(step / 8);
    const i = step % 8;
    // Off-beats lean back a little, like creeping feet.
    const t = t0 + (i % 2 ? STEP * 0.16 : 0);
    const out = this.music;
    const chord = (this.mood === 'lullaby' ? SLEEPY : MINOR)[bar]!;
    const [root, third, fifth] = chord;
    switch (this.mood) {
      case 'sneak':
        if (i === 0) this.pizz(root, t, 0.2, out);
        if (i === 3) this.pizz(fifth, t, 0.11, out);
        if (i === 4) this.pizz(root - (root > 45 ? 5 : -7), t, 0.16, out);
        if (TIPTOE[step]) this.box(TIPTOE[step]!, t, 0.045, out);
        break;
      case 'danger': {
        // Low strings trot faster in the ear as the ghost floats closer.
        const g = 0.1 + this.tension * 0.12;
        this.pizz(root - 12, t, i % 2 ? g * 0.55 : g, out);
        if (this.tension > 0.45 || i % 4 === 0) this.thump(t, 0.1 + this.tension * 0.16, out);
        if (i === 6) this.pizz([third, root + 3, third, fifth][bar]! + 12, t, 0.09, out);
        break;
      }
      case 'knock':
        if (i === 0 || i === 4) this.pizz(i ? fifth - 12 : root, t, 0.15, out);
        if (i % 2 === 0) this.wood(i % 4 ? 760 : 980, t, 0.05, out);
        break;
      case 'lamps': {
        const up = [root, third, fifth, root + 12, third + 12, fifth + 12, root + 24, third + 24];
        const lit = 3 + Math.round(this.tension * 5);
        if (i < lit) this.pizz(up[i]!, t, 0.09 + this.tension * 0.06, out);
        break;
      }
      case 'lullaby': {
        const rock = [root + 12, 0, fifth + 12, 0, third + 24, 0, fifth + 12, 0][i]!;
        if (rock) this.box(rock, t0, 0.17 * (1 - this.tension * 0.5), out);
        break;
      }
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

  /** A little music box. */
  private box(midi: number, t: number, peak: number, out: AudioNode = this.bus): void {
    const f = midiToFreq(midi);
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

  /** "Hm?" */
  stir(): void {
    this.glide(
      [
        [0, 290],
        [0.12, 270],
        [0.36, 400],
      ],
      this.soon,
      0.09,
      { type: 'triangle', vibrato: 20, cutoff: 900 },
    );
  }

  /** Somebody woke up. */
  wake(): void {
    const t = this.soon;
    this.glide(
      [
        [0, 330],
        [0.16, 900],
        [0.45, 820],
        [0.85, 420],
      ],
      t,
      0.11,
      { vibrato: 55, rate: 7.5 },
    );
    this.glide(
      [
        [0, 333],
        [0.16, 912],
        [0.45, 826],
        [0.85, 418],
      ],
      t,
      0.04,
      { type: 'sawtooth', vibrato: 55, rate: 7.5, cutoff: 1500 },
    );
    for (const m of [57, 60, 63, 66]) this.pizz(m, t, 0.07, this.bus);
    this.thump(t, 0.25);
    this.blow(0.35);
  }

  /** A candle goes out. */
  blow(delay = 0): void {
    this.hiss(this.soon + delay, 0.4, 0.13, 1800, 500, 0.8, 0.05);
  }

  /** The ghost got such a fright that it whizzes off like a balloon. */
  flee(big: boolean): void {
    const t = this.soon;
    const k = big ? 0.62 : 1;
    this.thump(t, 0.28);
    this.hiss(t, 0.25, 0.16, 900, 2600, 0.7, 0.01);
    this.glide(
      [
        [0, 520 * k],
        [0.12, 1080 * k],
        [0.3, 980 * k],
      ],
      t + 0.02,
      0.1,
      { vibrato: 40, rate: 9 },
    );
    this.glide(
      [
        [0, 980 * k],
        [0.25, 620 * k],
        [0.45, 1300 * k],
        [0.65, 820 * k],
        [0.85, 1650 * k],
        [1.15, 2300 * k],
      ],
      t + 0.28,
      0.075,
      { vibrato: 70, rate: 11 },
    );
    this.hiss(t + 0.25, 0.9, 0.05, 1200, 5200, 1.2, 0.1);
  }

  /** A boo that lands, but the ghost isn't gone yet. */
  hit(): void {
    const t = this.soon;
    this.thump(t, 0.28);
    this.glide(
      [
        [0, 700],
        [0.1, 430],
        [0.34, 340],
      ],
      t + 0.02,
      0.1,
      { type: 'triangle', vibrato: 60, rate: 12, cutoff: 1600 },
    );
  }

  giggle(): void {
    const t = this.soon + 0.05;
    [0, 1, 2, 3, 4].forEach((i) => {
      const f = 640 + (i % 2) * 130 - i * 22;
      this.glide(
        [
          [0, f * 0.86],
          [0.04, f],
          [0.105, f * 0.8],
        ],
        t + i * 0.115,
        0.11 - i * 0.01,
        { type: 'triangle', cutoff: 2200, attack: 0.015 },
      );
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

  /** Lamp number `i` catches, as brightly as it was played. */
  lamp(i: number, level: number): void {
    const t = this.soon;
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

  /** The crying ghost calms down a little. */
  soothe(i: number): void {
    this.glide(
      [
        [0, 620 - i * 60],
        [0.18, 700 - i * 70],
        [0.5, 480 - i * 50],
      ],
      this.soon + 0.08,
      0.085 - i * 0.012,
      { vibrato: 30, rate: 5 },
    );
  }

  sob(): void {
    const t = this.soon + 0.05;
    [0, 0.2, 0.38].forEach((d, i) =>
      this.glide(
        [
          [0, 640 - i * 40],
          [0.05, 760 - i * 40],
          [0.17, 520 - i * 40],
        ],
        t + d,
        0.09,
        { type: 'triangle', vibrato: 50, rate: 14, cutoff: 1800 },
      ),
    );
  }

  /** Fast asleep: a long breath and a tiny whistle. */
  asleep(): void {
    const t = this.soon + 0.1;
    this.hiss(t, 0.9, 0.05, 500, 260, 1.5, 0.3);
    this.glide(
      [
        [0, 1150],
        [0.5, 1500],
        [0.9, 950],
      ],
      t + 0.8,
      0.03,
      { attack: 0.2, vibrato: 15 },
    );
  }

  win(): void {
    const t = this.soon + 0.25;
    [57, 61, 64, 69, 73, 76, 81].forEach((m, i) => this.box(m + 12, t + i * 0.09, 0.08));
    for (const m of [45, 52, 57, 61]) this.pizz(m, t + 0.68, 0.1, this.bus);
    for (const m of [81, 85, 88, 93]) this.box(m, t + 0.68, 0.045);
    this.thump(t + 0.68, 0.2);
    window.setTimeout(() => this.giggle(), 1500);
  }

  lose(): void {
    const t = this.soon + 0.2;
    [52, 51, 50, 49].forEach((m, i) => {
      const f = midiToFreq(m);
      const last = i === 3;
      this.glide(
        [
          [0, f],
          [last ? 1.1 : 0.3, f * (last ? 0.94 : 0.99)],
        ],
        t + i * 0.34,
        0.13,
        { type: 'sawtooth', vibrato: last ? 60 : 12, cutoff: 700 },
      );
    });
    window.setTimeout(() => this.giggle(), 1900);
  }
}
