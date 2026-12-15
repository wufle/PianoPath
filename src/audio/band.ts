/**
 * The jam band's timing. A scheduler looks a moment ahead and books every band
 * note on the audio clock, one 16th-note step at a time. The arranger
 * (src/music/arranger.ts) decides what each step holds; bandSounds.ts plays it.
 *
 * Each bar the band checks the key, how much the player is playing (to play
 * gentler or bigger), and where it is in the song (verse, chorus, fill).
 * The drums play from the start; the bass comes in once the band knows the
 * chords, and everyone else a couple of bars later.
 *
 * In "copy my chords" mode a ChordLearner listens to the player's chords and
 * the band plays the pattern back once it has heard it twice.
 */
import { markAppSounding } from '../input/bus';
import { Arranger, EnergyMeter, type BandNote, type BarPlan, type Energy } from '../music/arranger';
import { ChordLearner, heardBars, loopBars, sameHarmony } from '../music/chordLearner';
import type { Key } from '../music/harmony';
import {
  INSTRUMENTS,
  KeyFollower,
  KeyTracker,
  LEFT_HAND_BELOW,
  chartPosition,
  chordName,
  diatonicChord,
  parseRoman,
  flairOf,
  getGenre,
  playingParts,
  progressionFor,
  progressionChord,
  recognizeChord,
  sameChord,
  sectionLength,
  DEFAULT_ME,
  swungOffset,
  tempoFor,
  type Genre,
  type ChartPosition,
  type Instrument,
  type JamChord,
  type JamSettings,
} from '../music/jam';
import { isBlack } from '../music/notes';
import { BAND_LEVEL, BandSounds, type Stop } from './bandSounds';
import { synth } from './synth';

/** What the band has heard in "copy my chords" mode, for the screen. */
export interface LearnView {
  /** The last few bars the player played, one or two chords each. */
  heard: JamChord[][];
  /** The pattern, once learned, as bars. */
  loop: JamChord[][] | null;
  /** Bar of the pattern being played now. */
  loopBar: number;
  /** Changes whenever anything above does. */
  sig: string;
}

/** The chords the band is playing, shown as a chart. */
export interface ChartView {
  /** Bars, with one or two chords each. */
  bars: JamChord[][];
  /** Changes whenever the chords do. */
  sig: string;
}

/** Where the bouncing ball is right now, for drawing it smoothly. */
export interface BallNow {
  cell: number;
  /** -1: a new pattern comes next. */
  next: number;
  /** How far through the current chord (0–1). */
  frac: number;
  /** How many beats the current chord lasts. */
  beats: number;
}

export interface JamSnapshot {
  playing: boolean;
  /** Count-in beats still to go (4, 3, 2, 1), or 0. */
  countIn: number;
  /** Bar number from 1, and beat in the bar from 0. */
  bar: number;
  beat: number;
  key: Key | null;
  chord: JamChord | null;
  next: JamChord | null;
  /** The band is still listening for the key (only the drums play). */
  listening: boolean;
  /** Band members who play on this step. */
  hits: Instrument[];
  /** Band members who have joined in so far. */
  parts: Instrument[];
  learn: LearnView | null;
  chart: ChartView | null;
  ball: ChartPosition | null;
  /** How big the band is playing: 0 gentle, 1 normal, 2 big. */
  energy: Energy;
  /** Playing the last chord. */
  ending: boolean;
}

const IDLE: JamSnapshot = {
  playing: false,
  countIn: 0,
  bar: 0,
  beat: 0,
  key: null,
  chord: null,
  next: null,
  listening: true,
  hits: [],
  parts: [],
  learn: null,
  chart: null,
  ball: null,
  energy: 1,
  ending: false,
};

