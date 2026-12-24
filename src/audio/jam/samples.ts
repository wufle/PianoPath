/**
 * The jam band's recordings: public/samples/jam, built by
 * scripts/make_jam_samples.py from free sample libraries (credited there, in
 * Settings and in the README). Each instrument and drum kit loads only when
 * something needs it.
 */
import { layerFor, loopIn, nearestTakes, roundRobin, soundStart } from './sampleMath';

export interface SampleEntry {
  /** File, relative to the jam samples folder. */
  f: string;
  /** MIDI note it plays. */
  m: number;
  /** Velocity layer, soft = 0. */
  l: number;
  /** How sharp the recording is, in cents. */
  c: number;
  /** Seconds (from the start of the sound) to loop while the note is held. */
  lp?: [number, number];
}

export interface SampleSet {
  layers: number;
  /** Typical loudness of the loudest layer (RMS), for balancing instruments. */
  rms: number;
  samples: SampleEntry[];
}

export interface KitKind {
  /** Files per velocity layer, soft to loud; several takes each. */
  files: string[][];
  rms: number;
}

export interface JamManifest {
  version: number;
  kits: Record<string, Record<string, KitKind>>;
  sets: Record<string, SampleSet>;
}

interface Decoded {
  buffer: AudioBuffer;
  /** Seconds of silence at the start (MP3 encoders add a little) to skip. */
  offset: number;
}

export interface Playable {
  buffer: AudioBuffer;
  offset: number;
  /** Playback speed that reaches the asked-for pitch. */
  rate: number;
  /** Loudness within the velocity layer. */
  gain: number;
  /** Loop points in the buffer, in seconds, for held notes. */
  loop: [number, number] | null;
}

const BASE = `${import.meta.env.BASE_URL}samples/jam/`;

export class JamSamples {
  readonly manifest: Promise<JamManifest | null>;
  private resolved: JamManifest | null = null;
  private decoded = new Map<string, Decoded>();
  private loading = new Map<string, Promise<void>>();
  private last = new Map<string, number>();

  constructor(private ctx: BaseAudioContext) {
    this.manifest = fetch(`${BASE}manifest.json`)
      .then((r) => (r.ok ? (r.json() as Promise<JamManifest>) : null))
      .catch(() => null);
    void this.manifest.then((m) => (this.resolved = m));
  }

  private loadFile(file: string): Promise<void> {
    const existing = this.loading.get(file);
    if (existing) return existing;
    const p = fetch(BASE + file)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then((data) => this.ctx.decodeAudioData(data))
      .then((buffer) => {
        this.decoded.set(file, { buffer, offset: soundStart(buffer.getChannelData(0), buffer.sampleRate) });
      })
      .catch(() => {
        // The instrument plays without it for now; the next time it's needed, try again.
        this.loading.delete(file);
      });
    this.loading.set(file, p);
    return p;
  }

  async loadSet(name: string): Promise<void> {
    const m = await this.manifest;
    const set = m?.sets[name];
    if (set) await Promise.all(set.samples.map((s) => this.loadFile(s.f)));
  }

  async loadKit(kit: string, kinds?: readonly string[]): Promise<void> {
    const m = await this.manifest;
    const k = m?.kits[kit];
    if (!k) return;
    const wanted = kinds ? kinds.filter((x) => k[x]) : Object.keys(k);
    await Promise.all(wanted.flatMap((kind) => k[kind]!.files.flat().map((f) => this.loadFile(f))));
  }

  set(name: string): SampleSet | null {
    return this.resolved?.sets[name] ?? null;
  }

  kind(kit: string, kind: string): KitKind | null {
    return this.resolved?.kits[kit]?.[kind] ?? null;
  }

  hasSet(name: string): boolean {
    return !!this.resolved?.sets[name];
  }

  /** True once at least most of a set's recordings have arrived. */
  setReady(name: string): boolean {
    const set = this.set(name);
    if (!set) return false;
    return set.samples.filter((s) => this.decoded.has(s.f)).length >= set.samples.length * 0.8;
  }

  /** A note: the nearest recording in the right layer (a different take from last time), and how to play it. */
  note(name: string, midi: number, velocity: number): Playable | null {
    const set = this.set(name);
    if (!set) return null;
    const { layer, gain } = layerFor(velocity, set.layers);
    const takes = nearestTakes(
      set.samples.filter((s) => this.decoded.has(s.f)),
      midi,
      layer,
    );
    if (takes.length === 0) return null;
    const key = `${name}:${takes[0]!.m}:${takes[0]!.l}`;
    const i = roundRobin(takes.length, this.last.get(key) ?? -1, Math.random());
    this.last.set(key, i);
    const s = takes[i]!;
    const d = this.decoded.get(s.f)!;
    return {
      buffer: d.buffer,
      offset: d.offset,
      rate: 2 ** ((midi - s.m) / 12 - s.c / 1200),
      gain,
      loop: s.lp ? loopIn(s.lp, d.offset, d.buffer.duration) : null,
    };
  }

  /** A drum or percussion hit: the layer for the velocity, a different take from last time. */
  hit(kit: string, kind: string, velocity: number): Playable | null {
    const k = this.kind(kit, kind);
    if (!k?.files.length) return null;
    const { layer, gain } = layerFor(velocity, k.files.length);
    // Nearest layer with something loaded.
    for (let d = 0; d < k.files.length; d++) {
      for (const l of [layer - d, layer + d]) {
        const takes = k.files[l]?.filter((f) => this.decoded.has(f));
        if (!takes?.length) continue;
        const key = `${kit}:${kind}:${l}`;
        const i = roundRobin(takes.length, this.last.get(key) ?? -1, Math.random());
        this.last.set(key, i);
        const dec = this.decoded.get(takes[i]!)!;
        return { buffer: dec.buffer, offset: dec.offset, rate: 1, gain, loop: null };
      }
    }
    return null;
  }
}
