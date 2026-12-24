/**
 * The jam band. A scheduler looks a moment ahead and books every band note on
 * the audio clock, one 16th-note step at a time. The harmonizer
 * (music/band/harmonizer.ts) decides the chord, the arranger
 * (music/band/arranger.ts) what each band member plays, and sound.ts plays it.
 *
 * Each bar the band checks how much the player is playing (to play gentler or
 * bigger) and where it is in the song (verse, chorus, fill). Pressing Stop
 * makes it finish on a last chord at the next bar.
 */
import { markAppSounding } from '../../input/bus';
import { Arranger, EnergyMeter, type BandNote, type BarPlan, type Energy } from '../../music/band/arranger';
import { chordName, chordPcs, keyName, parseRoman, type Chord, type Key } from '../../music/band/chords';
import { Harmonizer, SLOT_BEATS, type Decision, type Mode } from '../../music/band/harmonizer';
import { PARTS, getStyle, isPlayStyle, isStyle, type Part, type Style, type StyleId } from '../../music/band/styles';
import { MAX_TEMPO, MIN_TEMPO } from '../../music/band/tempo';
import { synth } from '../synth';
import { getInstrument, isInstrumentId } from './instruments';
import { BAND_LEVEL, JamSound, type Stop } from './sound';

export interface PartSetting {
  on: boolean;
  /** 0–1. */
  volume: number;
  /** Playing style (PLAY_STYLES); "band" is the style's own. */
  play: string;
  /** Instrument id, or "style" for the style's own choice. */
  sound: string;
}

export type CountIn = 'off' | 'sticks';

export interface BandSettings {
  style: StyleId;
  /** Speed the player picked for each style (missing = the style's own). */
  tempos: Partial<Record<StyleId, number>>;
  mode: Mode;
  countIn: CountIn;
  /** The band plays gentler or bigger with the player. */
  follow: boolean;
  /** The chord players dip a little while the player plays. */
  duck: boolean;
  parts: Record<Part, PartSetting>;
}

export { MAX_TEMPO, MIN_TEMPO };

const part = (on: boolean, volume = 0.8): PartSetting => ({ on, volume, play: 'band', sound: 'style' });

export const DEFAULT_BAND: BandSettings = {
  style: 'pop',
  tempos: {},
  mode: 'follow',
  countIn: 'off',
  follow: true,
  duck: true,
  parts: {
    drums: part(true),
    perc: part(true, 0.6),
    bass: part(true),
    guitar: part(true, 0.7),
    keys: part(true, 0.7),
    strings: part(true, 0.6),
    horns: part(false, 0.6),
    sparkle: part(false, 0.6),
    singers: part(false, 0.6),
  },
};

export function tempoOf(s: BandSettings): number {
  return s.tempos[s.style] ?? getStyle(s.style).tempo;
}

/** The instrument a part uses: the player's choice, or the style's. */
export function soundOf(s: BandSettings, p: Part): string {
  const chosen = s.parts[p].sound;
  return chosen !== 'style' && isInstrumentId(chosen) && getInstrument(chosen).part === p
    ? chosen
    : getStyle(s.style).sounds[p];
}

const isUnit = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1;

export function isBandSettings(v: unknown): v is BandSettings {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as BandSettings;
  return (
    isStyle(s.style) &&
    typeof s.tempos === 'object' &&
    s.tempos !== null &&
    Object.entries(s.tempos).every(
      ([k, t]) => isStyle(k) && typeof t === 'number' && t >= MIN_TEMPO && t <= MAX_TEMPO,
    ) &&
    (s.mode === 'follow' || s.mode === 'band') &&
    (s.countIn === 'off' || s.countIn === 'sticks') &&
    typeof s.follow === 'boolean' &&
    typeof s.duck === 'boolean' &&
    typeof s.parts === 'object' &&
    s.parts !== null &&
    PARTS.every((p) => {
      const x = s.parts[p];
      return (
        !!x && typeof x.on === 'boolean' && isUnit(x.volume) && isPlayStyle(p, x.play) && typeof x.sound === 'string'
      );
    })
  );
}

/**
 * How loud each part sits. With every instrument trimmed to the same loudness
 * (instruments.ts), these set the mix at the usual slider settings, against
 * the player's piano (at the usual "You" level): drums about 80% of it, bass
 * 60%, guitar and keys 40%, strings, horns, sparkle and singers 30%,
 * percussion 25%. Measured in the browser.
 */
