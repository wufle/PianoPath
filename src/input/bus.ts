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
  /** Microphone only: how strongly the note was played, 1–127 (velocity stays fixed there). */
  strength?: number;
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

/**
 * Loudness for keys that can't feel how hard they're pressed. Ghost House sets
 * these from its slider while it's open: `keys` for the computer keyboard, and
 * `midi` for a MIDI keyboard that always sends the same velocity (null = use its own).
 */
export const NORMAL_KEYS = 90;
export const touchDial: { keys: number; midi: number | null } = { keys: NORMAL_KEYS, midi: null };

/** Lower this to let the microphone catch quieter notes (1 = the player's own setting). */
export const micTuning = { threshold: 1 };

/** The microphone's sound while it's listening, so recordings can include a real piano. */
export const micInput: { stream: MediaStream | null } = { stream: null };
