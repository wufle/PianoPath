/**
 * Train Driver's sound: the band (jam instruments playing the tunes in
 * music/trainTunes.ts), the click, and a steam engine made from filtered noise
 * (puffs, rumble, whistle, brakes). Music is booked a moment ahead on the audio
 * clock, lined up with the moment it will be *heard*, so the bells on screen,
 * the click and the player's presses all share one clock.
 *
 * With a microphone listening, everything with a pitch is left out, so the app
 * can only hear the player's own piano.
 */
import { markAppSounding, micGate } from '../input/bus';
import { countIn, stretches, type Rating, type Stretch, type TrainLevel } from '../music/train';
import { TRAIN_TUNES, bandStep, soundsOf, type BandEvent, type TrainTune } from '../music/trainTunes';
import { JamSound } from './jam/sound';
import { getInstrument, type Part } from './jam/instruments';
import { synth, type RoomSound } from './synth';
import { VOICES, type VoiceDef } from './voices';

/** How far ahead notes are booked, in seconds. */
const LOOKAHEAD = 0.25;
/** The click's pitches (see synth.click), kept away from the microphone. */
const CLICK_NOTES = [88, 93];
/** The whistle's chord: G, C, E, a little sharp like a real one. */
const WHISTLE = [67, 72, 76];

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

/** The track-side bells: rounder than the app's plain bell voice. */
const BELL: VoiceDef = {
  ...VOICES.bells,
  partials: [
    { type: 'sine', mult: 1, gain: 1 },
    { type: 'sine', mult: 2, gain: 0.3 },
    { type: 'sine', mult: 3.01, gain: 0.16 },
    { type: 'sine', mult: 5.4, gain: 0.05 },
  ],
  level: 0.11,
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

  /** Hush the band at once (pause, or out of steam). */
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
    // Two toots before a tunnel, on the beat.
    if (whole && next?.kind === 'tunnel' && here.kind === 'open' && here.to - beat <= 2) this.whistle(0.2, when, 0.5);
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
    jam.play(this.tune.bass.sound, this.fit(this.tune.bass.sound, 36), when, 2.4, 92);
    jam.chord(this.tune.chord.sound, [48, 55, 60, 64, 67], when, 2.4, 78);
    const { sound, shift } = this.tune.melody;
    [72, 76, 79, 84].forEach((m, i) => jam.play(sound, this.fit(sound, m + shift), when + i * 0.09, 1.6, 74));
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

  /** A burst of steam: noise through a filter that slides from one pitch to another. */
  private steam(o: { at?: number; gain: number; from: number; to: number; dur: number; attack?: number; q?: number }) {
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

  /** The engine puffs with each press: a round "chuff" on the beat, a thin "pfft" off it. */
  puff(rating: Rating | 'extra'): void {
    if (rating === 'perfect' || rating === 'good') {
      this.steam({ gain: rating === 'perfect' ? 0.42 : 0.34, from: 1500, to: 380, dur: 0.2 });
      this.thump();
    } else this.steam({ gain: 0.16, from: 3800, to: 2200, dur: 0.12, q: 1.2 });
  }

  /** The piston's push under a good puff. */
  private thump(): void {
    const graph = synth.graph();
    if (!graph) return;
    const { ctx, master } = graph;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(92, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.18);
    o.onended = () => g.disconnect();
  }

  /** Ring a track-side bell. */
  bell(midi: number, loud: boolean): void {
    if (this.drumsOnly) return;
    synth.tone(BELL, midi, synth.now(), 0.5, loud ? 100 : 66);
    markAppSounding(midi, 1);
  }

  /** A steam whistle: three pipes that slide up into tune, with a breath of steam. */
  whistle(seconds: number, when?: number, loud = 1): void {
    const graph = synth.graph();
    if (!graph || this.drumsOnly) return;
    const { ctx, master } = graph;
    const t = when ?? ctx.currentTime + 0.01;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.075 * loud, t + 0.05);
    out.gain.setValueAtTime(0.075 * loud, t + Math.max(0.06, seconds - 0.05));
    out.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.18);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.connect(out).connect(master);
    const wobble = ctx.createOscillator();
    wobble.frequency.value = 5.5;
    const depth = ctx.createGain();
    depth.gain.value = 7;
    wobble.connect(depth);
    const oscs: AudioScheduledSourceNode[] = [wobble];
    for (const [i, midi] of WHISTLE.entries())
      for (const cents of [-6, 7]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        const f = 440 * 2 ** ((midi - 69) / 12);
        o.frequency.setValueAtTime(f * 0.9, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.07 + i * 0.015);
        // It sags as the steam is shut off.
        o.frequency.setValueAtTime(f, t + seconds);
        o.frequency.exponentialRampToValueAtTime(f * 0.93, t + seconds + 0.16);
        o.detune.value = cents;
        depth.connect(o.detune);
        o.connect(lp);
        oscs.push(o);
        markAppSounding(midi, t - ctx.currentTime + seconds + 0.3);
      }
    oscs.forEach((o) => {
      o.start(t);
      o.stop(t + seconds + 0.2);
    });
    wobble.onended = () => out.disconnect();
    this.steam({ at: t, gain: 0.05 * loud, from: 2400, to: 1800, dur: seconds + 0.15, attack: 0.04 });
  }

  /** All aboard: a long whistle as the train sets off. */
  depart(): void {
    if (!this.drumsOnly) micGate.until = performance.now() + 900;
    this.whistle(0.22);
    const graph = synth.graph();
    if (graph) this.whistle(0.42, graph.ctx.currentTime + 0.34);
    this.steam({ gain: 0.2, from: 5200, to: 2600, dur: 0.9, attack: 0.1 });
  }

  /** Pulling in: brakes, a sigh of steam and a happy whistle. */
  arrive(): void {
    const graph = synth.graph();
    if (!graph) return;
    const t = graph.ctx.currentTime;
    const stop = this.spb * 4;
    this.steam({ at: t + stop * 0.35, gain: 0.035, from: 3100, to: 2500, dur: stop * 0.6, attack: 0.3, q: 9 });
    this.steam({ at: t + stop * 0.95, gain: 0.24, from: 5200, to: 1500, dur: 1.4, attack: 0.05 });
    this.whistle(0.14, t + stop * 0.55, 0.8);
    this.whistle(0.14, t + stop * 0.55 + 0.24, 0.8);
    this.whistle(0.5, t + stop * 0.55 + 0.48, 0.8);
  }

  /** Out of steam: tired, slowing puffs and a long hiss. */
  stall(): void {
    this.hush();
    const graph = synth.graph();
    if (!graph) return;
    const t = graph.ctx.currentTime;
    [0.05, 0.45, 1.0, 1.75].forEach((at, i) =>
      this.steam({ at: t + at, gain: 0.26 - i * 0.05, from: 1100 - i * 180, to: 260, dur: 0.24 + i * 0.05 }),
    );
    this.steam({ at: t + 2.1, gain: 0.14, from: 4200, to: 1200, dur: 1.6, attack: 0.1 });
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