const PART_LEVEL: Record<Part, number> = {
  drums: 0.81,
  perc: 0.45,
  bass: 0.61,
  guitar: 0.53,
  keys: 0.53,
  strings: 0.54,
  horns: 0.63,
  sparkle: 0.54,
  singers: 0.54,
};

export interface BandSnapshot {
  playing: boolean;
  /** Count-in beats still to go (4, 3, 2, 1), or 0. */
  countIn: number;
  /** Bar from 1, beat in the bar from 0. */
  bar: number;
  beat: number;
  key: string;
  chord: string;
  reason: Decision['reason'] | null;
  tentative: boolean;
  energy: Energy;
  chorus: boolean;
  /** Parts that play on this step. */
  hits: Part[];
  /** Playing the last chord. */
  ending: boolean;
  /** The last few chords, oldest first. */
  history: string[];
  /** The next few chords, when the band picks them. */
  upcoming: string[];
  keyInfo: Key | null;
  /** Pitch classes of the chord now (for lighting up keys). */
  tones: number[];
}

/** Loudness of the player's piano in the jam, from their "You" slider (0–1): turned up to sit on top of the band. */
export function liveGainFor(me = 0.8): number {
  return 2.5 * me * me;
}

const IDLE: BandSnapshot = {
  playing: false,
  countIn: 0,
  bar: 0,
  beat: 0,
  key: '',
  chord: '',
  reason: null,
  tentative: false,
  energy: 1,
  chorus: false,
  hits: [],
  ending: false,
  history: [],
  upcoming: [],
  keyInfo: null,
  tones: [],
};

const LOOKAHEAD = 0.12;
const TICK_MS = 25;
/** Seconds the last chord rings before the band stops. */
const ENDING_SECONDS = 3.2;
const SECTION_BARS = 8;

/** When a step sounds, in beats from its place on the grid, pushing off-beats later for swing. */
export function swungOffset(style: Style, step: number): number {
  if (style.swing === 0) return 0;
  const pos = ((step % 16) + 16) % 16;
  if (style.swingUnit === 8) return pos % 4 === 2 ? style.swing / 6 : 0;
  return pos % 2 === 1 ? (style.swing / 6) * 0.5 : 0;
}

/** One beat of the band, for anything that follows along (the crowd). */
export interface BandBeat {
  bar: number;
  /** 0–3. */
  beat: number;
  energy: number;
  chorus: boolean;
  /** This bar ends with the drummer's fill. */
  fill: boolean;
  style: string;
  /** When it sounds (audio clock). */
  at: number;
}

export class JamBand {
  readonly harmonizer: Harmonizer;
  private settings: BandSettings;
  private sound: JamSound | null = null;
  private arranger: Arranger;
  private meter = new EnergyMeter();
  private timer: ReturnType<typeof setInterval> | undefined;
  private playing = false;
  /** Next step to book, in 16ths from bar 1 (negative during the count-in). */
  private step = 0;
  private gridTime = 0;
  private energy: Energy = 1;
  private plan: BarPlan = { energy: 1, chorus: false, fill: false, miniFill: false, crash: false };
  private ending: 'asked' | number | null = null;
  private held = new Map<number, number>();
  private lastNoteBeat = -Infinity;
  private voices = new Map<Part, { stop: Stop; end: number }[]>();
  private timeline: (BandSnapshot & { time: number })[] = [];
  private history: string[] = [];
  private plate = 1;
  /**
   * Called as each beat is booked (a little ahead of time), with when it will
   * sound on the audio clock, so a crowd can clap and cheer in time.
   */
  onBeat: ((b: BandBeat) => void) | null = null;

