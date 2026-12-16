/**
 * Record what the app plays (the player's piano and the band, after the final
 * mix), plus the microphone when it's on, so a real piano is heard too.
 *
 * The sound is tapped straight off the mix (a small AudioWorklet) and turned
 * into an MP3 as it comes in (mp3.worker.ts, in the background), so the file
 * is ready the moment recording stops and plays anywhere. Browsers without
 * those fall back to the browser's own recorder (WebM or similar).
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
/** MP3 quality: 192 kbit/s stereo, about 1.4 MB a minute. */
const KBPS = 192;

const TYPES: [string, string][] = [
  ['audio/webm;codecs=opus', 'webm'],
  ['audio/webm', 'webm'],
  ['audio/mp4', 'm4a'],
  ['audio/ogg;codecs=opus', 'ogg'],
];

export function canRecord(): boolean {
  return typeof AudioContext !== 'undefined' && (canMp3() || typeof MediaRecorder !== 'undefined');
}

function canMp3(): boolean {
  return typeof AudioWorkletNode !== 'undefined' && typeof Worker !== 'undefined';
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

function keep(blob: Blob, title: string, seconds: number, ext: string): Recording | null {
  if (blob.size === 0 || seconds < 0.5) return null;
  // Local date and time, e.g. "2026-12-17 14-05".
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}-${two(d.getMinutes())}`;
  const r: Recording = {
    id: nextId++,
    title,
    url: URL.createObjectURL(blob),
    blob,
    seconds,
    file: `PianoPath ${title} ${stamp}.${ext}`,
  };
  add(r);
  return r;
}

// ------------------------------------------------------------ tapping the mix

/**
 * The tap: copies whatever comes in (left and right) and posts it in blocks.
 * Written out here so it loads without a build step for worklets.
 */
const TAP = `
class PianoPathTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = 0;
    this.left = new Float32Array(4096);
    this.right = new Float32Array(4096);
    this.on = true;
    this.port.onmessage = (e) => {
      if (e.data === 'stop') {
        this.flush();
        this.on = false;
        this.port.postMessage({ end: true });
      }
    };
  }
  flush() {
    if (!this.size) return;
    const l = this.left.slice(0, this.size);
    const r = this.right.slice(0, this.size);
    this.port.postMessage({ l, r }, [l.buffer, r.buffer]);
    this.size = 0;
  }
  process(inputs) {
    if (!this.on) return false;
    const input = inputs[0];
    const a = input && input[0];
    const b = (input && input[1]) || a;
    for (let k = 0; k < 128; k++) {
      this.left[this.size] = a ? a[k] : 0;
      this.right[this.size] = b ? b[k] : 0;
      if (++this.size === 4096) this.flush();
    }
    return true;
  }
}
registerProcessor('pianopath-tap', PianoPathTap);
`;

const tapLoads = new WeakMap<BaseAudioContext, Promise<boolean>>();

/** Load the tap into an audio context (once). Resolves false if it can't be. */
function loadTap(ctx: AudioContext): Promise<boolean> {
  let p = tapLoads.get(ctx);
  if (!p) {
    const url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
    p = ctx.audioWorklet
      .addModule(url)
      .then(() => true)
      .catch(() => false);
    tapLoads.set(ctx, p);
  }
  return p;
}

/** Get the recorder ready ahead of time, so recording starts without a gap (call once sound is allowed). */
export function prepareRecording(): void {
  const g = synth.graph();
  if (g && canMp3()) void loadTap(g.ctx);
}

// ------------------------------------------------------------ the recorder

interface Session {
  /** Stop capturing; resolves with the file (null if nothing usable). */
  finish(): Promise<Blob | null>;
  /** Stop without keeping anything. */
  abort(): void;
  ext: string;
}

/** Record straight to MP3: the tap posts blocks of sound to the encoder in the background. */
function mp3Session(ctx: AudioContext, sources: AudioNode[]): Session {
  const worker = new Worker(new URL('./mp3.worker.ts', import.meta.url), { type: 'module' });
  worker.postMessage({ type: 'start', sampleRate: ctx.sampleRate, kbps: KBPS });
  let node: AudioWorkletNode | null = null;
  let mute: GainNode | null = null;
  let ended: ((ok: boolean) => void) | null = null;
  let stopping = false;
  const disconnect = () => {
    for (const s of sources) {
      try {
        if (node) s.disconnect(node);
      } catch {
        /* already gone */
      }
    }
    node?.disconnect();
    mute?.disconnect();
  };
  const ready = loadTap(ctx).then((ok) => {
    if (!ok || stopping) return ok;
    node = new AudioWorkletNode(ctx, 'pianopath-tap', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      channelCount: 2,
      channelCountMode: 'explicit',
    });
    node.port.onmessage = (e: MessageEvent<{ l?: Float32Array; r?: Float32Array; end?: boolean }>) => {
      const d = e.data;
      if (d.end) {
        ended?.(true);
        return;
      }
      if (d.l && d.r) worker.postMessage({ type: 'data', left: d.l, right: d.r }, [d.l.buffer, d.r.buffer]);
    };
    for (const s of sources) s.connect(node);
    // The tap only runs while connected towards the speakers; it adds nothing to them.
    mute = ctx.createGain();
    mute.gain.value = 0;
    node.connect(mute).connect(ctx.destination);
    return true;
  });
  return {
    ext: 'mp3',
    async finish() {
      stopping = true;
      if (!(await ready) || !node) {
        worker.terminate();
        return null;
      }
      // The tap sends its last block, then says it's done.
      await new Promise<boolean>((resolve) => {
        ended = resolve;
        node!.port.postMessage('stop');
        setTimeout(() => resolve(false), 2000);
      });
      disconnect();
      const blob = await new Promise<Blob | null>((resolve) => {
        worker.onmessage = (e: MessageEvent<{ type: string; blob: Blob }>) =>
          resolve(e.data.type === 'done' ? e.data.blob : null);
        worker.onerror = () => resolve(null);
        worker.postMessage({ type: 'end' });
      });
      worker.terminate();
      return blob;
    },
    abort() {
      stopping = true;
      void ready.then(() => {
        node?.port.postMessage('stop');
        disconnect();
        worker.terminate();
      });
    },
  };
}

/** The browser's own recorder (WebM or similar), for browsers that can't do the MP3 tap. */
function mediaSession(ctx: AudioContext, sources: AudioNode[]): Session | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const dest = ctx.createMediaStreamDestination();
  for (const s of sources) s.connect(dest);
  const type = TYPES.find(([t]) => MediaRecorder.isTypeSupported?.(t));
  const disconnect = () => {
    for (const s of sources) {
      try {
        s.disconnect(dest);
      } catch {
        /* already gone */
      }
    }
  };
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(dest.stream, type ? { mimeType: type[0] } : undefined);
  } catch {
    disconnect();
    return null;
  }
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  rec.start(1000);
  return {
    ext: type?.[1] ?? 'webm',
    finish: () =>
      new Promise((resolve) => {
        rec.onstop = () => {
          disconnect();
          resolve(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
        };
        rec.stop();
      }),
    abort() {
      rec.onstop = disconnect;
      rec.stop();
    },
  };
}

export class Recorder {
  private session: Session | null = null;
  private mic: MediaStreamAudioSourceNode | null = null;
  private startedAt = 0;

  get recording(): boolean {
    return this.session !== null;
  }

  /** Seconds recorded so far. */
  get seconds(): number {
    return this.session ? (performance.now() - this.startedAt) / 1000 : 0;
  }

  /** Start recording. False if sound isn't allowed yet or the browser can't record. */
  start(): boolean {
    if (this.session || !canRecord()) return false;
    const g = synth.graph();
    if (!g) return false;
    const sources: AudioNode[] = [g.out];
    this.mic = micInput.stream ? g.ctx.createMediaStreamSource(micInput.stream) : null;
    if (this.mic) sources.push(this.mic);
    this.session = (canMp3() ? mp3Session(g.ctx, sources) : null) ?? mediaSession(g.ctx, sources);
    if (!this.session) {
      this.mic?.disconnect();
      this.mic = null;
      return false;
    }
    this.startedAt = performance.now();
    return true;
  }

  /** Stop and keep the recording (with this title). Resolves with it, or null if nothing was recorded. */
  async stop(title: string): Promise<Recording | null> {
    const session = this.session;
    if (!session) return null;
    const seconds = this.seconds;
    this.session = null;
    const blob = await session.finish();
    this.mic?.disconnect();
    this.mic = null;
    return blob ? keep(blob, title, seconds, session.ext) : null;
  }

  /** Stop without keeping anything. */
  cancel(): void {
    this.session?.abort();
    this.session = null;
    this.mic?.disconnect();
    this.mic = null;
  }
}

/** "1:05" */
export function formatSeconds(s: number): string {
  const whole = Math.max(0, Math.floor(s));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
