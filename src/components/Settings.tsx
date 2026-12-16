import { useApp } from '../AppContext';
import type { VoiceId } from '../audio/voices';
import { VOICES } from '../audio/voices';
import { noteNameWithOctave } from '../music/notes';
import { THEMES } from '../themes';
import { say } from '../audio/phrases';
import { NARRATORS, speak } from '../audio/speech';
import { HAND_COLOURS } from './waterfall';
import { Icon } from './Icon';

const VOICE_CHOICES: VoiceId[] = ['piano', 'epiano', 'bells', 'organ', 'pluck'];

export function Settings({
  onBack,
  onSetup,
  onSoundCheck,
  onFollowTest,
}: {
  onBack: () => void;
  onSetup: () => void;
  onSoundCheck: () => void;
  onFollowTest: () => void;
}) {
  const { settings, sound, midi, mic, theme, setTheme } = useApp();

  const midiText =
    midi.status === 'unsupported'
      ? 'This browser can’t read MIDI keyboards. Use Chrome or Edge on a computer, or try the microphone below.'
      : midi.status === 'denied'
        ? 'MIDI access was blocked. Allow it in the browser’s site settings and reload.'
        : midi.status === 'requesting'
          ? 'Asking the browser for MIDI access…'
          : midi.devices.length === 0
            ? 'No keyboard found. Plug one in with USB. It will appear here straight away.'
            : `Connected: ${midi.devices.join(', ')}`;

  return (
    <div className="settings">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onBack}>
          <Icon name="back" size={20} />
          <span>Back</span>
        </button>
        <h1>Settings</h1>
      </header>

      <section>
        <h2>
          <Icon name="star" size={22} /> Skin
        </h2>
        <p className="muted">Pick how PianoPath looks. Each player keeps their own.</p>
        <div className="skins">
          {THEMES.map((t) => (
            <button
              key={t.id}
              className={`skin${t.id === theme.id ? ' on' : ''}`}
              onClick={() => setTheme(t.id)}
              aria-pressed={t.id === theme.id}
              style={{ background: t.vars.paper, color: t.vars.ink }}
            >
              <span
                className="skin-stage"
                style={{
                  background: `${t.vars['stage-pattern']}, linear-gradient(${t.vars['stage-top']}, ${t.vars.stage})`,
                }}
              >
                <i style={{ background: HAND_COLOURS.L, left: '18%', height: '46%', bottom: 0 }} />
                <i style={{ background: HAND_COLOURS.R, left: '48%', height: '30%', bottom: '38%' }} />
                <i style={{ background: HAND_COLOURS.R, left: '70%', height: '38%', bottom: 0 }} />
              </span>
              <span className="skin-row">
                {t.units.slice(0, 4).map((c) => (
                  <b key={c} style={{ background: c }} />
                ))}
                <em style={{ background: t.vars.primary }} />
              </span>
              <span className="skin-name">
                {t.name}
                {t.id === theme.id && <Icon name="check" size={16} />}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>
          <Icon name="keyboard" size={22} /> Digital keyboard
        </h2>
        <p className={midi.devices.length ? 'ok' : ''}>{midiText}</p>
        <p className="muted">
          Most digital pianos and keyboards with a USB port work. This is the most accurate way to play along.
        </p>
      </section>

      <section>
        <h2>
          <Icon name="mic" size={22} /> Acoustic piano
        </h2>
        <label className="chk">
          <input type="checkbox" checked={settings.micOn} onChange={(e) => settings.setMicOn(e.target.checked)} />
          Listen to my piano through the microphone
        </label>
        <p className="muted">
          For pianos without a USB port. Hears one note at a time, so it works for melodies but not chords. Turn the
          app&rsquo;s own sound off below if your piano is close to the speakers.
        </p>
        {settings.micOn && (
          <div className="mic-panel">
            {mic.status === 'error' && (
              <p className="bad">Couldn&rsquo;t use the microphone. Check the browser&rsquo;s permission.</p>
            )}
            {mic.status === 'starting' && <p>Starting microphone…</p>}
            {mic.status === 'on' && (
              <>
                <div className="meter" aria-label="Microphone level">
                  <span style={{ width: `${Math.min(100, mic.level * 600)}%` }} />
                </div>
                <p>
                  Heard: <strong>{mic.heard !== null ? noteNameWithOctave(mic.heard) : '—'}</strong> &nbsp;
                  <span className="muted">Play a note to test.</span>
                </p>
              </>
            )}
            <label className="slider">
              Sensitivity
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.micSensitivity}
                onChange={(e) => settings.setMicSensitivity(Number(e.target.value))}
              />
            </label>
          </div>
        )}
      </section>

      <section>
        <h2>
          <Icon name="keyboard" size={22} /> Computer keyboard
        </h2>
        <p className="muted">
          No piano handy? The bottom row of letters <kbd>Z X C V B N M</kbd> plays the white keys from C, with{' '}
          <kbd>S D G H J</kbd> for the black keys. The top row <kbd>Q W E R T Y U</kbd> plays the next octave up.
          Letters appear on the on-screen keys when no MIDI keyboard is connected. You can also tap or click the keys.
        </p>
      </section>

      <section>
        <h2>
          <Icon name="sound" size={22} /> Sound
        </h2>
        <label className="chk">
          <input type="checkbox" checked={sound.soundOn} onChange={(e) => sound.setSoundOn(e.target.checked)} />
          Play sound from this device
        </label>
        <p className="muted">Turn off if your keyboard has its own speakers and you hear notes twice.</p>
        <label className="slider">
          Volume
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={sound.volume}
            onChange={(e) => sound.setVolume(Number(e.target.value))}
          />
        </label>
        <div className="voices">
          {VOICE_CHOICES.map((id) => (
            <button key={id} className={`chip${sound.voice === id ? ' on' : ''}`} onClick={() => sound.setVoice(id)}>
              {VOICES[id].label}
            </button>
          ))}
        </div>
        <p className="muted credit">Grand piano recordings: Salamander Grand Piano by Alexander Holm (CC-BY 3.0).</p>
        <p className="muted credit">
          Jam band recordings: Rhodes from jRhodes3d by Jeff Learman (CC-BY 4.0); drums from Virtuosity Drums by
          Versilian Studios and Karoryfer Samples; bass, guitars and double bass by Karoryfer Samples and D. Smolken;
          strings from VSCO 2 by Versilian Studios (all free to use, CC0).
        </p>
        <p className="muted credit">
          New jam band (sound check): Wurlitzer electric piano by Greg Sullivan (CC-BY 3.0); percussion, upright piano,
          mallets and harmonica from VCSL, strings and brass from VSCO 2, by Versilian Studios; guitars, basses, brushes
          and saxophone by Karoryfer Samples; body percussion and sung voices from the SFZ Instruments project (all
          CC0).
        </p>
        <p className="muted credit">
          Jam background places: recordings from freesound.org by felix.blume, domasmo, huubjeroen, Noted451, Duophonic,
          Breviceps, nervousneal, misjoc, jessepash, benfree and FoolBoyMedia (all CC0).
        </p>
      </section>

      <section>
        <h2>
          <Icon name="user" size={22} /> For grown-ups
        </h2>
        <p>
          <button className="btn small ghost" onClick={onSoundCheck}>
            <Icon name="sound" size={16} /> Band sound check
          </button>{' '}
          <span className="muted">Listen to the new jam band instruments and mark the ones to keep.</span>
        </p>
        <p>
          <button className="btn small ghost" onClick={onFollowTest}>
            <Icon name="ear" size={16} /> Band follow test
          </button>{' '}
          <span className="muted">Try the new band following whatever you play.</span>
        </p>
        <label className="chk">
          <input type="checkbox" checked={settings.fun} onChange={(e) => settings.setFun(e.target.checked)} />
          Fun mode: slang, jokes and streak shout-outs (turn off for plain wording)
        </label>
        <label className="chk">
          <input
            type="checkbox"
            checked={settings.showNames}
            onChange={(e) => settings.setShowNames(e.target.checked)}
          />
          Show note names on keys and notes (can be turned off in each song)
        </label>
        <label className="chk">
          <input type="checkbox" checked={settings.speech} onChange={(e) => settings.setSpeech(e.target.checked)} />
          Read instructions aloud (for children who are still learning to read)
        </label>
        <div className="voices narrators" role="group" aria-label="Reading voice">
          {NARRATORS.map((n) => (
            <button
              key={n.id}
              className={`chip${settings.narrator === n.id ? ' on' : ''}`}
              onClick={() => {
                settings.setNarrator(n.id);
                settings.setSpeech(true);
                // Give the new voice a moment to load its list, then say hello.
                setTimeout(() => speak(say.voiceTest), 250);
              }}
              title={n.desc}
            >
              {n.name} <small>· {n.desc}</small>
            </button>
          ))}
        </div>
        <label className="chk">
          <input
            type="checkbox"
            checked={settings.unlockAll}
            onChange={(e) => settings.setUnlockAll(e.target.checked)}
          />
          Unlock all lessons
        </label>
        <p className="muted">Progress is saved in this browser on this device.</p>
        <button className="btn ghost small" onClick={onSetup}>
          <Icon name="restart" size={16} /> Run the setup check again
        </button>
      </section>
    </div>
  );
}
