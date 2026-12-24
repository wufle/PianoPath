/**
 * Runaway Train's sound: the band (jam instruments playing the tunes in
 * music/trainTunes.ts), the click, the engine, and whatever is chasing it, all
 * made here from noise and oscillators (fire, horn, roars, the blast from the
 * speakers, the bass drop after a tunnel). Music is booked a moment ahead on
 * the audio clock, lined up with the moment it will be *heard*, so the rings on
 * screen, the click and the player's presses all share one clock.
 *
 * With a microphone listening, everything with a pitch is left out, so the app
 * can only hear the player's own piano.
 */
import { markAppSounding, micGate } from '../input/bus';
import { countIn, stretches, type Rating, type Monster, type Stretch, type TrainLevel } from '../music/train';
import { TRAIN_TUNES, bandStep, soundsOf, type BandEvent, type TrainTune } from '../music/trainTunes';
import { JamSound } from './jam/sound';
import { getInstrument, type Part } from './jam/instruments';
import { synth, type RoomSound } from './synth';
import { VOICES, type VoiceDef } from './voices';

/** How far ahead notes are booked, in seconds. */
const LOOKAHEAD = 0.25;
/** The click's pitches (see synth.click), kept away from the microphone. */
const CLICK_NOTES = [88, 93];
/** The horn's chord: a big ugly A minor. */
const HORN = [45, 52, 57, 60];

/** The band under the player's piano. */
const MIX: Record<Part, number> = {
  drums: 0.6,
  perc: 0.4,
  bass: 0.62,
  guitar: 0.5,
  keys: 0.5,
  strings: 0.42,
  horns: 0.5,
  sparkle: 0.62,
  singers: 0.4,
};

/** A long, dark, brick-walled echo. */
const TUNNEL_ROOM: RoomSound = { tail: 3.4, wet: 0.6, predelay: 0.03, tone: 2600 };

/** A ring lighting up: an electric ping. */
const PING: VoiceDef = {
  ...VOICES.bells,
  partials: [
    { type: 'triangle', mult: 1, gain: 1 },
    { type: 'square', mult: 1, gain: 0.16 },
    { type: 'triangle', mult: 2, gain: 0.3 },
  ],
  level: 0.085,
};

/** A monster's voice: a rough note that slides, shaken by a growl, with breath over it. */
interface Voice {
  wave: OscillatorType;
  /** Pitch in Hz: at the start, at its highest and at the end. */
  pitch: [number, number, number];
  /** Shakes per second, and how hard. */
  growl: [number, number];
  /** The shape of the mouth: a filter that opens and shuts. */
  mouth: [number, number];
  breath: number;
  dur: number;
  gain: number;
}

const VOICE: Record<Monster, Voice> = {
  zombies: {
    wave: 'sawtooth',
    pitch: [92, 118, 70],
    growl: [23, 0.5],
    mouth: [420, 900],
    breath: 0.07,
    dur: 1.1,
    gain: 0.2,
  },
  wolf: {
    wave: 'sawtooth',
    pitch: [110, 164, 82],
    growl: [38, 0.75],
    mouth: [500, 1500],
    breath: 0.13,
    dur: 0.95,
    gain: 0.2,
  },
  yeti: {
    wave: 'sawtooth',
    pitch: [62, 88, 48],
    growl: [31, 0.8],
    mouth: [380, 1100],
    breath: 0.16,
    dur: 1.3,
    gain: 0.26,
  },
  kraken: {
    wave: 'square',
    pitch: [52, 76, 40],
    growl: [11, 0.9],
    mouth: [240, 760],
    breath: 0.12,
    dur: 1.4,
    gain: 0.24,
  },
  bat: {
    wave: 'triangle',
    pitch: [210, 260, 120],
    growl: [6.5, 1],
    mouth: [900, 1800],
    breath: 0.1,
    dur: 1.2,
    gain: 0.2,
  },
  ghost: {
    wave: 'triangle',
    pitch: [233, 311, 196],
    growl: [5, 0.45],
    mouth: [800, 1500],
    breath: 0.09,
    dur: 1.5,
    gain: 0.17,
  },
  worm: {
    wave: 'sawtooth',
    pitch: [70, 190, 45],
    growl: [52, 0.7],
    mouth: [600, 2400],
    breath: 0.2,
    dur: 1.1,
    gain: 0.18,
  },
  robot: {
    wave: 'square',
    pitch: [82, 82, 55],
    growl: [16, 1],
    mouth: [700, 1600],
    breath: 0.04,
    dur: 0.8,
    gain: 0.17,
  },
};

