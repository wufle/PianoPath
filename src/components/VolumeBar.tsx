import { useApp } from '../AppContext';
import { say } from '../audio/phrases';
import { speak } from '../audio/speech';
import { synth } from '../audio/synth';
import { PLAYER_VOICES, VOICES, isVoiceId } from '../audio/voices';
import { Icon } from './Icon';

/** Your instrument and its volume, and the voice volume, always at the top of the screen. */
export function VolumeBar() {
  const { sound, settings } = useApp();
  const piano = sound.soundOn ? sound.volume : 0;
  const preview = () => {
    synth.unlock();
    synth.stopScheduled();
    synth.playChord([60, 64, 67], 0.7);
  };

  return (
    <div className="volume-bar" role="group" aria-label="Volume">
      <div className="vol">
        <Icon name="keyboard" size={18} />
        <select
          className="vol-voice"
          value={sound.voice}
          aria-label="Your instrument"
          title="Your instrument"
          onChange={(e) => {
            if (!isVoiceId(e.target.value)) return;
            sound.setVoice(e.target.value);
            if (!sound.soundOn) {
              sound.setSoundOn(true);
              if (sound.volume === 0) sound.setVolume(0.7);
            }
            preview();
          }}
        >
          {PLAYER_VOICES.map((id) => (
            <option key={id} value={id}>
              {VOICES[id].label}
            </option>
          ))}
        </select>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={piano}
          title={`${VOICES[sound.voice].label} volume`}
          aria-label={`${VOICES[sound.voice].label} volume`}
          onChange={(e) => {
            const v = Number(e.target.value);
            sound.setVolume(v);
            sound.setSoundOn(v > 0);
          }}
          onPointerUp={preview}
        />
      </div>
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
