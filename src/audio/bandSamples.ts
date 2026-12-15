/**
 * The jam band's recorded instruments: public/samples/band, built by
 * scripts/make_band_samples.py from free sample libraries (credited there,
 * in Settings and in the README). Loaded only when a style needs them.
 */
import type { DrumKind } from '../music/genres';

export type SampledInstrument = 'bass' | 'upright' | 'guitar' | 'acoustic' | 'archtop' | 'rhodes' | 'strings';
export type SampleKit = 'acoustic' | 'lofi';

interface PitchedEntry {
  file: string;
  midi: number;
  layer: number;
  /** How sharp the recording is, in cents. */
  cents: number;
}

interface Manifest {
  drums: Record<SampleKit, Partial<Record<DrumKind, string[][]>>>;
  instruments: Record<SampledInstrument, { layers: number; samples: PitchedEntry[] }>;
}

export interface Sample {
  buffer: AudioBuffer;
  /** Seconds of silence at the start (MP3 encoders add a little) to skip. */
  offset: number;
}

/** Which velocity layer, and how loud within it, for a velocity 0–127. */
export function layerFor(velocity: number, layers: number): { layer: number; gain: number } {
  const v = Math.max(1, Math.min(127, velocity)) / 127;
  const layer = Math.min(layers - 1, Math.floor(v * layers * 0.999));
  const nominal = (layer + 0.75) / layers;
  return { layer, gain: Math.max(0.3, Math.min(1.2, (v / nominal) ** 1.3)) };
}

const BASE = `${import.meta.env.BASE_URL}samples/band/`;

export class BandSamples {
  private manifest: Promise<Manifest | null>;
  private resolved: Manifest | null = null;
  private loaded = new Map<string, Sample>();
  private loading = new Map<string, Promise<void>>();
  private lastRound = new Map<string, number>();

  constructor(private ctx: AudioContext) {
    this.manifest = fetch(`${BASE}manifest.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : null))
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
        const d = buffer.getChannelData(0);
        const limit = Math.min(d.length, Math.floor(buffer.sampleRate * 0.08));
        let i = 0;
        while (i < limit && Math.abs(d[i]!) < 0.002) i++;
        this.loaded.set(file, { buffer, offset: Math.max(0, i / buffer.sampleRate - 0.0015) });
      })
      .catch(() => {
        /* missing file: the synthesised sound covers it */
      });
    this.loading.set(file, p);
    return p;
  }

  async loadKit(kit: SampleKit): Promise<void> {
    const m = await this.manifest;
    if (!m) return;
    await Promise.all(Object.values(m.drums[kit]).flatMap((layers) => layers!.flat().map((f) => this.loadFile(f))));
  }

  async loadInstrument(name: SampledInstrument): Promise<void> {
    const m = await this.manifest;
    if (!m) return;
    await Promise.all(m.instruments[name].samples.map((s) => this.loadFile(s.file)));
  }

  /** A drum hit: the layer for the velocity, a different take from last time. */
  drum(kit: SampleKit, kind: DrumKind, velocity: number): { sample: Sample; gain: number } | null {
    const layers = this.resolved?.drums[kit][kind];
    if (!layers?.length) return null;
    const { layer, gain } = layerFor(velocity, layers.length);
    const takes = layers[layer]!.filter((f) => this.loaded.has(f));
    if (!takes.length) return null;
    const key = `${kit}:${kind}:${layer}`;
    const last = this.lastRound.get(key) ?? -1;
    let i = Math.floor(Math.random() * takes.length);
    if (takes.length > 1 && i === last) i = (i + 1) % takes.length;
    this.lastRound.set(key, i);
    return { sample: this.loaded.get(takes[i]!)!, gain };
  }

  /** A note: the nearest recording in the right layer, and how fast to play it to reach the pitch. */
  note(name: SampledInstrument, midi: number, velocity: number): { sample: Sample; rate: number; gain: number } | null {
    const inst = this.resolved?.instruments[name];
    if (!inst) return null;
    const { layer, gain } = layerFor(velocity, inst.layers);
    let best: PitchedEntry | null = null;
    for (const s of inst.samples) {
      if (s.layer !== layer || !this.loaded.has(s.file)) continue;
      if (!best || Math.abs(s.midi - midi) < Math.abs(best.midi - midi)) best = s;
    }
    if (!best) return null;
    return {
      sample: this.loaded.get(best.file)!,
      rate: 2 ** ((midi - best.midi) / 12 - best.cents / 1200),
      gain,
    };
  }
}