/** The audio time that is heard at `perfMs` (performance.now() time). */
export function audioTimeAt(ctx: AudioContext, perfMs: number): number {
  const ts = ctx.getOutputTimestamp?.();
  if (ts?.contextTime && ts.performanceTime) return ts.contextTime + (perfMs - ts.performanceTime) / 1000;
  return ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) + (perfMs - performance.now()) / 1000;
}

export class TrainSound {
  private readonly tune: TrainTune;
  private readonly track: Stretch[];
  private readonly length: number;
  private readonly spb: number;
  private jam: JamSound | null = null;
  private noise: AudioBuffer | null = null;
  private rumble: { src: AudioBufferSourceNode; tone: BiquadFilterNode; gain: GainNode } | null = null;
  private timer = 0;
  private dripTimer = 0;
  /** performance.now() of beat 0. */
  private zero = 0;
  /** audio time − performance time, in seconds, smoothed. */
  private offset: number | null = null;
  private step = 0;
  /** Beats before this are only counted in with the click. */
  private from = 0;
  private tunnel = false;
  private roaredAt = -Infinity;
  /** Set when the microphone is listening. */
  drumsOnly = false;

  constructor(private readonly level: TrainLevel) {
    this.tune = TRAIN_TUNES[level.id]!;
    this.track = stretches(level);
    this.length = this.track.at(-1)!.to;
    this.spb = 60 / level.bpm;
  }

  /** Start loading the band's instruments (as soon as the browser allows sound). */
  prepare(): void {
    if (this.jam) return;
    const graph = synth.graph();
    if (!graph) return;
    this.jam = new JamSound(graph.ctx, graph.master);
    (Object.keys(MIX) as Part[]).forEach((p) => this.jam!.setPart(p, MIX[p]));
    void this.jam.prepare(soundsOf(this.tune));
  }

  /** Play from `from` (a whole beat), with the click counting in before it. `zero` is when beat 0 is. */
  start(zero: number, from: number): void {
    this.stopMusic();
    this.prepare();
    this.zero = zero;
    this.from = from;
    this.offset = null;
    this.step = Math.round((from - countIn(this.level)) * 4);
    this.jam?.out.gain.setTargetAtTime(0.5, this.jam.ctx.currentTime, 0.02);
    this.tick();
    this.timer = window.setInterval(this.tick, 40);
  }

  private stopMusic(): void {
    window.clearInterval(this.timer);
    this.timer = 0;
  }

  /** Hush the band at once (pause, or caught). */
  hush(): void {
    this.stopMusic();
    this.jam?.out.gain.setTargetAtTime(0, this.jam.ctx.currentTime, 0.06);
    this.setSpeed(0);
  }

  /** Leave the game: everything off, and the usual room back. */
  dispose(): void {
    this.setTunnel(false);
    this.hush();
    const { jam, rumble } = this;
    window.setTimeout(() => {
      rumble?.src.stop();
      rumble?.gain.disconnect();
      jam?.out.disconnect();
    }, 600);
    this.jam = null;
    this.rumble = null;
  }

  private tick = () => {
    const graph = synth.graph();
    if (!graph) return;
    this.prepare();
    const { ctx } = graph;
    const now = performance.now();
    const measured = audioTimeAt(ctx, now) - now / 1000;
    // Follow the sound card's clock smoothly; jump only if it really moved (e.g. new headphones).
    if (this.offset === null || Math.abs(measured - this.offset) > 0.06) this.offset = measured;
    else this.offset += (measured - this.offset) * 0.05;
    const timeOf = (beat: number) => this.zero / 1000 + beat * this.spb + this.offset!;

    while (this.step <= this.length * 4) {
      const when = timeOf(this.step / 4);
      if (when > ctx.currentTime + LOOKAHEAD) break;
      // Skip anything too late to play (sound was only just allowed).
      if (when > ctx.currentTime - 0.02) this.book(this.step, Math.max(when, ctx.currentTime), timeOf);
      this.step++;
    }
  };

