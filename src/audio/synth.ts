/**
 * Sound for the app. The grand piano uses recorded samples (Salamander Grand
 * Piano by Alexander Holm, CC-BY 3.0, in public/samples/piano); the other
 * instruments are small Web Audio synths. Everything goes through a soft room
 * reverb.
 */
import { VOICES, type VoiceDef, type VoiceId } from './voices';

interface Voice {
  sources: AudioScheduledSourceNode[];
  env: GainNode;
  filter: BiquadFilterNode;
  /** Release time of the instrument that started this note. */
  release: number;
}

function freq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** The room everything plays in: how long and bright its echo is (see Acoustics in music/ambience.ts). */
export interface RoomSound {
  tail: number;
  wet: number;
  predelay: number;
  tone: number;
}

/** A small, warm room: makes notes bloom instead of stopping dead. */
const DEFAULT_ROOM: RoomSound = { tail: 2.2, wet: 0.22, predelay: 0, tone: 20000 };

export class Synth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** The player's own notes, so the jam can turn them up against the band. */
  private liveBus: GainNode | null = null;
  /** The finished mix, after the compressor (what recordings capture). */
  private out: AudioNode | null = null;
  /** Follows the main volume but skips the room echo (for recordings of places, which have their own). */
  private dryBus: GainNode | null = null;
  private room: RoomSound = DEFAULT_ROOM;
  private roomChain: { input: AudioNode; wet: GainNode } | null = null;
  /** Piano samples by MIDI note, filled in as they download. */
  private samples = new Map<number, AudioBuffer>();
  private samplesRequested = false;
  /** Live notes, keyed by MIDI note number. */
  private live = new Map<number, Voice>();
  /** Scheduled notes from previews and playback, so they can be cancelled. */
  private scheduled = new Set<Voice>();
  /** Clicks still to come. */
  private clicks = new Set<OscillatorNode>();
  private volume = 0.7;
  private voice: VoiceDef = VOICES.epiano;
  /** A game's own sound for the player's notes, instead of their instrument. */
  private costume: VoiceDef | null = null;
  private listeners = new Set<() => void>();

  /** True until the browser allows audio (needs a click or key press on the page). */
  get suspended(): boolean {
    return !this.ctx || this.ctx.state !== 'running';
  }

  onStateChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Create or resume the audio context. Call from a user gesture to unlock audio. */
  unlock(): void {
    const ctx = this.context();
    if (ctx.state !== 'running') void ctx.resume();
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v * MASTER, this.ctx.currentTime, 0.02);
    if (this.dryBus && this.ctx) this.dryBus.gain.setTargetAtTime(v * MASTER, this.ctx.currentTime, 0.02);
  }

  /** Change the room everything plays in (null = the usual small room). Crossfades, so nothing clicks. */
  setRoom(room: RoomSound | null): void {
    const r = room ?? DEFAULT_ROOM;
    const same = (['tail', 'wet', 'predelay', 'tone'] as const).every((k) => r[k] === this.room[k]);
    if (same) return;
    this.room = r;
    if (this.ctx) this.buildRoom(true);
  }

  private buildRoom(fade: boolean): void {
    const ctx = this.ctx!;
    const r = this.room;
    const now = ctx.currentTime;
    const delay = ctx.createDelay(1);
    delay.delayTime.value = r.predelay;
    const conv = ctx.createConvolver();
    conv.buffer = roomImpulse(ctx, r.tail);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(r.tone, ctx.sampleRate / 2 - 100);
    lp.Q.value = 0.5;
    const wet = ctx.createGain();
    wet.gain.setValueAtTime(fade ? 0 : r.wet, now);
    if (fade) wet.gain.setTargetAtTime(r.wet, now, 0.2);
    this.master!.connect(delay).connect(conv).connect(lp).connect(wet).connect(this.out!);
    const old = this.roomChain;
    this.roomChain = { input: delay, wet };
    if (old) {
      old.wet.gain.setTargetAtTime(0, now, 0.2);
      setTimeout(() => {
        this.master?.disconnect(old.input);
        old.wet.disconnect();
      }, 1500);
    }
  }

  /** Loudness of the player's live notes on top of the main volume (1 = normal). */
  setLiveGain(g: number): void {
    if (this.liveBus && this.ctx) this.liveBus.gain.setTargetAtTime(g, this.ctx.currentTime, 0.03);
    this.liveGain = g;
  }
  private liveGain = 1;

  /** Switch instrument. Notes already sounding keep their old sound. */
  setVoice(id: VoiceId): void {
    this.voice = VOICES[id];
  }

  /** Play the player's notes with a game's own sound; null goes back to their instrument. */
  setCostume(def: VoiceDef | null): void {
    this.costume = def;
  }

  now(): number {
    return this.context().currentTime;
  }

  noteOn(midi: number, velocity = 100): void {
    if (this.suspended) return;
    this.noteOff(midi, 0.02);
    const t = this.context().currentTime;
    this.live.set(midi, this.startVoice(midi, velocity, t, this.costume ?? this.voice, this.liveBus ?? undefined));
  }

  noteOff(midi: number, release?: number): void {
    const v = this.live.get(midi);
    if (!v || !this.ctx) return;
    this.live.delete(midi);
    this.stopVoice(v, this.ctx.currentTime, release ?? v.release);
  }

  allNotesOff(): void {
    for (const midi of [...this.live.keys()]) this.noteOff(midi);
  }

  /** Play a chord at `when` (audio time) for `duration` seconds. */
  playChord(notes: readonly number[], duration = 1.2, when?: number, velocity = 80): void {
    if (this.suspended) return;
    const ctx = this.context();
    const t = when ?? ctx.currentTime + 0.01;
    notes.forEach((n, i) => {
      // A slight strum makes previews easier to hear as a chord.
      const v = this.startVoice(n, velocity, t + i * 0.012);
      this.scheduled.add(v);
      this.stopVoice(v, t + duration, v.release, () => this.scheduled.delete(v));
    });
  }

  /** A short single note, for clicks on the on-screen keys. */
  pluck(midi: number, velocity = 90): void {
    this.playChord([midi], 0.6, undefined, velocity);
  }

  /** A short metronome click; accented on the first beat of the bar. */
  click(accent = false, when?: number): void {
    if (this.suspended) return;
    const ctx = this.context();
    const t = when ?? ctx.currentTime + 0.005;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = accent ? 1760 : 1320;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(accent ? 0.35 : 0.2, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 0.08);
    this.clicks.add(o);
    o.onended = () => this.clicks.delete(o);
  }

  /** Decode an audio file (used for the recorded voice). */
  decode(data: ArrayBuffer): Promise<AudioBuffer> {
    return this.context().decodeAudioData(data);
  }

  /**
   * Play a voice clip straight to the speakers, skipping the piano's volume,
   * reverb and compressor. Returns a function that stops it.
   */
  playVoice(buf: AudioBuffer, volume: number, onEnd?: () => void): () => void {
    const ctx = this.context();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(ctx.destination);
    src.onended = () => onEnd?.();
    src.start(ctx.currentTime + 0.02);
    return () => {
      src.onended = null;
      try {
        g.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
        src.stop(ctx.currentTime + 0.15);
      } catch {
        /* already stopped */
      }
    };
  }

  /** Soft drum sounds for the backing beat. Velocity 0–127. */
  drum(kind: 'kick' | 'hat' | 'snare' | 'clap', velocity = 80): void {
    if (this.suspended) return;
    const ctx = this.context();
    const t = ctx.currentTime + 0.005;
    const v = velocity / 127;
    if (kind === 'kick') {
      // A round, low thump: a sine that drops in pitch.
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.32 * v, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      o.connect(g).connect(this.master!);
      o.start(t);
      o.stop(t + 0.35);
    } else if (kind === 'snare' || kind === 'clap') {
      // Snare: a short tone plus a burst of mid noise. Clap: three quick noise bursts.
      const noise = (at: number, len: number, gain: number, freq: number) => {
        const n = Math.floor(ctx.sampleRate * len);
        const buf = ctx.createBuffer(1, n, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2.5;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = freq;
        bp.Q.value = 0.8;
        const g = ctx.createGain();
        g.gain.value = gain * v;
        src.connect(bp).connect(g).connect(this.master!);
        src.start(at);
      };
      if (kind === 'snare') {
        noise(t, 0.16, 0.38, 2200);
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.setValueAtTime(220, t);
        o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
        g.gain.setValueAtTime(0.16 * v, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
        o.connect(g).connect(this.master!);
        o.start(t);
        o.stop(t + 0.12);
      } else {
        noise(t, 0.03, 0.3, 1400);
        noise(t + 0.012, 0.03, 0.3, 1400);
        noise(t + 0.024, 0.12, 0.34, 1400);
      }
    } else {
      // A light shaker: a short burst of bright noise.
      const len = Math.floor(ctx.sampleRate * 0.06);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7000;
      const g = ctx.createGain();
      g.gain.value = 0.07 * v;
      src.connect(hp).connect(g).connect(this.master!);
      src.start(t);
    }
  }

  /** The audio graph, for the jam band and recording. Null until the browser allows audio. */
  graph(): { ctx: AudioContext; master: GainNode; out: AudioNode; dry: AudioNode } | null {
    if (this.suspended || !this.ctx || !this.master || !this.out || !this.dryBus) return null;
    return { ctx: this.ctx, master: this.master, out: this.out, dry: this.dryBus };
  }

  /**
   * Schedule one note with any instrument preset (the grand piano uses its
   * samples), into `out`. Returns a function that stops it early.
   */
  tone(
    def: VoiceDef,
    midi: number,
    when: number,
    duration: number,
    velocity: number,
    out?: AudioNode,
  ): (at: number) => void {
    if (this.suspended) return () => {};
    const v = this.startVoice(midi, velocity, when, def, out);
    const end = when + duration;
    this.stopVoice(v, end, v.release);
    let cut = false;
    // Cutting earlier (a new note on the same instrument) replaces the planned stop.
    return (at: number) => {
      if (cut || at >= end) return;
      cut = true;
      this.stopVoice(v, Math.max(when, at), 0.06);
    };
  }

  /** Stop previews, playback and clicks booked ahead (not live notes). */
  stopScheduled(): void {
    if (!this.ctx) return;
    for (const v of this.scheduled) this.stopVoice(v, this.ctx.currentTime, 0.08);
    this.scheduled.clear();
    this.clicks.forEach((o) => o.stop());
    this.clicks.clear();
  }

  private context(): AudioContext {
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.ratio.value = 3;
      const master = ctx.createGain();
      master.gain.value = this.volume * MASTER;
      master.connect(comp).connect(ctx.destination);
      const live = ctx.createGain();
      live.gain.value = this.liveGain;
      live.connect(master);
      const dry = ctx.createGain();
      dry.gain.value = this.volume * MASTER;
      dry.connect(comp);
      ctx.addEventListener('statechange', () => this.listeners.forEach((fn) => fn()));
      this.ctx = ctx;
      this.master = master;
      this.liveBus = live;
      this.out = comp;
      this.dryBus = dry;
      this.buildRoom(false);
      this.loadSamples();
    }
    return this.ctx;
  }

  /** True once the piano recordings have arrived. */
  get samplesReady(): boolean {
    return this.samples.size >= SAMPLE_NOTES.length * 0.8;
  }

  private loadSamples(): void {
    if (this.samplesRequested || !this.ctx) return;
    this.samplesRequested = true;
    const ctx = this.ctx;
    const base = `${import.meta.env.BASE_URL}samples/piano/`;
    // Middle of the keyboard first, so the notes beginners use arrive soonest.
    const order = [...SAMPLE_NOTES].sort((a, b) => Math.abs(a.midi - 64) - Math.abs(b.midi - 64));
    for (const { midi, file } of order) {
      fetch(base + file)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
        .then((data) => ctx.decodeAudioData(data))
        .then((buf) => {
          this.samples.set(midi, buf);
          this.listeners.forEach((fn) => fn());
        })
        .catch(() => {
          /* missing sample: the synth piano covers it */
        });
    }
  }

  /** The recorded note closest to `midi`, if any is within reach. */
  private nearestSample(midi: number): { buffer: AudioBuffer; root: number } | null {
    let best: number | null = null;
    for (const m of this.samples.keys()) if (best === null || Math.abs(m - midi) < Math.abs(best - midi)) best = m;
    if (best === null || Math.abs(best - midi) > 4) return null;
    return { buffer: this.samples.get(best)!, root: best };
  }

  private startSample(midi: number, velocity: number, t: number, out: AudioNode): Voice | null {
    const ctx = this.context();
    const s = this.nearestSample(midi);
    if (!s) return null;
    const vel = Math.max(0.08, velocity / 127);
    const src = ctx.createBufferSource();
    src.buffer = s.buffer;
    src.playbackRate.value = 2 ** ((midi - s.root) / 12);
    // Soft notes are darker as well as quieter, like hammers on real strings.
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900 + vel * vel * 15000;
    filter.Q.value = 0.3;
    const env = ctx.createGain();
    const level = 0.95 * vel ** 1.4;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + 0.003);
    src.connect(filter).connect(env).connect(out);
    src.start(t);
    // Low strings ring on a little longer after the key is let go.
    const release = midi < 48 ? 0.45 : midi < 72 ? 0.32 : 0.22;
    return { sources: [src], env, filter, release };
  }

  private startVoice(midi: number, velocity: number, t: number, def: VoiceDef = this.voice, out?: AudioNode): Voice {
    const dest = out ?? this.master!;
    if (def.id === 'piano') {
      const sampled = this.startSample(midi, velocity, t, dest);
      if (sampled) return sampled;
    }
    const ctx = this.context();
    const f = freq(midi);
    const vel = Math.max(0.05, velocity / 127);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = def.filter.q;
    const bright = Math.min(18000, def.filter.base + def.filter.vel * vel);
    filter.frequency.setValueAtTime(bright, t);
    if (def.filter.end !== 1) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(200, bright * def.filter.end), t + def.filter.time);
    }

    const env = ctx.createGain();
    // Quieter per voice as notes go up, so chords don't get harsh.
    const level = def.level * vel * (1 - Math.min(0.5, Math.max(0, (midi - 60) / 80)));
    const sustain = Math.max(0.0001, level * def.sustain);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + def.attack);
    env.gain.exponentialRampToValueAtTime(sustain, t + def.attack + def.decay);
    if (def.fade) {
      env.gain.exponentialRampToValueAtTime(
        Math.max(0.0001, sustain * def.fade.to),
        t + def.attack + def.decay + def.fade.time,
      );
    }

    const oscs = def.partials.map((p) => {
      const o = ctx.createOscillator();
      o.type = p.type;
      o.frequency.value = f * p.mult;
      if (p.detune) o.detune.value = p.detune;
      const g = ctx.createGain();
      g.gain.value = p.gain;
      o.connect(g).connect(filter);
      o.start(t);
      return o;
    });
    filter.connect(env).connect(dest);
    return { sources: oscs, env, filter, release: def.release };
  }

  private stopVoice(v: Voice, t: number, release: number, onEnded?: () => void): void {
    // Hold the level reached at t (no click), then fade out.
    if (typeof v.env.gain.cancelAndHoldAtTime === 'function') v.env.gain.cancelAndHoldAtTime(t);
    else v.env.gain.cancelScheduledValues(t);
    v.env.gain.setTargetAtTime(0, t, release / 4);
    const end = t + release * 1.5;
    v.sources.forEach((o, i) => {
      try {
        o.stop(end);
      } catch {
        /* already stopped */
      }
      if (i === 0)
        o.onended = () => {
          v.env.disconnect();
          onEnded?.();
        };
    });
  }
}

/** Overall piano loudness at full volume (the compressor keeps chords from clipping). */
const MASTER = 0.95;

/** Recorded notes: A, C, D♯ and F♯ in each octave, from A1 to C8. */
const SAMPLE_NOTES: { midi: number; file: string }[] = [];
for (let oct = 1; oct <= 7; oct++)
  for (const [name, pc] of [
    ['C', 0],
    ['Ds', 3],
    ['Fs', 6],
    ['A', 9],
  ] as const) {
    const midi = (oct + 1) * 12 + pc;
    if (midi >= 33) SAMPLE_NOTES.push({ midi, file: `${name}${oct}.mp3` });
  }
SAMPLE_NOTES.push({ midi: 108, file: 'C8.mp3' });

/** A soft stereo room impulse: decaying noise that gets darker as it fades. */
function roomImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // Smoothing grows over time, so high frequencies die away first.
      const k = 0.55 + 0.4 * t;
      lp = lp * k + (Math.random() * 2 - 1) * (1 - k);
      data[i] = lp * (1 - t) ** 3 * (i < ctx.sampleRate * 0.012 ? i / (ctx.sampleRate * 0.012) : 1) * 2.2;
    }
  }
  return buf;
}

/** One synth for the whole app. */
export const synth = new Synth();
