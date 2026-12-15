import { useCallback, useEffect, useState, type SetStateAction } from 'react';
import { markChanged } from './saveSync';

/**
 * Where a player's own setting is stored. Every player keeps their own copy of
 * every setting, and because the key starts with `pianopath.` it is mirrored to
 * the save file too (see saveSync.ts). With no player picked yet, the shared
 * key is used.
 */
export function playerKey(playerId: string | null, name: string): string {
  return playerId ? `pianopath.player.${playerId}.${name}` : `pianopath.${name}`;
}

/** Read a stored value, trying `fallbackKey` (an older, shared copy) when `key` has nothing valid. */
export function readStored<T>(key: string, initial: T, isValid: (v: unknown) => v is T, fallbackKey?: string): T {
  for (const k of fallbackKey && fallbackKey !== key ? [key, fallbackKey] : [key]) {
    try {
      const raw = localStorage.getItem(k);
      if (raw === null) continue;
      const parsed: unknown = JSON.parse(raw);
      if (isValid(parsed)) return parsed;
    } catch {
      /* ignore */
    }
  }
  return initial;
}

/** Remove every setting a player had (when the player is deleted). */
export function forgetPlayer(playerId: string): void {
  try {
    const prefix = playerKey(playerId, '');
    const doomed: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(prefix)) doomed.push(k);
    }
    doomed.forEach((k) => localStorage.removeItem(k));
    if (doomed.length) markChanged();
  } catch {
    /* ignore */
  }
}

/**
 * useState backed by localStorage. Falls back silently if storage is unavailable.
 * When `key` changes (another player is picked) the value is read again from the new key.
 */
export function usePersistentState<T>(key: string, initial: T, isValid: (v: unknown) => v is T, fallbackKey?: string) {
  const [state, setState] = useState(() => ({ key, value: readStored(key, initial, isValid, fallbackKey) }));
  let current = state;
  if (state.key !== key) {
    current = { key, value: readStored(key, initial, isValid, fallbackKey) };
    setState(current);
  }

  const setValue = useCallback(
    (v: SetStateAction<T>) =>
      setState((s) => ({ key: s.key, value: typeof v === 'function' ? (v as (prev: T) => T)(s.value) : v })),
    [],
  );

  useEffect(() => {
    try {
      const raw = JSON.stringify(current.value);
      if (localStorage.getItem(current.key) === raw) return;
      localStorage.setItem(current.key, raw);
      markChanged();
    } catch {
      /* ignore */
    }
  }, [current.key, current.value]);

  return [current.value, setValue] as const;
}

/**
 * A setting that belongs to one player. The first time a player opens the app
 * after this change, they start from the old shared value (`pianopath.<name>`).
 */
export function usePlayerSetting<T>(
  playerId: string | null,
  name: string,
  initial: T,
  isValid: (v: unknown) => v is T,
) {
  return usePersistentState(playerKey(playerId, name), initial, isValid, `pianopath.${name}`);
}