  private book(step: number, when: number, timeOf: (beat: number) => number): void {
    const beat = step / 4;
    const whole = step % 4 === 0;
    const bar = this.level.beatsPerBar;
    if (beat < this.from) {
      if (whole) this.click(((beat % bar) + bar) % bar === 0, when);
      return;
    }
    if (beat >= this.length) return this.finalChord(when);
    const i = this.track.findIndex((s) => beat < s.to);
    const here = this.track[i]!;
    const next = this.track[i + 1];
    if (whole && (here.kind === 'open' || (here.kind === 'mist' && beat % bar === 0)))
      this.click(beat % bar === 0, when);
    // Two blows of the horn before a tunnel, on the beat.
    if (whole && next?.kind === 'tunnel' && here.kind === 'open' && here.to - beat <= 2) this.horn(0.22, when, 0.6);
    // And the drop on the first beat out of it.
    if (beat === here.from && this.track[i - 1]?.kind === 'tunnel') this.drop(when);
    const until = next && next.kind !== here.kind ? here.to : Infinity;
    for (const e of bandStep(this.tune, step, { kind: here.kind, until, drumsOnly: this.drumsOnly }))
      this.play(e, e.at === beat ? when : timeOf(e.at));
  }

  private play(e: BandEvent, when: number): void {
    const jam = this.jam;
    if (!jam) return;
    if (e.type === 'drum') return jam.drum(e.kit, e.kind, when, e.vel);
    const dur = e.dur * this.spb;
    if (e.type === 'note') jam.play(e.sound, this.fit(e.sound, e.midi), when, dur, e.vel);
    else
      jam.chord(e.sound, e.midis, when, dur, e.vel, {
        short: e.short,
        strum: e.up ? 'up' : 'down',
      });
  }

  /** Into the instrument's range (low bass notes on instruments that don't go that far). */
  private fit(id: string, midi: number): number {
    const [low, high] = getInstrument(id).range;
    let m = midi;
    while (m < low) m += 12;
    while (m > high) m -= 12;
    return m;
  }

  private finalChord(when: number): void {
    const jam = this.jam;
    if (!jam) return;
    jam.drum('kit-studio', 'kick', when, 90);
    jam.drum('kit-studio', 'crash', when, 60);
    if (this.drumsOnly) return;
    jam.play(this.tune.bass.sound, this.fit(this.tune.bass.sound, 33), when, 2.4, 92);
    jam.chord(this.tune.chord.sound, [45, 52, 57, 60, 64], when, 2.4, 78);
    const { sound, shift } = this.tune.melody;
    [69, 72, 76, 81].forEach((m, i) => jam.play(sound, this.fit(sound, m + shift), when + i * 0.09, 1.6, 74));
  }

  private click(accent: boolean, when: number): void {
    synth.click(accent, when);
    CLICK_NOTES.forEach((m) => markAppSounding(m, when - synth.now() + 0.1));
  }

  // ------------------------------------------------------------ the engine

