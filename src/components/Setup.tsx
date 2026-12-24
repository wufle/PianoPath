/**
 * First-time check: can you hear the app, is your piano connected, and how to
 * sit. Catches the usual first-session problems (muted sound, MIDI permission)
 * before a lesson starts.
 */
import { useEffect, useState } from 'react';
import { useApp } from '../AppContext';
import { speak, stopSpeaking } from '../audio/speech';
import { synth } from '../audio/synth';
import { bus, type Source } from '../input/bus';
import { MIDDLE_C, noteNameWithOctave } from '../music/notes';
import { Icon, type IconName } from './Icon';
import { InstallApp } from './InstallApp';
import { Keyboard } from './Keyboard';
import { useInstall } from '../install';
import { say } from '../audio/phrases';

type Step = 'sound' | 'input' | 'posture' | 'install';
type Way = 'midi' | 'mic' | 'screen';

const WAYS: { id: Way; icon: IconName; title: string; text: string; sources: Source[] }[] = [
  { id: 'midi', icon: 'keyboard', title: 'Digital keyboard', text: 'Plugged in with a USB cable', sources: ['midi'] },
  { id: 'mic', icon: 'mic', title: 'Real piano', text: 'The app listens with the microphone', sources: ['mic'] },
  {
    id: 'screen',
    icon: 'note',
    title: 'On this screen',
    text: 'Tap the keys, or use the computer keyboard',
    sources: ['screen', 'keys'],
  },
];

