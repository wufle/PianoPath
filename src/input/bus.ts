/**
 * Every way of playing (MIDI keyboard, on-screen keys, computer keys,
 * microphone) sends note events here; screens subscribe to what they need.
 */
export type Source = 'midi' | 'screen' | 'keys' | 'mic';

export interface NoteEvent {
  type: 'on' | 'off';
  midi: number;
  velocity: number;
  source: Source;
}

type Listener = (e: NoteEvent) => void;
const listeners = new Set<Listener>();

export const bus = {
  on(fn: Listener): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  emit(e: NoteEvent): void {
    listeners.forEach((fn) => fn(e));
  },
};

/**
 * Notes the app itself is playing out loud, so the microphone doesn't mistake
 * them for the player. Maps MIDI note → time (performance.now) it stops sounding.
 */
export const appSounding = new Map<number, number>();

export function markAppSounding(midi: number, seconds: number): void {
  appSounding.set(midi, performance.now() + seconds * 1000 + 400);
}

/** Presses of the MIDI keyboard's extra buttons (pads, transport buttons), not notes. */
const buttonListeners = new Set<() => void>();
export const midiButtons = {
  on(fn: () => void): () => void {
    buttonListeners.add(fn);
    return () => buttonListeners.delete(fn);
  },
  emit(): void {
    buttonListeners.forEach((fn) => fn());
  },
};

/** Pause all microphone input until this time (e.g. during "Listen"). */
export const micGate = { until: 0 };

/** The microphone's sound while it's listening, so recordings can include a real piano. */
export const micInput: { stream: MediaStream | null } = { stream: null };
