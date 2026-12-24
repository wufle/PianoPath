import { useEffect, useState } from 'react';
import { usePlayerSetting } from '../usePersistentState';
import { synth } from './synth';
import { isVoiceId, type VoiceId } from './voices';

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isVolume = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1;

/**
 * Sound settings plus the browser's autoplay state. Audio unlocks on the
 * first click, tap or key press anywhere on the page.
 */
export function useSynth(playerId: string | null) {
  const [soundOn, setSoundOn] = usePlayerSetting(playerId, 'sound', true, isBool);
  const [volume, setVolume] = usePlayerSetting(playerId, 'volume', 0.8, isVolume);
  const [voice, setVoiceState] = usePlayerSetting<VoiceId>(playerId, 'voice', 'piano', isVoiceId);
  const [suspended, setSuspended] = useState(synth.suspended);

  /** The on/off switch. The slider at the top turns sound off by going to 0, so coming back needs a volume. */
  const switchSound = (on: boolean) => {
    setSoundOn(on);
    if (on) setVolume((v) => (v === 0 ? 0.7 : v));
  };

  useEffect(() => synth.setVoice(voice), [voice]);
  useEffect(() => synth.setVolume(soundOn ? volume : 0), [volume, soundOn]);
  useEffect(() => synth.onStateChange(() => setSuspended(synth.suspended)), []);

  const setVoice = (id: VoiceId) => {
    setVoiceState(id);
    synth.setVoice(id);
    synth.unlock();
    synth.stopScheduled();
    synth.playChord([60, 64, 67], 0.8);
  };

  useEffect(() => {
    const unlock = () => {
      synth.unlock();
      setSuspended(synth.suspended);
    };
    // iPhones and iPads only allow audio from some gestures, so listen to all of them.
    const events = ['pointerdown', 'touchend', 'click', 'keydown'] as const;
    events.forEach((e) => window.addEventListener(e, unlock, true));
    return () => events.forEach((e) => window.removeEventListener(e, unlock, true));
  }, []);

  return { soundOn, setSoundOn, switchSound, volume, setVolume, voice, setVoice, suspended };
}

export type SynthSettings = ReturnType<typeof useSynth>;
