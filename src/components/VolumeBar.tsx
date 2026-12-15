import { useApp } from '../AppContext';
import { say } from '../audio/phrases';
import { speak } from '../audio/speech';
import { synth } from '../audio/synth';
import { Icon } from './Icon';

/** Piano and voice volume, always at the top of the screen. */
export function VolumeBar() {
  const { sound, settings } = useApp();
  const piano = sound.soundOn ? sound.volume : 0;

  return (
    <div className="volume-bar" role="group" aria-label="Volume">
      <label className="vol" title="Piano volume">
        <Icon name="keyboard" size={18} />
        <span>Piano</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={piano}
          aria-label="Piano volume"
          onChange={(e) => {
            const v = Number(e.target.value);
            sound.setVolume(v);
            sound.setSoundOn(v > 0);
          }}
          onPointerUp={() => {
            synth.unlock();
            synth.stopScheduled();
            synth.playChord([60, 64, 67], 0.7);
          }}
        />
      </label>
      <label className="vol" title="Voice volume">
        <Icon name="sound" size={18} />
        <span>Voice</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.speech ? settings.voiceVolume : 0}
          aria-label="Voice volume"
          onChange={(e) => {
            const v = Number(e.target.value);
            settings.setVoiceVolume(v);
            settings.setSpeech(v > 0);
          }}
          onPointerUp={() => speak(say.voiceTest)}
        />
      </label>
    </div>
  );
}