export function Setup({ onDone }: { onDone: () => void }) {
  const { midi, mic, settings, sound } = useApp();
  const [step, setStep] = useState<Step>('sound');
  // Offer a desktop icon, unless PianoPath is already open as an installed app.
  const offerInstall = !useInstall().isApp;
  const [heard, setHeard] = useState<'yes' | 'no' | null>(null);
  const [way, setWay] = useState<Way | null>(null);
  const [gotNote, setGotNote] = useState<number | null>(null);
  // Show troubleshooting tips if no note arrives soon after choosing a keyboard.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (way !== 'midi' || gotNote !== null) return;
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, [way, gotNote]);

  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => {
    if (step === 'sound') speak(say.setup.sound);
    if (step === 'input') speak(say.setup.input);
    if (step === 'posture') speak(say.setup.posture);
  }, [step]);

  // Listen for a note from the chosen way of playing.
  useEffect(() => {
    if (!way) return;
    const sources = WAYS.find((w) => w.id === way)!.sources;
    return bus.on((e) => {
      if (e.type === 'on' && sources.includes(e.source)) {
        setGotNote((prev) => {
          if (prev === null) speak(say.setup.itWorks);
          return e.midi;
        });
      }
    });
  }, [way]);

  const pickWay = (w: Way) => {
    setWay(w);
    setGotNote(null);
    settings.setMicOn(w === 'mic');
    if (w === 'mic')
      sound.setSoundOn(false); // the piano makes its own sound
    else if (!sound.soundOn) sound.switchSound(true);
    speak(w === 'midi' ? say.setup.pressAny : w === 'mic' ? say.setup.playC : say.setup.tapAny);
  };

  const playTest = () => {
    synth.unlock();
    if (!sound.soundOn) sound.switchSound(true);
    setTimeout(() => synth.playChord([60, 64, 67, 72], 1.4), 60);
  };

  const steps: Step[] = offerInstall ? ['sound', 'input', 'posture', 'install'] : ['sound', 'input', 'posture'];

  return (
    <div className="setup">
      <div className="setup-steps">
        {steps.map((s) => (
          <span key={s} className={steps.indexOf(s) <= steps.indexOf(step) ? 'on' : ''} />
        ))}
      </div>

      {step === 'sound' && (
        <>
          <h1>Can you hear this?</h1>
          <p className="lead">Turn your volume up, then press the button.</p>
          <button className="tap-pad" onClick={playTest} style={{ margin: '0 auto' }}>
            <Icon name="sound" size={40} />
            Play a sound
          </button>
          <div className="row center" style={{ marginTop: 24 }}>
            <button className="btn ghost big" onClick={() => setHeard('no')}>
              I can't hear it
            </button>
            <button className="btn primary big" onClick={() => setStep('input')}>
              <Icon name="check" size={18} /> I heard it!
            </button>
          </div>
          {heard === 'no' && (
            <div className="check-box">
              <strong>Things to try</strong>
              <ul className="tips">
                <li>Turn up the volume on this device.</li>
                <li>On an iPhone or iPad, flip the silent switch off (no orange showing).</li>
                <li>Check headphones or Bluetooth speakers aren&rsquo;t connected somewhere else.</li>
                <li>Tap the page once, then press the button again (browsers need a tap first).</li>
              </ul>
            </div>
          )}
        </>
      )}

      {step === 'input' && (
        <>
          <h1>How will you play?</h1>
          <p className="lead">Choose one. You can change this later in Settings.</p>
          <div className="choices">
            {WAYS.map((w) => (
              <button key={w.id} className={`choice${way === w.id ? ' on' : ''}`} onClick={() => pickWay(w.id)}>
                <Icon name={w.icon} size={32} />
                <strong>{w.title}</strong>
                <small>{w.text}</small>
              </button>
            ))}
          </div>

          {way && (
            <div className="check-box">
              {gotNote !== null ? (
                <p className="ok">
                  <Icon name="check" size={20} /> It works! You played {noteNameWithOctave(gotNote)}.
                </p>
              ) : way === 'midi' ? (
                midi.status === 'unsupported' ? (
                  <p>
                    This browser can&rsquo;t read keyboards. Use <strong>Chrome or Edge</strong> on a computer, or
                    choose &ldquo;Real piano&rdquo; to use the microphone.
                  </p>
                ) : midi.status === 'denied' ? (
                  <p>
                    The browser blocked keyboard access. Click the icon at the left of the address bar, allow{' '}
                    <strong>MIDI devices</strong>, then reload the page.
                  </p>
                ) : midi.devices.length === 0 ? (
                  <p>Plug your keyboard in with a USB cable and switch it on. It will show up here straight away.</p>
                ) : (
                  <>
                    <p>
                      Found{' '}
                      {midi.devices.map((d, i) => (
                        <span key={i}>
                          {i > 0 && (i === midi.devices.length - 1 ? ' and ' : ', ')}
                          <strong>{d}</strong>
                        </span>
                      ))}
                      . Press any key on your piano.
                    </p>
                    {slow && (
                      <>
                        <strong>No notes yet? Things to try</strong>
                        <ul className="tips">
                          <li>
                            If the piano goes through a sound box (like a Roland or Focusrite), use a MIDI cable from
                            the piano&rsquo;s <strong>MIDI OUT</strong> to the box&rsquo;s <strong>MIDI IN</strong>.
                            Audio cables carry sound only.
                          </li>
                          <li>If your piano has a USB port, plug it straight into the computer instead.</li>
                          <li>Close other music programs. On Windows they can lock the keyboard, then reload.</li>
                          <li>Check the piano&rsquo;s settings in case MIDI out is turned off.</li>
                        </ul>
                      </>
                    )}
                  </>
                )
              ) : way === 'mic' ? (
                mic.status === 'error' ? (
                  <p>The microphone is blocked. Allow it in the browser&rsquo;s site settings, then try again.</p>
                ) : (
                  <p>
                    Play <strong>middle C</strong> on your piano, nice and clearly.
                    {mic.heard !== null && ` (Hearing ${noteNameWithOctave(mic.heard)}…)`}
                  </p>
                )
              ) : (
                <>
                  <p>Tap any key.</p>
                  <Keyboard low={MIDDLE_C} high={MIDDLE_C + 16} names className="card-kb" />
                </>
              )}
            </div>
          )}

          <div className="row center">
            <button className="btn ghost big" onClick={() => setStep('sound')}>
              <Icon name="back" size={18} /> Back
            </button>
            <button className="btn primary big" onClick={() => setStep('posture')} disabled={gotNote === null}>
              Next <Icon name="next" size={18} />
            </button>
          </div>
          {way && gotNote === null && (
            <button className="link" style={{ marginTop: 14 }} onClick={() => setStep('posture')}>
              Skip this for now
            </button>
          )}
        </>
      )}

      {step === 'posture' && (
        <>
          <h1>Sit like a pianist</h1>
          <p className="lead">Good habits from the start make playing easier.</p>
          <div className="check-box">
            <ul className="tips">
              <li>Sit tall on the front half of the seat, facing middle C.</li>
              <li>Elbows about level with the keys. Use a cushion if you&rsquo;re too low.</li>
              <li>Feet flat on the floor, or on a box or a pile of books.</li>
              <li>Round fingers, like holding a bubble. Play with the tips.</li>
              <li>Relaxed shoulders. Short practice every day beats one long one.</li>
            </ul>
          </div>
          <div className="row center">
            <button className="btn ghost big" onClick={() => setStep('input')}>
              <Icon name="back" size={18} /> Back
            </button>
            {offerInstall ? (
              <button className="btn primary big" onClick={() => setStep('install')} autoFocus>
                Next <Icon name="next" size={18} />
              </button>
            ) : (
              <button className="btn primary big" onClick={onDone} autoFocus>
                Start learning <Icon name="next" size={18} />
              </button>
            )}
          </div>
        </>
      )}

      {step === 'install' && (
        <>
          <h1>Start from the desktop</h1>
          <p className="lead">Add PianoPath to this computer, so it opens from its own icon like other apps.</p>
          <div className="check-box">
            <InstallApp />
          </div>
          <div className="row center">
            <button className="btn ghost big" onClick={() => setStep('posture')}>
              <Icon name="back" size={18} /> Back
            </button>
            <button className="btn primary big" onClick={onDone}>
              Start learning <Icon name="next" size={18} />
            </button>
          </div>
          <p className="muted" style={{ marginTop: 14 }}>
            Not now? Just start. You can do this later in Settings.
          </p>
        </>
      )}
    </div>
  );
}
