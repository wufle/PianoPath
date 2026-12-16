/**
 * A band that follows the player, for trying out the band's ears (step 2 of
 * the jam rebuild). A scheduler looks a moment ahead and books every band
 * note on the audio clock, one 16th-note step at a time; at the start of each
 * half bar it asks the harmonizer for a chord, and on every other step whether
 * the chord should change. The plain arrangement comes from music/band/sketch.ts.
 */
import { markAppSounding } from '../../input/bus';
import { chordName, keyName, type Chord } from '../../music/band/chords';
import { Harmonizer, SLOT_BEATS, type Decision, type Mode } from '../../music/band/harmonizer';
import { HARMONY_STYLES, type StyleId } from '../../music/band/harmonyStyles';
import { SketchArranger, type SketchPart } from '../../music/band/sketch';
import { synth } from '../synth';
import { BAND_LEVEL, JamSound, type Stop } from './sound';

export interface FollowSettings {
  tempo: number;
  style: StyleId;
  mode: Mode;
  parts: Record<SketchPart, boolean>;
  /** Instrument ids from instruments.ts. */
  drums: string;
  bass: string;
  keys: string;
}

export const DEFAULT_FOLLOW: FollowSettings = {
  tempo: 96,
  style: 'pop',
  mode: 'follow',
  parts: { drums: true, bass: true, keys: true },
  drums: 'kit-studio',
  bass: 'bass-growly',
  keys: 'rhodes',
};

export interface FollowSnapshot {
  playing: boolean;
  bar: number;
  beat: number;
  key: string;
  chord: string;
  reason: Decision['reason'] | null;
  tentative: boolean;
  /** The last few chords, oldest first. */
  history: string[];
}

const IDLE: FollowSnapshot = {
  playing: false,
  bar: 0,
  beat: 0,
  key: '',
  chord: '',
  reason: null,
  tentative: false,
  history: [],
};

const LOOKAHEAD = 0.12;
const TICK_MS = 25;

export class FollowBand {
  readonly harmonizer: Harmonizer;
  private settings: FollowSettings;
  private sound: JamSound | null = null;
  private arranger = new SketchArranger();
  private timer: ReturnType<typeof setInterval> | undefined;
  private playing = false;
  /** Next step to book, in 16ths from the band's first beat. */
  private step = 0;
  private gridTime = 0;
  private started = 0;
  private held = new Map<number, number>();
  private voices = new Map<SketchPart, Stop[]>();
  private timeline: (FollowSnapshot & { time: number })[] = [];
  private history: string[] = [];

