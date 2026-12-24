import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../AppContext';
import { NORMAL_KEYS, bus, micTuning, touchDial, type NoteEvent } from '../../input/bus';
import {
  DEFAULT_TOUCH,
  DIAL_TOUCH,
  dialStrength,
  isTouchProfiles,
  touchLevel,
  type TouchProfile,
  type TouchProfiles,
  type TouchSource,
} from '../../music/touch';
import { usePlayerState } from '../../usePlayerState';

/** Presses of the up and down arrows from softest to loudest. */
const DIAL_STEPS = 6;

/**
 * Turns every way of playing into a loudness from 0 to 1. MIDI keyboards and
 * the microphone use the player's own range from the touch check; on-screen
 * keys go by where they're pressed; computer keys (and MIDI keyboards that
 * can't feel) use a slider worked with the up and down arrows.
 */
export function useTouch() {
  const { midi, mic, touch } = useApp();
  const [profiles, setProfiles] = usePlayerState<TouchProfiles>('ghostTouch', {}, isTouchProfiles);
  const [dial, setDial] = useState(0);
  /** The way they played last; until then, the best guess. */
  const [played, setPlayed] = useState<TouchSource | null>(null);
  const guess: TouchSource = midi.devices.length > 0 ? 'midi' : mic.status === 'on' ? 'mic' : touch ? 'screen' : 'keys';
  const source = played ?? guess;
  const flat = !!profiles.midi?.flat;
  const usesDial = source === 'keys' || (source === 'midi' && flat);

  useEffect(() => bus.on((e) => e.type === 'on' && setPlayed(e.source)), []);
  // A keyboard plugged in halfway through takes over.
  const devices = midi.devices.length;
  useEffect(() => setPlayed(null), [devices, mic.status]);

  // Soft notes have to be heard, so the microphone listens harder here.
  useEffect(() => {
    micTuning.threshold = 0.3;
    return () => {
      micTuning.threshold = 1;
      touchDial.keys = NORMAL_KEYS;
      touchDial.midi = null;
    };
  }, []);
  useEffect(() => {
    touchDial.keys = dialStrength(dial);
    touchDial.midi = flat ? dialStrength(dial) : null;
  }, [dial, flat]);

  useEffect(() => {
    if (!usesDial) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const by = (e.key === 'ArrowUp' ? 1 : -1) / DIAL_STEPS;
      setDial((d) => Math.max(0, Math.min(1, Math.round((d + by) * DIAL_STEPS) / DIAL_STEPS)));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [usesDial]);

  const ref = useRef(profiles);
  ref.current = profiles;
  const levelOf = useCallback((e: NoteEvent): number => {
    if (e.source === 'midi') {
      const p = ref.current.midi;
      return touchLevel(e.velocity, p?.flat ? DIAL_TOUCH : (p ?? DEFAULT_TOUCH));
    }
    if (e.source === 'mic') return touchLevel(e.strength ?? e.velocity, ref.current.mic ?? DEFAULT_TOUCH);
    return touchLevel(e.velocity, DIAL_TOUCH);
  }, []);

  const saveProfile = useCallback(
    (kind: 'midi' | 'mic', p: TouchProfile) => setProfiles((all) => ({ ...all, [kind]: p })),
    [setProfiles],
  );

  return {
    source,
    /** This way of playing feels loudness, but hasn't learned the player's range yet. */
    needsCheck: (source === 'midi' || source === 'mic') && !profiles[source],
    usesDial,
    flat: source === 'midi' && flat,
    dial,
    setDial,
    levelOf,
    saveProfile,
  };
}

export type Touch = ReturnType<typeof useTouch>;
