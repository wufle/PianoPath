import { createContext, useContext } from 'react';
import type { SynthSettings } from './audio/useSynth';
import type { MicStatus } from './input/useMic';
import type { MidiState } from './input/useMidi';
import type { NarratorId } from './audio/speech';
import type { Theme } from './themes';

export interface AppSettings {
  showNames: boolean;
  setShowNames: (v: boolean) => void;
  unlockAll: boolean;
  setUnlockAll: (v: boolean) => void;
  micOn: boolean;
  setMicOn: (v: boolean) => void;
  micSensitivity: number;
  setMicSensitivity: (v: number) => void;
  /** Read instructions aloud. */
  speech: boolean;
  setSpeech: (v: boolean) => void;
  /** Fun mode: slang, jokes and streak shout-outs. */
  fun: boolean;
  setFun: (v: boolean) => void;
  /** Which recorded voice reads aloud. */
  narrator: NarratorId;
  setNarrator: (v: NarratorId) => void;
  /** Voice volume, 0–1. */
  voiceVolume: number;
  setVoiceVolume: (v: number) => void;
}

export interface AppContextValue {
  settings: AppSettings;
  sound: SynthSettings;
  midi: MidiState;
  mic: { status: MicStatus; level: number; heard: number | null };
  /** Notes held down right now, from any input. */
  held: ReadonlySet<number>;
  /** Base C for the computer-keyboard rows; screens set it to suit their keyboard. */
  setKeysBase: (midi: number) => void;
  keysBase: number;
  /** The current player's skin. */
  theme: Theme;
  setTheme: (id: string) => void;
  /** True on touch-first devices (no computer-key hints). */
  touch: boolean;
  /** The player playing now; their settings are saved under their own keys. */
  playerId: string | null;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const v = useContext(AppContext);
  if (!v) throw new Error('useApp outside AppContext');
  return v;
}