  constructor(settings: FollowSettings) {
    this.settings = settings;
    this.harmonizer = new Harmonizer(HARMONY_STYLES[settings.style], settings.mode, undefined, () =>
      this.beatSeconds(),
    );
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  configure(settings: FollowSettings): void {
    this.settings = settings;
    this.harmonizer.setStyle(HARMONY_STYLES[settings.style]);
    this.harmonizer.setMode(settings.mode);
    if (this.sound) void this.sound.prepare([settings.drums, settings.bass, settings.keys]);
  }

  /** Load the instruments (once the browser allows sound). */
  prepare(): void {
    this.ensureSound();
  }

  private ensureSound(): JamSound | null {
    const g = synth.graph();
    if (!g) return null;
    if (!this.sound || this.sound.ctx !== g.ctx) {
      this.sound = new JamSound(g.ctx, g.master);
      void this.sound.prepare([this.settings.drums, this.settings.bass, this.settings.keys]);
    }
    return this.sound;
  }

  private beatSeconds(): number {
    return 60 / this.settings.tempo;
  }

  /** Where the player is now, in beats from the band's first beat (what they hear leaves the speakers a little late). */
  private beatNow(): number {
    if (!this.sound || !this.playing) return 0;
    const ctx = this.sound.ctx;
    const latency = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    const stepLen = this.beatSeconds() / 4;
    return Math.max(0, (this.step + (ctx.currentTime - latency - this.gridTime) / stepLen) / 4);
  }

  private seconds(): number {
    return performance.now() / 1000;
  }

  start(): boolean {
    const sound = this.ensureSound();
    if (!sound) return false;
    clearInterval(this.timer);
    const now = sound.ctx.currentTime;
    sound.out.gain.cancelScheduledValues(now);
    sound.out.gain.setValueAtTime(BAND_LEVEL, now);
    this.playing = true;
    this.step = 0;
    this.gridTime = now + 0.03;
    this.started = this.gridTime;
    this.timeline = [];
    this.history = [];
    this.arranger.reset();
    this.harmonizer.reset();
    // Keys already down (the note that started the band) count from the first beat.
    for (const [midi, velocity] of this.held) this.harmonizer.noteOn(midi, velocity, 0, this.seconds());
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
    return true;
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    if (!this.playing) return;
    this.playing = false;
    const s = this.sound;
    if (s) {
      const now = s.ctx.currentTime;
      for (const list of this.voices.values()) for (const v of list) v(now);
      s.out.gain.cancelScheduledValues(now);
      s.out.gain.setTargetAtTime(0, now, 0.05);
    }
    this.voices.clear();
    this.timeline = [];
  }

  noteOn(midi: number, velocity: number): void {
    this.held.set(midi, velocity);
    if (this.playing) this.harmonizer.noteOn(midi, velocity, this.beatNow(), this.seconds());
  }

  noteOff(midi: number): void {
    this.held.delete(midi);
    if (this.playing) this.harmonizer.noteOff(midi, this.beatNow(), this.seconds());
  }

  snapshot(): FollowSnapshot {
    if (!this.playing || !this.sound) return IDLE;
    const now = this.sound.ctx.currentTime;
    let current: FollowSnapshot | null = null;
    let drop = 0;
    for (let i = 0; i < this.timeline.length; i++) {
      if (this.timeline[i]!.time > now) break;
      current = this.timeline[i]!;
      drop = i;
    }
    if (drop > 0) this.timeline.splice(0, drop);
    return current ?? { ...IDLE, playing: true };
  }

  private tick(): void {
    const s = this.sound;
    if (!s || !this.playing) return;
    const now = s.ctx.currentTime;
    if (this.gridTime < now - 0.25) this.gridTime = now + 0.05;
    while (this.gridTime < now + LOOKAHEAD) {
      this.bookStep(this.step, this.gridTime);
      this.gridTime += this.beatSeconds() / 4;
      this.step++;
    }
  }

  private bookStep(step: number, time: number): void {
    const pos = step % 16;
    const h = this.harmonizer;
    const heard = this.beatNow();
    const d =
      step % (SLOT_BEATS * 4) === 0 ? h.decide(step / (SLOT_BEATS * 4), heard, this.seconds()) : h.revise(heard);
    const cur = h.current;
    if (d && cur.chord) {
      const name = chordName(cur.chord, h.key);
      if (this.history[this.history.length - 1] !== name) this.history = [...this.history.slice(-7), name];
    }
    const parts = new Set((Object.keys(this.settings.parts) as SketchPart[]).filter((p) => this.settings.parts[p]));
    const stepLen = this.beatSeconds() / 4;
    for (const n of this.arranger.step(pos, cur.chord, cur.tentative, parts)) this.play(n.part, n, time, stepLen);
    if (this.timeline.length > 64) this.timeline.splice(0, 32);
    this.timeline.push({
      playing: true,
      bar: Math.floor(step / 16) + 1,
      beat: Math.floor(pos / 4),
      key: h.key ? keyName(h.key) : '',
      chord: cur.chord ? chordName(cur.chord as Chord, h.key) : '',
      reason: cur.reason,
      tentative: cur.tentative,
      history: this.history,
      time,
    });
  }

  private play(
    part: SketchPart,
    n: { kind?: string; midis: number[]; steps: number; velocity: number },
    t: number,
    stepLen: number,
  ): void {
    const s = this.sound!;
    const st = this.settings;
    if (part === 'drums') {
      s.drum(st.drums, n.kind!, t, n.velocity);
      return;
    }
    const id = part === 'bass' ? st.bass : st.keys;
    // A new note cuts the part's last one, like a player moving on.
    for (const v of this.voices.get(part) ?? []) v(t);
    const dur = n.steps * stepLen * 0.95;
    const stop = s.chord(id, n.midis, t, dur, n.velocity);
    this.voices.set(part, [stop]);
    // So the microphone doesn't mistake the band for the player.
    for (const m of n.midis) markAppSounding(m, t - s.ctx.currentTime + dur);
  }

  /** Seconds since the band started (for the screen). */
  get elapsed(): number {
    return this.sound && this.playing ? this.sound.ctx.currentTime - this.started : 0;
  }
}