  private noiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.noise;
  }

  /** A burst of air or fire: noise through a filter that slides from one pitch to another. */
  private air(o: { at?: number; gain: number; from: number; to: number; dur: number; attack?: number; q?: number }) {
    const graph = synth.graph();
    if (!graph) return;
    const { ctx, master } = graph;
    const t = o.at ?? ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = o.q ?? 0.7;
    bp.frequency.setValueAtTime(o.from, t);
    bp.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.gain, t + (o.attack ?? 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(bp).connect(g).connect(master);
    src.start(t, Math.random() * 1.2);
    src.stop(t + o.dur + 0.02);
    src.onended = () => g.disconnect();
  }

  /** A low note that falls: the punch under a shot, a blast or a drop. */
  private boom(from: number, to: number, dur: number, gain: number, when?: number): void {
    const graph = synth.graph();
    if (!graph) return;
    const { ctx, master } = graph;
    const t = when ?? ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.7);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
    o.onended = () => g.disconnect();
  }

  /** The chimney fires with each press: a jet of flame on the beat, a cough off it. */
  shot(rating: Rating | 'extra'): void {
    if (rating === 'perfect' || rating === 'good') {
      const best = rating === 'perfect';
      this.air({ gain: best ? 0.36 : 0.3, from: 2400, to: 240, dur: 0.3 });
      this.air({ gain: 0.1, from: 5200, to: 2600, dur: 0.09 });
      this.boom(118, 42, 0.2, 0.28);
    } else {
      this.air({ gain: 0.15, from: 900, to: 420, dur: 0.13, q: 2.5 });
      this.air({ gain: 0.09, from: 3400, to: 2900, dur: 0.07, q: 6 });
    }
  }

  /** A ring lights up. */
  ping(midi: number, loud: boolean): void {
    if (this.drumsOnly) return;
    synth.tone(PING, midi, synth.now(), 0.25, loud ? 100 : 66);
    markAppSounding(midi, 0.7);
  }

  /** The speakers fire: a wobbling wall of bass. */
  blast(): void {
    this.boom(150, 34, 0.55, 0.42);
    this.air({ gain: 0.3, from: 1500, to: 120, dur: 0.5 });
    const graph = synth.graph();
    if (!graph || this.drumsOnly) return;
    const { ctx, master } = graph;
    const t = ctx.currentTime;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 7;
    // The "wub": the filter opens and shuts three times.
    for (let i = 0; i < 3; i++) {
      lp.frequency.setValueAtTime(1500 - i * 350, t + i * 0.15);
      lp.frequency.exponentialRampToValueAtTime(130, t + i * 0.15 + 0.14);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.15, t);
    g.gain.setValueAtTime(0.15, t + 0.36);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    lp.connect(g).connect(master);
    const oscs = [55, 55.6, 110.3].map((f) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(lp);
      o.start(t);
      o.stop(t + 0.52);
      return o;
    });
    [33, 45].forEach((m) => markAppSounding(m, 0.7));
    oscs[0]!.onended = () => g.disconnect();
  }

  /** The band comes crashing back in after a tunnel. */
  private drop(when: number): void {
    this.jam?.drum('kit-studio', 'crash', when, 84);
    this.jam?.drum('kit-studio', 'kick', when, 100);
    this.boom(110, 27, 1.3, 0.42, when);
    this.air({ at: when, gain: 0.16, from: 5200, to: 300, dur: 0.9 });
  }

  /** The monster has something to say. Not more than every few seconds, unless it matters. */
  roar(loud = 1, always = true): void {
    const graph = synth.graph();
    if (!graph) return;
    const { ctx, master } = graph;
    const t = ctx.currentTime;
    if (!always && t - this.roaredAt < 4) return;
    this.roaredAt = t;
    const v = VOICE[this.level.monster];
    const { dur } = v;
    const top = t + dur * 0.3;
    this.air({ gain: v.breath * loud, from: v.mouth[1] * 1.6, to: v.mouth[0], dur, attack: 0.08 });
    if (this.drumsOnly) return;
    const mouth = ctx.createBiquadFilter();
    mouth.type = 'lowpass';
    mouth.Q.value = 4;
    mouth.frequency.setValueAtTime(v.mouth[0], t);
    mouth.frequency.exponentialRampToValueAtTime(v.mouth[1], top);
    mouth.frequency.exponentialRampToValueAtTime(v.mouth[0] * 0.7, t + dur);
    const shaken = ctx.createGain();
    shaken.gain.value = 1 - v.growl[1] / 2;
    const growl = ctx.createOscillator();
    growl.type = 'triangle';
    growl.frequency.value = v.growl[0];
    const deep = ctx.createGain();
    deep.gain.value = v.growl[1] / 2;
    growl.connect(deep).connect(shaken.gain);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(v.gain * loud, t + 0.07);
    out.gain.setValueAtTime(v.gain * loud, t + dur * 0.55);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    mouth.connect(shaken).connect(out).connect(master);
    for (const tune of [1, 1.013, 0.5]) {
      const o = ctx.createOscillator();
      o.type = v.wave;
      o.frequency.setValueAtTime(v.pitch[0] * tune, t);
      o.frequency.exponentialRampToValueAtTime(v.pitch[1] * tune, top);
      o.frequency.exponentialRampToValueAtTime(v.pitch[2] * tune, t + dur);
      o.connect(mouth);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
    growl.start(t);
    growl.stop(t + dur + 0.02);
    growl.onended = () => out.disconnect();
  }

  /** The train's horn: four flat pipes at once. */
  horn(seconds: number, when?: number, loud = 1): void {
    const graph = synth.graph();
    if (!graph || this.drumsOnly) return;
    const { ctx, master } = graph;
    const t = when ?? ctx.currentTime + 0.01;
    const out = ctx.createGain();
    const level = 0.06 * loud;
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(level, t + 0.03);
    out.gain.setValueAtTime(level, t + Math.max(0.04, seconds - 0.04));
    out.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.14);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1900;
    lp.connect(out).connect(master);
    const oscs: OscillatorNode[] = [];
    for (const midi of HORN) {
      for (const cents of [-9, 8]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        const f = 440 * 2 ** ((midi - 69) / 12);
        o.frequency.setValueAtTime(f * 0.94, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
        // It sags as the air is shut off.
        o.frequency.setValueAtTime(f, t + seconds);
        o.frequency.exponentialRampToValueAtTime(f * 0.9, t + seconds + 0.13);
        o.detune.value = cents;
        o.connect(lp);
        o.start(t);
        o.stop(t + seconds + 0.16);
        oscs.push(o);
      }
      markAppSounding(midi, t - ctx.currentTime + seconds + 0.3);
    }
    oscs[0]!.onended = () => out.disconnect();
  }

  /** Setting off: a roar from behind, and the horn answers. */
  depart(): void {
    if (!this.drumsOnly) micGate.until = performance.now() + 900;
    this.roar(0.8);
    const graph = synth.graph();
    if (graph) this.horn(0.36, graph.ctx.currentTime + 0.42);
  }

  /** Made it: one last blast, brakes, and the horn. */
  arrive(): void {
    this.blast();
    const graph = synth.graph();
    if (!graph) return;
    const t = graph.ctx.currentTime;
    const stop = this.spb * 4;
    this.air({ at: t + stop * 0.35, gain: 0.03, from: 3100, to: 2500, dur: stop * 0.6, attack: 0.3, q: 9 });
    this.air({ at: t + stop * 0.95, gain: 0.2, from: 5200, to: 900, dur: 1.2, attack: 0.05 });
    this.horn(0.12, t + stop * 0.55, 0.9);
    this.horn(0.5, t + stop * 0.55 + 0.24, 0.9);
  }

  /** Caught: the band stops dead, a roar, and the jaws shut. */
  caught(): void {
    this.hush();
    this.roar(1.5);
    const graph = synth.graph();
    if (!graph) return;
    const t = graph.ctx.currentTime + 0.8;
    this.boom(90, 26, 0.7, 0.5, t);
    this.air({ at: t, gain: 0.4, from: 1200, to: 160, dur: 0.35 });
    // Crunch.
    for (const at of [0.05, 0.12, 0.17, 0.27])
      this.air({ at: t + at, gain: 0.2, from: 2600, to: 1100, dur: 0.05, q: 3 });
  }

  /** The rumble of the wheels, 0–1. */
  setSpeed(speed: number): void {
    const graph = synth.graph();
    if (!graph) return;
    const { ctx, master } = graph;
    if (!this.rumble) {
      if (speed === 0) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer(ctx);
      src.loop = true;
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(tone).connect(gain).connect(master);
      src.start();
      this.rumble = { src, tone, gain };
    }
    const level = speed * (this.tunnel ? 0.11 : 0.075);
    this.rumble.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.25);
    this.rumble.tone.frequency.setTargetAtTime(90 + speed * (this.tunnel ? 170 : 110), ctx.currentTime, 0.25);
  }

  /** In a tunnel everything echoes, and water drips now and then (never on the beat on purpose). */
  setTunnel(on: boolean): void {
    if (on === this.tunnel) return;
    this.tunnel = on;
    synth.setRoom(on ? TUNNEL_ROOM : null);
    window.clearTimeout(this.dripTimer);
    if (!on) return this.setSpeed(this.rumble ? 1 : 0);
    this.setSpeed(1);
    const drip = () => {
      if (!this.drumsOnly) this.drip();
      this.dripTimer = window.setTimeout(drip, 1700 + Math.random() * 2600);
    };
    this.dripTimer = window.setTimeout(drip, 900 + Math.random() * 1200);
  }

  private drip(): void {
    const graph = synth.graph();
    if (!graph) return;
    const { ctx, master } = graph;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = 1300 + Math.random() * 700;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.05);
    g.gain.setValueAtTime(0.018, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.1);
    o.onended = () => g.disconnect();
  }
}