  constructor(settings: BandSettings) {
    this.settings = settings;
    this.harmonizer = new Harmonizer(this.style.harmony, settings.mode, undefined, () => this.beatSeconds());
    this.arranger = new Arranger(this.style, Date.now() & 0xffff);
    this.applyRanges();
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get isEnding(): boolean {
    return this.ending !== null;
  }

  private get style(): Style {
    return getStyle(this.settings.style);
  }

  configure(settings: BandSettings): void {
    const styleChanged = settings.style !== this.settings.style;
    this.settings = settings;
    this.harmonizer.setStyle(this.style.harmony);
    this.harmonizer.setMode(settings.mode);
    if (styleChanged) this.arranger.setStyle(this.style);
    this.applyRanges();
    if (!settings.duck) this.sound?.duck(false);
    this.applySound();
  }

  private applyRanges(): void {
    for (const p of PARTS) {
      const inst = getInstrument(soundOf(this.settings, p));
      if (inst.range[1] > 0) this.arranger.setRange(p, inst.range);
    }
  }

  private applySound(): void {
    const s = this.sound;
    if (!s) return;
    for (const p of PARTS) {
      const ps = this.settings.parts[p];
      s.setPart(p, ps.on ? ps.volume * ps.volume * PART_LEVEL[p] * 1.6 : 0);
    }
    s.setTempo(tempoOf(this.settings));
    s.setPlate(this.plate);
    s.setDrawbars(this.style.organ ?? '888600000');
    void s.prepare(PARTS.filter((p) => this.settings.parts[p].on).map((p) => soundOf(this.settings, p)));
  }

  /** How much of the band's studio reverb to keep: a place with its own echo needs less. */
  setPlate(amount: number): void {
    this.plate = amount;
    this.sound?.setPlate(amount);
  }

  /** Load the instruments ahead of time (once the browser allows sound). */
  prepare(): void {
    this.ensureSound();
  }

  private ensureSound(): JamSound | null {
    const g = synth.graph();
    if (!g) return null;
    if (!this.sound || this.sound.ctx !== g.ctx) {
      this.sound = new JamSound(g.ctx, g.master);
      this.applySound();
    }
    return this.sound;
  }

  private beatSeconds(): number {
    return 60 / tempoOf(this.settings);
  }

  /** Where the player is, in beats from bar 1 (what they hear leaves the speakers a little after it's booked). */
  private beatNow(): number {
    if (!this.sound || !this.playing) return 0;
    const ctx = this.sound.ctx;
    const latency = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    const stepLen = this.beatSeconds() / 4;
    return (this.step + (ctx.currentTime - latency - this.gridTime) / stepLen) / 4;
  }

  private seconds(): number {
    return performance.now() / 1000;
  }

  /** Start the band (with the drummer's count-in if it's switched on). */
  start(): boolean {
    const sound = this.ensureSound();
    if (!sound) return false;
    clearInterval(this.timer);
    const now = sound.ctx.currentTime;
    sound.out.gain.cancelScheduledValues(now);
    sound.out.gain.setValueAtTime(BAND_LEVEL, now);
    const countIn = this.settings.countIn !== 'off';
    this.playing = true;
    this.ending = null;
    this.step = countIn ? -16 : 0;
    this.gridTime = now + (countIn ? 0.1 : 0.03);
    this.timeline = [];
    this.history = [];
    this.arranger.reset();
    this.harmonizer.reset();
    const t = this.seconds();
    this.energy = this.settings.follow ? this.meter.level(t, 1) : 1;
    // Keys already down (the note that started the band) count from the first beat.
    for (const [midi, velocity] of this.held) this.harmonizer.noteOn(midi, velocity, Math.min(0, this.step / 4), t);
    this.lastNoteBeat = this.held.size ? 0 : -Infinity;
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
    return true;
  }

  /** Finish nicely: a last chord on the next downbeat. */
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
    const s = this.sound;
    if (s) {
      const now = s.ctx.currentTime;
      for (const list of this.voices.values()) for (const v of list) v.stop(now);
      s.out.gain.cancelScheduledValues(now);
      s.out.gain.setTargetAtTime(0, now, 0.04);
      s.duck(false);
    }
    this.voices.clear();
    this.timeline = [];
    this.meter.reset();
  }

  noteOn(midi: number, velocity: number): void {
    const t = this.seconds();
    this.held.set(midi, velocity);
    this.meter.noteOn(velocity, t);
    if (!this.playing) return;
    const beat = this.beatNow();
    this.lastNoteBeat = beat;
    this.harmonizer.noteOn(midi, velocity, beat, t);
    if (this.settings.duck && this.ending === null) this.sound?.duck(true);
  }

  noteOff(midi: number): void {
    this.held.delete(midi);
    if (!this.playing) return;
    this.harmonizer.noteOff(midi, this.beatNow(), this.seconds());
    if (this.held.size === 0) this.sound?.duck(false);
  }

