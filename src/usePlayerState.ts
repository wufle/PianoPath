import { useApp } from './AppContext';
import { usePlayerSetting } from './usePersistentState';

/** A setting saved for the current player (and mirrored to the save file). */
export function usePlayerState<T>(name: string, initial: T, isValid: (v: unknown) => v is T) {
  return usePlayerSetting(useApp().playerId, name, initial, isValid);
}
