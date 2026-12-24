/**
 * Reads instructions aloud so children who can't read yet can follow along.
 *
 * Phrases recorded ahead of time with a natural voice (public/voice/) are
 * played as audio clips. Anything else, such as titles of imported songs,
 * uses the best voice the device has.
 */
import { micGate } from '../input/bus';
import { phraseKey, spoken } from './phrases';
import { synth } from './synth';

let enabled = true;
let volume = 0.8;
let deviceVoice: SpeechSynthesisVoice | null = null;
/** Recorded voices, each in public/voice/<id>/. */
export const NARRATORS = [
  { id: 'heart', name: 'Heart', desc: 'Warm and friendly' },
  { id: 'bella', name: 'Bella', desc: 'Bright and lively' },
  { id: 'nicole', name: 'Nicole', desc: 'Soft and calm' },
  { id: 'mc', name: 'MC Keys', desc: 'Hype rapper' },
] as const;
export type NarratorId = (typeof NARRATORS)[number]['id'];
export const isNarrator = (v: unknown): v is NarratorId => NARRATORS.some((n) => n.id === v);

let narrator: NarratorId = 'heart';
let recorded: Set<string> | null = null;
/** Resolves once the current voice's list has arrived (or turned out to be missing). */
let listed: Promise<unknown> = Promise.resolve();
const clips = new Map<string, Promise<AudioBuffer | null>>();
let stopClip: (() => void) | null = null;
/** Increases with every new phrase, so a slow-loading clip doesn't talk over a newer one. */
let generation = 0;
/** The microphone pause this voice asked for, so it can be given back when the voice is cut off. */
let gate = 0;

/** Keep the microphone from hearing the voice as piano notes. */
function pauseMic(ms: number): void {
  gate = performance.now() + ms;
  micGate.until = Math.max(micGate.until, gate);
}

/** The voice has gone quiet: listen again, unless something else asked for a longer pause. */
function releaseMic(): void {
  if (gate && micGate.until === gate) micGate.until = performance.now() + 250;
  gate = 0;
}

const base = () => `${import.meta.env.BASE_URL}voice/${narrator}/`;
const hasSynthVoice = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Load the list of phrases the current voice has recordings for. */
function loadManifest(): void {
  if (typeof fetch === 'undefined') {
    recorded = new Set();
    return;
  }
  const forVoice = narrator;
  recorded = null;
  listed = fetch(`${base()}manifest.json`)
    .then((r) => (r.ok ? r.json() : []))
    .then((keys: unknown) => {
      if (forVoice === narrator) recorded = new Set(Array.isArray(keys) ? (keys as string[]) : []);
    })
    .catch(() => forVoice === narrator && (recorded = new Set()));
}
loadManifest();

/** Switch the recorded voice. */
export function setNarrator(id: NarratorId): void {
  if (id === narrator) return;
  narrator = id;
  clips.clear();
  loadManifest();
}

/** The most natural-sounding English voice on this device (used only as a fallback). */
function chooseDeviceVoice(): SpeechSynthesisVoice | null {
  if (!hasSynthVoice()) return null;
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
  const rank = (v: SpeechSynthesisVoice) => {
    const n = v.name.toLowerCase();
    if (n.includes('natural') || n.includes('neural')) return 0; // Edge's online voices
    if (n.includes('premium') || n.includes('enhanced')) return 1; // Apple's better voices
    if (n.includes('google')) return 2;
    if (['samantha', 'ava', 'karen', 'daniel', 'serena'].some((x) => n.includes(x))) return 3;
    return 9; // e.g. Microsoft David/Zira: the robotic ones
  };
  return [...voices].sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

if (hasSynthVoice()) {
  deviceVoice = chooseDeviceVoice();
  speechSynthesis.addEventListener?.('voiceschanged', () => (deviceVoice = chooseDeviceVoice()));
}

export function setSpeechEnabled(v: boolean): void {
  enabled = v;
  if (!v) stopSpeaking();
}

/** Voice volume, 0–1 (separate from the piano). */
export function setVoiceVolume(v: number): void {
  volume = v;
}

function loadClip(key: string): Promise<AudioBuffer | null> {
  let p = clips.get(key);
  if (!p) {
    p = fetch(`${base()}${key}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then((data) => synth.decode(data))
      .catch(() => null);
    clips.set(key, p);
  }
  return p;
}

function speakWithDevice(text: string, mine: number, onEnd?: () => void): void {
  if (!hasSynthVoice()) return onEnd?.();
  const u = new SpeechSynthesisUtterance(text);
  if (deviceVoice) u.voice = deviceVoice;
  u.rate = 0.95;
  u.pitch = 1.05;
  u.volume = volume;
  pauseMic(text.length * 80 + 800);
  u.onend = u.onerror = () => {
    if (mine !== generation) return; // cut off by something newer, which has its own pause
    releaseMic();
    onEnd?.();
  };
  speechSynthesis.speak(u);
}

/** Say one line (recorded clip if there is one), then call onEnd. */
function sayOne(text: string, mine: number, onEnd?: () => void): void {
  if (!recorded) {
    // The very first words can come before the list of recordings: wait, rather than use the robot voice.
    void listed.then(() => mine === generation && sayOne(text, mine, onEnd));
    return;
  }
  const words = spoken(text);
  const key = phraseKey(text);
  if (recorded.has(key)) {
    synth.unlock();
    void loadClip(key).then((buf) => {
      if (mine !== generation) return; // something newer is being said
      if (!buf) return speakWithDevice(words, mine, onEnd);
      pauseMic(buf.duration * 1000 + 300);
      stopClip = synth.playVoice(buf, volume, onEnd);
    });
  } else speakWithDevice(words, mine, onEnd);
}

/** Say something, cutting off whatever was being said before. */
export function speak(text: string): void {
  if (!enabled || !text.trim()) return;
  stopSpeaking();
  sayOne(text, generation);
}

/** Say several lines in a row with a pause between (e.g. a joke and its punchline). */
export function speakLines(lines: string[], pauseMs = 900): void {
  if (!enabled) return;
  stopSpeaking();
  const mine = generation;
  const next = (i: number) => {
    if (i >= lines.length || mine !== generation) return;
    sayOne(lines[i]!, mine, () => window.setTimeout(() => next(i + 1), pauseMs));
  };
  next(0);
}

/** Load recordings for phrases that are about to be said (e.g. the next card). */
export function prepare(texts: string[]): void {
  for (const t of texts) {
    const key = phraseKey(t);
    if (recorded?.has(key)) void loadClip(key);
  }
}

export function stopSpeaking(): void {
  generation++;
  stopClip?.();
  stopClip = null;
  releaseMic();
  if (hasSynthVoice()) speechSynthesis.cancel();
}