  snapshot(): BandSnapshot {
    if (!this.playing || !this.sound) return IDLE;
    const now = this.sound.ctx.currentTime;
    if (typeof this.ending === 'number' && now >= this.ending) {
      this.stop();
      return IDLE;
    }
    let current: BandSnapshot | null = null;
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
    const s = this.sound;
    if (!s || !this.playing) return;
    const now = s.ctx.currentTime;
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

  /** At the top of each bar: how big to play, and where we are in the song. */
  private startBar(bar: number): void {
    const t = this.seconds();
    if (this.settings.follow) {
      const target = this.meter.level(t, this.energy);
      // One step at a time, so the band grows and settles like people would.
      if (target > this.energy) this.energy = (this.energy + 1) as Energy;
      else if (target < this.energy) this.energy = (this.energy - 1) as Energy;
    } else this.energy = 1;
    const section = Math.floor(bar / SECTION_BARS);
    const inSection = bar % SECTION_BARS;
    const started = this.harmonizer.current.chord !== null;
    this.plan = {
      energy: this.energy,
      chorus: section % 2 === 1,
      fill: started && inSection === SECTION_BARS - 1,
      miniFill: started && inSection % 4 === 3 && inSection !== SECTION_BARS - 1 && Math.random() < 0.45,
      crash: started && inSection === 0 && bar > 0 && this.energy > 0,
    };
    this.sound?.setLeslie(this.energy === 2 || this.plan.chorus);
  }

  private bookStep(step: number, grid: number): void {
    const sound = this.sound!;
    const beat = this.beatSeconds();
    const stepLen = beat / 4;
    const pos = ((step % 16) + 16) % 16;

    if (step < 0) {
      // Count-in: four clicks on the sticks.
      if (pos % 4 === 0) sound.drum('kit-studio', 'cross', grid, pos === 0 ? 120 : 96);
      this.timeline.push({ ...IDLE, playing: true, countIn: 4 - Math.floor(pos / 4), time: grid });
      return;
    }

    const bar = Math.floor(step / 16);
    if (pos === 0) {
      this.startBar(bar);
      if (this.ending === 'asked') {
        this.bookEnding(grid);
        return;
      }
    }
    if (pos % 4 === 0)
      this.onBeat?.({
        bar,
        beat: pos / 4,
        energy: this.plan.energy,
        chorus: this.plan.chorus,
        fill: this.plan.fill,
        style: this.settings.style,
        at: grid,
      });

    const h = this.harmonizer;
    const heard = this.beatNow();
    const slotSteps = SLOT_BEATS * 4;
    const d = step % slotSteps === 0 ? h.decide(step / slotSteps, heard, this.seconds()) : h.revise(heard);
    const cur = h.current;
    if (d && cur.chord && !cur.tentative) {
      const name = chordName(cur.chord, h.key);
      if (this.history[this.history.length - 1] !== name) this.history = [...this.history.slice(-7), name];
    }

    const parts = new Set(PARTS.filter((p) => this.settings.parts[p].on));
    const options = Object.fromEntries(PARTS.map((p) => [p, this.settings.parts[p].play]));
    const rest = this.lastNoteBeat === -Infinity ? Infinity : Math.max(0, heard - this.lastNoteBeat);
    const events = this.arranger.step({
      step,
      chord: cur.chord,
      tentative: cur.tentative,
      confidence: cur.confidence,
      nextChord: pos >= 8 ? h.patternChord((bar + 1) * 2) : null,
      parts,
      options,
      plan: this.plan,
      player: { rate: this.meter.notesPerSecond(this.seconds()), rest },
    });
    const at = grid + swungOffset(this.style, step) * beat;
    for (const e of events) this.play(e, at, stepLen);

    if (this.timeline.length > 64) this.timeline.splice(0, this.timeline.length - 32);
    this.timeline.push({
      playing: true,
      countIn: 0,
      bar: bar + 1,
      beat: Math.floor(pos / 4),
      key: h.key ? keyName(h.key) : '',
      chord: cur.chord ? chordName(cur.chord, h.key) : '',
      reason: cur.reason,
      tentative: cur.tentative,
      energy: this.energy,
      chorus: this.plan.chorus,
      hits: [...new Set(events.map((e) => e.part))],
      ending: false,
      history: this.history,
      upcoming: this.upcoming(step),
      keyInfo: h.key,
      tones: cur.chord ? chordPcs(cur.chord) : [],
      time: at,
    });
  }

  /** The next few chord changes when the band picks the chords (once per half bar, so it's cheap). */
  private upcoming(step: number): string[] {
    const h = this.harmonizer;
    if (this.settings.mode !== 'band') return [];
    const slot = Math.floor(step / (SLOT_BEATS * 4));
    if (this.upcomingAt?.slot === slot) return this.upcomingAt.list;
    const out: string[] = [];
    let last = h.current.chord ? chordName(h.current.chord, h.key) : '';
    for (let s = slot + 1; s < slot + 16 && out.length < 3; s++) {
      const c = h.patternChord(s);
      const name = c ? chordName(c, h.key) : '';
      if (name && name !== last) out.push(name);
      last = name;
    }
    this.upcomingAt = { slot, list: out };
    return out;
  }
  private upcomingAt: { slot: number; list: string[] } | null = null;

  /** The last chord: home (the key's first chord), or the chord playing if the key isn't known. */
  private bookEnding(at: number): void {
    const h = this.harmonizer;
    const chord: Chord | null = h.key ? parseRoman(h.key.minor ? 'i' : 'I', h.key) : h.current.chord;
    const parts = new Set(PARTS.filter((p) => this.settings.parts[p].on));
    this.sound!.duck(false);
    for (const e of this.arranger.ending(chord, parts)) this.play(e, at, this.beatSeconds() / 4);
    this.ending = at + ENDING_SECONDS;
    this.timeline.push({
      ...IDLE,
      playing: true,
      key: h.key ? keyName(h.key) : '',
      keyInfo: h.key,
      tones: chord ? chordPcs(chord) : [],
      chord: chord ? chordName(chord, h.key) : '',
      energy: this.energy,
      ending: true,
      history: this.history,
      time: at,
    });
    // Let everything ring, then fade at the very end.
    this.sound!.out.gain.setTargetAtTime(0, at + ENDING_SECONDS - 0.6, 0.25);
  }

  private play(e: BandNote, at: number, stepLen: number): void {
    const sound = this.sound!;
    const now = sound.ctx.currentTime;
    const t = Math.max(now, at + e.delayMs / 1000);
    const id = soundOf(this.settings, e.part);
    if (e.drum) {
      sound.drum(id, e.drum, t, e.velocity);
      return;
    }
    if (e.cut) this.cut(e.part, t);
    let dur = e.len * stepLen * 0.96;
    // Picked guitar notes ring on into each other.
    if (e.part === 'guitar' && !e.cut) dur = Math.max(dur, stepLen * 6);
    const stop = sound.chord(id, e.midis, t, dur, e.velocity, {
      strum: e.strum,
      short: e.short,
      attack: e.swell ? Math.min(1.2, dur * 0.6) : undefined,
    });
    const list = (this.voices.get(e.part) ?? []).filter((v) => v.end > now);
    list.push({ stop, end: t + dur });
    this.voices.set(e.part, list);
    // So the microphone doesn't mistake the band for the player.
    for (const m of e.midis) markAppSounding(m, t - now + dur);
  }

  private cut(p: Part, at: number): void {
    for (const v of this.voices.get(p) ?? []) v.stop(at);
    this.voices.set(p, []);
  }
}

// ---------------------------------------------------------------- the jam screen's settings

/** Everything the jam screen remembers for a player: the band, plus their own piano and the place. */
export interface JamSettings extends BandSettings {
  /** Loudness of the player's own piano, 0–1. */
  me: number;
  /** Background place (venue id from music/ambience.ts), or null for none. */
  venue: string | null;
  /** Loudness of the background, 0–1. */
  venueVolume: number;
}

export const DEFAULT_JAM: JamSettings = { ...DEFAULT_BAND, me: 0.8, venue: null, venueVolume: 0.5 };

export function isJamSettings(v: unknown, isVenue: (x: unknown) => boolean): v is JamSettings {
  if (!isBandSettings(v)) return false;
  const s = v as JamSettings;
  return isUnit(s.me) && isUnit(s.venueVolume) && (s.venue === null || isVenue(s.venue));
}