/** Loudness of the player's piano in the jam, from their "You" slider (0-1). */
export function liveGainFor(me: number = DEFAULT_ME): number {
  return 2.5 * me * me;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

const LOOKAHEAD = 0.12;
const TICK_MS = 25;
/** Seconds the last chord rings before the band stops. */
const ENDING_SECONDS = 3.2;

/**
 * Before the band knows the key: white keys alone are most likely C major
 * (so a lone A means A minor, like in the songs children learn first).
 */
function fallbackKey(notes: Iterable<number>): Key | null {
  return [...notes].every((m) => !isBlack(m)) ? { tonic: 0, minor: false } : null;
}

export class Band {
  private settings: JamSettings;
  private sounds: BandSounds | null = null;
  private arranger: Arranger;
  private timer: ReturnType<typeof setInterval> | undefined;
  private playing = false;
  /** Next step to book, counted in 16ths from bar 1 (negative during the count-in). */
  private step = 0;
  /** Audio time of that step on the straight (unswung) grid. */
  private gridTime = 0;
  private tracker = new KeyTracker();
  private follower = new KeyFollower();
  private meter = new EnergyMeter();
  private key: Key | null = null;
  private leftHeld = new Set<number>();
  /** Every key the player is holding. */
  private held = new Set<number>();
  private learner = new ChordLearner();
  private learnView: LearnView | null = null;
  /** Bar being booked. */
  private bar = 0;
  private leaderChord: JamChord | null = null;
  private lastChord: JamChord | null = null;
  /** Bar the chord instruments came in, or null while the band is listening. */
  private joined: number | null = null;
  private section = 0;
  private sectionBar = 0;
  private sectionLen = 8;
  private restartForm = false;
  private energy: Energy = 1;
  private plan: BarPlan = { energy: 1, chorus: false, fill: false, miniFill: false, crash: false };
  /** 'asked': end at the next bar; a number: the audio time the last chord stops ringing. */
  private ending: 'asked' | number | null = null;
  private voices = new Map<Instrument, { stop: Stop; end: number }[]>();
  private timeline: (JamSnapshot & { time: number; grid?: number; pos?: number })[] = [];
  private chart: ChartView | null = null;

  constructor(settings: JamSettings) {
    this.settings = settings;
    this.arranger = new Arranger(getGenre(settings.genre), Date.now() & 0xffff);
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get isEnding(): boolean {
    return this.ending !== null;
  }

  configure(settings: JamSettings): void {
    const genreChanged = settings.genre !== this.settings.genre;
    const tempoChanged = tempoFor(settings) !== tempoFor(this.settings);
    const leaderChanged = settings.leader !== this.settings.leader;
    this.settings = settings;
    if (settings.duck === false) this.sounds?.duck(false);
    if (leaderChanged && this.playing) {
      // A different way of picking chords: the band listens again from here.
      this.joined = null;
      this.learnView = null;
      this.learner.reset();
      this.startLearning();
    }
    if (this.sounds) {
      for (const i of INSTRUMENTS) this.sounds.setPart(i, settings.parts[i].on, settings.parts[i].volume);
      if (genreChanged) void this.sounds.prepare(this.genre, tempoFor(settings));
      else if (tempoChanged) this.sounds.setTempo(tempoFor(settings));
    }
    if (genreChanged) {
      this.arranger.setGenre(this.genre);
      // New style: start its song form from the top at the next bar.
      if (this.playing) this.restartForm = true;
    }
  }

  /** Load the current style's recordings ahead of time (once audio is allowed). */
  prepare(): void {
    this.ensureSounds();
  }

  private ensureSounds(): BandSounds | null {
    const g = synth.graph();
    if (!g) return null;
    if (!this.sounds || this.sounds.ctx !== g.ctx) {
      this.sounds = new BandSounds(g.ctx, g.master);
      for (const i of INSTRUMENTS) this.sounds.setPart(i, this.settings.parts[i].on, this.settings.parts[i].volume);
      void this.sounds.prepare(this.genre, tempoFor(this.settings));
    }
    return this.sounds;
  }

  private get genre(): Genre {
    return getGenre(this.settings.genre);
  }

  private beatSeconds(): number {
    return 60 / tempoFor(this.settings);
  }

  /** Start the band. With a count-in the drummer clicks four beats first. */
  start(countIn: boolean): boolean {
    const sounds = this.ensureSounds();
    if (!sounds) return false;
    if (sounds.current?.id !== this.genre.id) void sounds.prepare(this.genre, tempoFor(this.settings));
    const now = sounds.ctx.currentTime;
    sounds.out.gain.cancelScheduledValues(now);
    sounds.out.gain.setValueAtTime(BAND_LEVEL, now);
    clearInterval(this.timer);
    this.playing = true;
    this.ending = null;
    this.step = countIn ? -16 : 0;
    this.gridTime = now + (countIn ? 0.1 : 0.03);
    this.joined = null;
    this.section = 0;
    this.sectionBar = 0;
    this.restartForm = false;
    this.lastChord = null;
    this.timeline = [];
    this.arranger.reset();
    this.follower.reset();
    this.learner.reset();
    this.learnView = null;
    this.chart = null;
    this.bar = 0;
    this.startLearning();
    const t = performance.now() / 1000;
    this.energy = this.settings.follow === false ? 1 : this.meter.level(t, 1);
    // Keep what was already heard (the notes that started the band count).
    this.key = this.follower.update(this.tracker.guess(t, this.prefersMinor()));
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
    return true;
  }

  /** Finish nicely: the band plays a last chord on the next downbeat. */
  end(): void {
    if (!this.playing || this.ending !== null) return;
    if (this.step < 0) this.stop();
    else this.ending = 'asked';
  }

  /** Stop at once. */
  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    if (!this.playing) return;
    this.playing = false;
    this.ending = null;
    const ctx = this.sounds?.ctx;
    if (ctx && this.sounds) {
      const now = ctx.currentTime;
      for (const list of this.voices.values()) for (const v of list) v.stop(now);
      // Fade out anything already booked (a drum hit a moment ahead).
      this.sounds.out.gain.cancelScheduledValues(now);
      this.sounds.out.gain.setTargetAtTime(0, now, 0.04);
    }
    this.voices.clear();
    this.timeline = [];
    this.leftHeld.clear();
    this.leaderChord = null;
    this.learner.reset();
    this.learnView = null;
    this.chart = null;
    this.sounds?.duck(false);
    this.tracker.reset();
    this.meter.reset();
    this.key = null;
  }

  /** Keys already down when the band starts (or starts learning) count from now. */
  private startLearning(): void {
    if (this.settings.leader !== 'learn' || !this.sounds) return;
    const at = Math.max(0, this.beatNow());
    for (const m of this.held) this.learner.noteOn(m, at);
  }

  /**
   * Where the player is, in beats from the band's first bar. The player plays
   * along with what they hear, which leaves the speakers a little after it's
   * booked, so that delay is taken off.
   */
  private beatNow(): number {
    const ctx = this.sounds!.ctx;
    const latency = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    const stepLen = this.beatSeconds() / 4;
    return (this.step + (ctx.currentTime - latency - this.gridTime) / stepLen) / 4;
  }

  /** A note from the player (any input). */
  noteOn(midi: number, velocity: number): void {
    const t = performance.now() / 1000;
    this.held.add(midi);
    this.tracker.noteOn(midi, t);
    this.meter.noteOn(velocity, t);
    if (this.playing && this.sounds) {
      if (this.settings.leader === 'learn') this.learner.noteOn(midi, this.beatNow());
      if (this.settings.duck !== false && this.ending === null) this.sounds.duck(true);
    }
    if (this.settings.leader === 'left' && midi < LEFT_HAND_BELOW) {
      this.leftHeld.add(midi);
      this.leaderChord = recognizeChord(
        [...this.leftHeld],
        this.key ?? this.tracker.guess(t, this.prefersMinor())?.key ?? fallbackKey(this.leftHeld),
      );
    }
  }

  noteOff(midi: number): void {
    this.held.delete(midi);
    this.tracker.noteOff(midi, performance.now() / 1000);
    if (this.playing && this.sounds) {
      if (this.settings.leader === 'learn') this.learner.noteOff(midi, this.beatNow());
      if (this.held.size === 0) this.sounds.duck(false);
    }
    // The chord stays after the left hand lets go, until a new one is played.
    this.leftHeld.delete(midi);
  }

  private prefersMinor(): boolean {
    return ['hiphop', 'funk'].includes(this.settings.genre);
  }

  /** What the band is doing right now, for the screen. */
  snapshot(): JamSnapshot {
    if (!this.playing || !this.sounds) return IDLE;
    const now = this.sounds.ctx.currentTime;
    if (typeof this.ending === 'number' && now >= this.ending) {
      this.stop();
      return IDLE;
    }
    let current: JamSnapshot | null = null;
    let drop = 0;
    for (let i = 0; i < this.timeline.length; i++) {
      if (this.timeline[i]!.time > now) break;
      current = this.timeline[i]!;
      drop = i;
    }
    if (drop > 0) this.timeline.splice(0, drop);
    const base = current ?? { ...IDLE, playing: true, countIn: this.step < 0 ? 4 : 0 };
    return this.ending === null ? base : { ...base, ending: true };
  }

  private tick(): void {
    const ctx = this.sounds?.ctx;
    if (!ctx || !this.playing) return;
    const now = ctx.currentTime;
    if (typeof this.ending === 'number') {
      if (now >= this.ending) this.stop();
      return;
    }
    // Fell far behind (the tab was hidden): skip ahead instead of playing a pile of notes at once.
    if (this.gridTime < now - 0.25) this.gridTime = now + 0.05;
    while (this.gridTime < now + LOOKAHEAD && typeof this.ending !== 'number') {
      this.bookStep(this.step, this.gridTime);
      this.gridTime += this.beatSeconds() / 4;
      this.step++;
    }
  }

  /** The chord at a step of the current bar (or a later bar), given the band's state. */
  private chordAt(pos: number, barOffset = 0): JamChord | null {
    if (this.settings.leader === 'learn') {
      if (this.joined === null) return null;
      return this.learner.chordAt((this.bar + barOffset) * 2 + (pos >= 8 ? 1 : 0));
    }
    if (this.settings.leader === 'left') {
      return this.leaderChord ?? (this.key ? diatonicChord(this.key.tonic, this.key) : null);
    }
    if (this.joined === null || !this.key) return null;
    let bar = this.sectionBar + barOffset;
    let section = this.section;
    if (bar >= this.sectionLen) {
      bar -= this.sectionLen;
      section++;
    }
    return progressionChord(this.genre, this.key, section, bar, pos);
  }

  /** At the top of each bar: check the key and the player's energy, and move through the song form. */
  private startBar(bar: number): void {
    const t = performance.now() / 1000;
    const changed = this.follower.update(this.tracker.guess(t, this.prefersMinor()));
    if (changed) this.key = changed;
    const learning = this.settings.leader === 'learn';
    if (learning) this.learner.advance(bar * 4, this.key);

    if (this.settings.follow !== false) {
      const target = this.meter.level(t, this.energy);
      // One step at a time, so the band grows and settles like people would.
      if (target > this.energy) this.energy = (this.energy + 1) as Energy;
      else if (target < this.energy) this.energy = (this.energy - 1) as Energy;
    } else this.energy = 1;

    let crash = false;
    const ready = learning
      ? !!this.learner.loop
      : this.settings.leader === 'left'
        ? !!(this.leaderChord || this.key)
        : !!this.key;
    // Lost the player's pattern: back to just the drums while the band listens again.
    if (this.joined !== null && !ready) this.joined = null;
    if (this.joined === null) {
      if (ready) {
        this.joined = bar;
        this.section = 0;
        // Line the song form up with the start of the player's pattern.
        this.sectionBar = learning ? mod(bar - Math.floor(this.learner.loop!.start / 2), 8) : 0;
        crash = true;
      }
    } else if (this.restartForm) {
      this.restartForm = false;
      this.section = 0;
      this.sectionBar = 0;
      crash = true;
    } else {
      this.sectionBar++;
      if (this.sectionBar >= this.sectionLen) {
        this.section++;
        this.sectionBar = 0;
        crash = this.energy > 0;
      }
    }
    this.sectionLen =
      this.settings.leader === 'band' && this.key ? sectionLength(this.genre, this.key, this.section) : 8;
    if (this.sectionBar >= this.sectionLen) this.sectionBar = 0;

    const inForm = this.joined !== null;
    const fill = inForm && this.sectionBar === this.sectionLen - 1;
    const miniFill = inForm && !fill && this.sectionBar % 4 === 3 && Math.random() < 0.45;
    const chorus = inForm && this.section % 2 === 1;
    this.plan = { energy: this.energy, chorus, fill, miniFill, crash };
    this.sounds?.setLeslie(this.energy === 2 || chorus);
    this.learnView = learning ? this.viewLearning(bar) : null;
    this.chart = this.viewChart();
  }

  /** The chords to show as a chart once the band knows them (not when the left hand leads: those can't be known ahead). */
  private viewChart(): ChartView | null {
    let bars: JamChord[][] | null = null;
    if (this.joined === null) bars = null;
    else if (this.settings.leader === 'learn') bars = this.learnView?.loop ?? null;
    else if (this.settings.leader === 'band' && this.key) bars = this.sectionChart(this.section);
    if (!bars) return null;
    const sig = bars.map((b) => b.map((c) => chordName(c)).join(' ')).join('|');
    return this.chart?.sig === sig ? this.chart : { bars, sig };
  }

  private sectionChart(section: number): JamChord[][] {
    return progressionFor(this.genre, this.key!, section).map((bar) => bar.map((t) => parseRoman(t, this.key!)));
  }

  /** Where the ball is on this step. */
  private ballAt(pos: number): ChartPosition | null {
    const chart = this.chart;
    if (!chart) return null;
    const cells = chart.bars.map((b) => b.length);
    if (this.settings.leader === 'learn') return chartPosition(cells, this.learnView?.loopBar ?? 0, pos);
    // The last bar before a section with different chords: the ball bounces off the end.
    const leaving =
      this.sectionBar === this.sectionLen - 1 &&
      this.sectionChart(this.section + 1)
        .map((b) => b.map((c) => chordName(c)).join(' '))
        .join('|') !== chart.sig;
    return chartPosition(cells, this.sectionBar, pos, leaving);
  }

  /** The ball between steps, from the audio clock, so it moves smoothly. */
  ballNow(): BallNow | null {
    if (!this.playing || !this.sounds || this.ending !== null) return null;
    const now = this.sounds.ctx.currentTime;
    let cur: (typeof this.timeline)[number] | null = null;
    for (const e of this.timeline) {
      if (e.time > now) break;
      cur = e;
    }
    if (!cur?.ball || cur.grid === undefined || cur.pos === undefined) return null;
    const stepLen = this.beatSeconds() / 4;
    const at = cur.pos + Math.min(0.999, Math.max(0, (now - cur.grid) / stepLen));
    const { cell, next, start, len } = cur.ball;
    return { cell, next, frac: Math.min(1, (at - start) / len), beats: len / 4 };
  }

  private viewLearning(bar: number): LearnView {
    const loop = this.learner.loop;
    const heard = heardBars(this.learner.slots, 4);
    const bars = loop ? loopBars(loop) : null;
    const loopBar = loop && bars ? mod(bar - Math.floor(loop.start / 2), bars.length) : 0;
    const sig = [heard, bars ?? []]
      .map((list) => list.map((b) => b.map((c) => chordName(c)).join(' ')).join('|'))
      .concat(String(loopBar))
      .join('/');
    return { heard, loop: bars, loopBar, sig };
  }

  private bookStep(step: number, grid: number): void {
    const sounds = this.sounds!;
    const genre = this.genre;
    const beat = this.beatSeconds();
    const stepLen = beat / 4;
    const pos = ((step % 16) + 16) % 16;

    if (step < 0) {
      // Count-in: four clicks on the sticks.
      if (pos % 4 === 0) sounds.drum('cross', grid, pos === 0 ? 120 : 96, 'acoustic');
      this.timeline.push({ ...IDLE, playing: true, countIn: 4 - Math.floor(pos / 4), time: grid });
      return;
    }

    const bar = Math.floor(step / 16);
    this.bar = bar;
    if (pos === 0) {
      this.startBar(bar);
      if (this.ending === 'asked') {
        this.bookEnding(grid);
        return;
      }
    }

    const chord = this.chordAt(pos);
    // The chord coming up: later in this bar if it has two, else the next bar's.
    const half = pos < 8 ? this.chordAt(8) : null;
    const nextBar = this.chordAt(0, 1);
    const next = half && !sameChord(half, chord) ? half : nextBar;
    const nextBeat = pos + 4 < 16 ? this.chordAt(pos + 4) : nextBar;
    const changed = !!chord && !!this.lastChord && !sameChord(chord, this.lastChord);
    this.lastChord = chord;

    const parts = this.playingParts(bar);
    const flair = Object.fromEntries(INSTRUMENTS.map((i) => [i, flairOf(this.settings.parts[i])]));
    const events = this.arranger.step({ step, chord, nextBeat, nextBar, changed, parts, plan: this.plan, flair });
    const at = grid + swungOffset(genre, step) * beat;
    for (const e of events) this.play(e, at, stepLen);

    // The screen trims this as it reads; keep it short even when the screen isn't drawing (hidden tab).
    if (this.timeline.length > 64) this.timeline.splice(0, this.timeline.length - 32);
    this.timeline.push({
      playing: true,
      countIn: 0,
      bar: bar + 1,
      beat: Math.floor(pos / 4),
      key: this.key,
      chord,
      next: sameChord(next, chord) ? null : next,
      listening: chord === null,
      hits: [...new Set(events.map((e) => e.inst))],
      parts: [...parts],
      learn: this.learnView,
      chart: this.chart,
      ball: this.ballAt(pos),
      energy: this.energy,
      ending: false,
      time: at,
      grid,
      pos,
    });
  }

  /** Band members switched on who have come in by this bar. */
  private playingParts(bar: number): Set<Instrument> {
    return playingParts(
      INSTRUMENTS.filter((i) => this.settings.parts[i].on),
      this.joined,
      bar,
    );
  }

  /** The last chord: home (the key's first chord), or the leader's chord. */
  private bookEnding(at: number): void {
    const chord =
      this.settings.leader === 'left'
        ? (this.leaderChord ?? (this.key ? diatonicChord(this.key.tonic, this.key) : null))
        : this.settings.leader === 'learn'
          ? this.learnedHome()
          : this.key && this.joined !== null
            ? diatonicChord(this.key.tonic, this.key)
            : null;
    const parts = this.playingParts(this.bar);
    this.sounds!.duck(false);
    const events = this.arranger.ending(chord, parts);
    for (const e of events) this.play(e, at, this.beatSeconds() / 4);
    this.ending = at + ENDING_SECONDS;
    this.timeline.push({
      ...IDLE,
      playing: true,
      key: this.key,
      chord,
      hits: [...new Set(events.map((e) => e.inst))],
      parts: [...parts],
      learn: this.learnView,
      energy: this.energy,
      ending: true,
      time: at,
    });
    // Let everything ring, then fade at the very end.
    this.sounds!.out.gain.setTargetAtTime(0, at + ENDING_SECONDS - 0.6, 0.25);
  }

  /** The player's home chord, to finish on: the key's chord if the pattern has it, else the pattern's first. */
  private learnedHome(): JamChord | null {
    const loop = this.learner.loop;
    if (!loop || this.joined === null) return null;
    const home = this.key ? diatonicChord(this.key.tonic, this.key) : null;
    return loop.chords.find((c) => sameHarmony(c, home)) ?? loop.chords[0]!;
  }

  private play(e: BandNote, at: number, stepLen: number): void {
    const sounds = this.sounds!;
    const genre = this.genre;
    const now = sounds.ctx.currentTime;
    const t = Math.max(now, at + e.delayMs / 1000);
    if (e.inst === 'drums') {
      sounds.drum(e.drum!, t, e.velocity, genre.kit);
      return;
    }
    if (e.cut) this.cut(e.inst, t);
    let dur = e.len * stepLen * 0.96;
    // Picked guitar notes ring on into each other.
    if (e.inst === 'guitar' && !e.cut) dur = Math.max(dur, stepLen * 6);
    const order = e.strum === 'up' ? [...e.midis].reverse() : e.midis;
    // Harder strums are faster; up-strums and chops are quick flicks.
    const gap = !e.strum ? 0 : e.short ? 0.005 : e.strum === 'up' ? 0.008 : 0.016 - (e.velocity / 127) * 0.007;
    const list = (this.voices.get(e.inst) ?? []).filter((v) => v.end > now);
    this.voices.set(e.inst, list);
    order.forEach((midi, i) => {
      const nt = t + (e.inst === 'guitar' ? i * gap : 0);
      const ndur = Math.max(0.05, dur - (nt - t));
      // On a down-stroke the low strings ring a little louder than the top ones.
      const v = e.strum === 'down' ? e.velocity * (1 - i * 0.025) : e.velocity;
      let stop: Stop;
      switch (e.inst) {
        case 'bass':
          stop = sounds.bass(genre.bass.sound, midi, nt, ndur, v);
          break;
        case 'guitar':
          stop = sounds.guitar(genre.guitar.sound, midi, nt, ndur, v, !!e.short);
          break;
        case 'keys':
          stop = sounds.keys(genre.keys.sound, midi, nt, e.short ? Math.min(ndur, 0.12) : ndur, v * 0.85);
          break;
        default:
          stop = sounds.strings(genre.strings.sound, midi, nt, ndur, v);
      }
      list.push({ stop, end: nt + ndur });
      // So the microphone doesn't mistake the band for the player.
      markAppSounding(midi, nt - now + ndur);
    });
  }

  private cut(inst: Instrument, at: number): void {
    for (const v of this.voices.get(inst) ?? []) v.stop(at);
    this.voices.set(inst, []);
  }
}
