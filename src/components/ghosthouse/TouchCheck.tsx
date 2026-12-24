import { useEffect, useRef, useState } from 'react';
import { say } from '../../audio/phrases';
import { speak, stopSpeaking } from '../../audio/speech';
import { bus, micGate, touchDial } from '../../input/bus';
import { useMidiPress } from '../../input/useMidiPress';
import { CHECK_NOTES, readTouch, type TouchProfile } from '../../music/touch';
import { Icon } from '../Icon';
import { MidiHint } from '../MidiHint';
import { GhostPic } from './GhostPic';
import { TOUCH_COLOURS } from './stage';

interface Props {
  kind: 'midi' | 'mic';
  onDone: (p: TouchProfile) => void;
  onBack: () => void;
}

type Step = 'soft' | 'loud' | 'ok' | 'close' | 'flat';

/** Four soft notes, four loud ones: learns this player's own range on this keyboard. */
export function TouchCheck({ kind, onDone, onBack }: Props) {
  const [step, setStep] = useState<Step>('soft');
  const [soft, setSoft] = useState<number[]>([]);
  const [loud, setLoud] = useState<number[]>([]);
  const [profile, setProfile] = useState<TouchProfile | null>(null);
  const lastAt = useRef(0);

  useEffect(() => {
    // Hear the keyboard's own strength, even if it was marked as always the same.
    const was = touchDial.midi;
    touchDial.midi = null;
    return () => {
      touchDial.midi = was;
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    const line = {
      soft: say.ghost.checkSoft,
      loud: say.ghost.checkLoud,
      ok: say.ghost.checkDone,
      close: say.ghost.checkClose,
      flat: '',
    }[step];
    if (line) speak(line);
  }, [step]);

  useEffect(
    () =>
      bus.on((e) => {
        if (e.type !== 'on' || e.source !== kind) return;
        const now = performance.now();
        // A chord, or two keys caught together, is one note.
        if (now - lastAt.current < 90) return;
        lastAt.current = now;
        const v = e.source === 'mic' ? (e.strength ?? e.velocity) : e.velocity;
        if (step === 'soft') setSoft((s) => (s.length < CHECK_NOTES ? [...s, v] : s));
        if (step === 'loud') setLoud((s) => (s.length < CHECK_NOTES ? [...s, v] : s));
      }),
    [kind, step],
  );

  useEffect(() => {
    if (step === 'soft' && soft.length === CHECK_NOTES) {
      // Playing on over the voice is fine for a keyboard, but the microphone would hear it.
      const t = window.setTimeout(() => setStep('loud'), 600);
      return () => clearTimeout(t);
    }
    if (step === 'loud' && loud.length === CHECK_NOTES) {
      const r = readTouch(soft, loud);
      const t = window.setTimeout(() => {
        if (r.type === 'ok') setProfile(r.profile);
        setStep(r.type);
      }, 600);
      return () => clearTimeout(t);
    }
  }, [step, soft, loud]);

  const again = () => {
    micGate.until = 0;
    setSoft([]);
    setLoud([]);
    setStep('soft');
  };
  const pickSlider = () => onDone({ soft: 40, loud: 100, flat: true });
  const go = () => profile && onDone(profile);
  useMidiPress(step === 'ok' ? go : step === 'close' ? again : null, step, 1200);

  const text = {
    soft: {
      h: 'Show me quiet. 4 notes, as soft as you can',
      p: 'Push the key down slowly. If it wakes up, you were too loud. Any keys.',
    },
    loud: { h: 'Now 4 LOUD ones', p: 'Drop the weight of your whole arm into it. Any keys.' },
    ok: { h: 'Got it.', p: 'I know what quiet and loud mean for you now. So does the house.' },
    close: { h: 'Those were basically the same', p: 'Softer on the soft ones. Much bigger on the loud ones.' },
    flat: {
      h: 'This keyboard plays every note at the same volume',
      p: 'Some keyboards have a setting called “touch” that turns this on. Until then, there’s a slider.',
    },
  }[step];

  return (
    <div className="ghosthouse">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onBack}>
          <Icon name="back" size={20} />
          <span>Back</span>
        </button>
        <h1>Your touch</h1>
      </header>
      <main className="touch-check">
        <GhostPic
          size={170}
          alive
          tint={step === 'loud' ? '#D9566B' : '#6FD6B8'}
          mood={
            step === 'soft'
              ? 'sleep'
              : step === 'loud'
                ? loud.length
                  ? 'shock'
                  : 'awake'
                : step === 'ok'
                  ? 'happy'
                  : 'peek'
          }
        />
        <h2 className="prompt">{text.h}</h2>
        <p>{text.p}</p>
        <div className="touch-bars" aria-label={`${soft.length + loud.length} of ${CHECK_NOTES * 2} notes`}>
          {[soft, loud].map((list, g) => (
            <div key={g} className={(g ? step === 'loud' : step === 'soft') ? 'now' : ''}>
              {Array.from({ length: CHECK_NOTES }, (_, i) => (
                <span key={i}>
                  <i
                    style={{
                      height: `${list[i] ? 8 + (list[i]! / 127) * 92 : 0}%`,
                      background: g ? TOUCH_COLOURS.loud : TOUCH_COLOURS.soft,
                    }}
                  />
                </span>
              ))}
              <small>{g ? 'loud' : 'soft'}</small>
            </div>
          ))}
        </div>
        <div className="row center">
          {step === 'ok' && (
            <button className="btn primary big" onClick={go} autoFocus>
              Into the house <Icon name="next" size={18} />
            </button>
          )}
          {(step === 'close' || step === 'flat') && (
            <button className={`btn big${step === 'close' ? ' primary' : ' ghost'}`} onClick={again}>
              <Icon name="restart" size={18} /> Try again
            </button>
          )}
          {step === 'flat' && (
            <button className="btn primary big" onClick={pickSlider}>
              Use the slider
            </button>
          )}
        </div>
        {(step === 'ok' || step === 'close') && <MidiHint />}
      </main>
    </div>
  );
}
