/**
 * Record what the app plays (the player's piano and the band, after the final
 * mix), plus the microphone when it's on, so a real piano is heard too.
 *
 * Recordings last for this visit to the app; "Save" downloads one as a file.
 */
import { micInput } from '../input/bus';
import { synth } from './synth';

export interface Recording {
  id: number;
  title: string;
  url: string;
  blob: Blob;
  seconds: number;
  /** File name for saving. */
  file: string;
}

/** Longest recording, in seconds (in case it's left running). */
export const MAX_SECONDS = 10 * 60;

const TYPES: [string, string][] = [
  ['audio/webm;codecs=opus', 'webm'],
  ['audio/webm', 'webm'],
  ['audio/mp4', 'm4a'],
  ['audio/ogg;codecs=opus', 'ogg'],
];

export function canRecord(): boolean {
  return typeof MediaRecorder !== 'undefined' && typeof AudioContext !== 'undefined';
}

// ------------------------------------------------------------ this visit's recordings

let list: Recording[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

export const recordings = {
  get: (): Recording[] => list,
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  remove(id: number): void {
    const r = list.find((x) => x.id === id);
    if (r) URL.revokeObjectURL(r.url);
    list = list.filter((x) => x.id !== id);
    listeners.forEach((fn) => fn());
  },
};

function add(r: Recording): void {
  list = [r, ...list];
  listeners.forEach((fn) => fn());
}

// ------------------------------------------------------------ the recorder

export class Recorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private cleanup: (() => void) | null = null;
  private startedAt = 0;
  private ext = 'webm';

  get recording(): boolean {
    return this.rec !== null;
  }

  /** Seconds recorded so far. */
  get seconds(): number {
    return this.rec ? (performance.now() - this.startedAt) / 1000 : 0;
  }

  /** Start recording. False if sound isn't allowed yet or the browser can't record. */
  start(): boolean {
    if (this.rec || !canRecord()) return false;
    const g = synth.graph();
    if (!g) return false;
    const dest = g.ctx.createMediaStreamDestination();
    g.out.connect(dest);
    let mic: MediaStreamAudioSourceNode | null = null;
    if (micInput.stream) {
      mic = g.ctx.createMediaStreamSource(micInput.stream);
      mic.connect(dest);
    }
    const type = TYPES.find(([t]) => MediaRecorder.isTypeSupported?.(t));
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(dest.stream, type ? { mimeType: type[0] } : undefined);
    } catch {
      g.out.disconnect(dest);
      mic?.disconnect();
      return false;
    }
    this.ext = type?.[1] ?? 'webm';
    this.chunks = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    rec.start(1000);
    this.rec = rec;
    this.startedAt = performance.now();
    this.cleanup = () => {
      try {
        g.out.disconnect(dest);
      } catch {
        /* already gone */
      }
      mic?.disconnect();
    };
    return true;
  }

  /** Stop and keep the recording (with this title). Resolves with it, or null if nothing was recorded. */
  stop(title: string): Promise<Recording | null> {
    const rec = this.rec;
    if (!rec) return Promise.resolve(null);
    const seconds = this.seconds;
    this.rec = null;
    return new Promise((resolve) => {
      rec.onstop = () => {
        this.cleanup?.();
        this.cleanup = null;
        const blob = new Blob(this.chunks, { type: rec.mimeType || 'audio/webm' });
        this.chunks = [];
        if (blob.size === 0 || seconds < 0.5) {
          resolve(null);
          return;
        }
        const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '-');
        const r: Recording = {
          id: nextId++,
          title,
          url: URL.createObjectURL(blob),
          blob,
          seconds,
          file: `PianoPath ${title} ${stamp}.${this.ext}`,
        };
        add(r);
        resolve(r);
      };
      rec.stop();
    });
  }

  /** Stop without keeping anything. */
  cancel(): void {
    const rec = this.rec;
    if (!rec) return;
    this.rec = null;
    rec.onstop = () => {
      this.cleanup?.();
      this.cleanup = null;
      this.chunks = [];
    };
    rec.stop();
  }
}

/** "1:05" */
export function formatSeconds(s: number): string {
  const whole = Math.max(0, Math.floor(s));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
