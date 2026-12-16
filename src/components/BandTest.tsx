import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import { INSTRUMENTS, getInstrument } from '../audio/jam/instruments';
import {
  DEFAULT_BAND,
  JamBand,
  MAX_TEMPO,
  MIN_TEMPO,
  isBandSettings,
  soundOf,
  tempoOf,
  type BandSettings,
  type BandSnapshot,
} from '../audio/jam/jamBand';
import { liveGainFor } from '../audio/band';
import { synth } from '../audio/synth';
import { bus } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import { PARTS, PLAY_STYLES, STYLES, getStyle, type Part } from '../music/band/styles';
import { usePersistentState } from '../usePersistentState';
import { useWindowWidth } from '../useWindowWidth';
import { Icon, type IconName } from './Icon';
import { Keyboard, type KeyMark } from './Keyboard';

/**
 * A grown-up page for trying the new jam band before its own screen is built:
 * every style, every band member's playing style and sound, and the band
 * following whatever you play. Shows what the band heard and why it chose
 * each chord.
 */

const PART_NAME: Record<Part, string> = {
  drums: 'Drums',
  perc: 'Percussion',
  bass: 'Bass',
  guitar: 'Guitar',
  keys: 'Keys',
  strings: 'Strings',
  horns: 'Horns',
  sparkle: 'Sparkle',
  singers: 'Singers',
};

const PART_ICON: Record<Part, IconName> = {
  drums: 'drum',
  perc: 'drum',
  bass: 'bass',
  guitar: 'guitar',
  keys: 'keyboard',
  strings: 'violin',
  horns: 'sound',
  sparkle: 'star',
  singers: 'mic',
};

const REASON: Record<NonNullable<BandSnapshot['reason']>, string> = {
  start: 'Listening for your key…',
  keep: 'Carrying on, listening for your next note…',
  tune: 'Following your tune',
  chords: 'Following your left hand',
  fix: 'Changed to fit your note',
  pattern: "Playing the band's own chords",
};

const ENERGY = ['Playing gently', 'Grooving', 'Going big!'];

function same(a: BandSnapshot, b: BandSnapshot): boolean {
  return (
    a.playing === b.playing &&
    a.countIn === b.countIn &&
    a.bar === b.bar &&
    a.beat === b.beat &&
    a.chord === b.chord &&
    a.key === b.key &&
    a.reason === b.reason &&
    a.tentative === b.tentative &&
    a.energy === b.energy &&
    a.ending === b.ending &&
    a.hits.join() === b.hits.join()
  );
}

export function BandTest({ onBack }: { onBack: () => void }) {
  const { held, setKeysBase, touch, midi, sound } = useApp();
  const [settings, setSettings] = usePersistentState('pianopath.bandTest', DEFAULT_BAND, isBandSettings);
  const [band] = useState(() => new JamBand(settings));
  const [snap, setSnap] = useState<BandSnapshot>(() => band.snapshot());
  const [armed, setArmed] = useState(true);
  const armedRef = useRef(armed);
  armedRef.current = armed;

  useEffect(() => band.configure(settings), [band, settings]);
  useEffect(() => {
    if (!sound.suspended) band.prepare();
  }, [band, sound.suspended]);
  useEffect(() => () => band.stop(), [band]);
  // The player's piano sits on top of the band (as in the jam), back to normal when leaving.
  useEffect(() => {
    synth.setLiveGain(liveGainFor());
    return () => synth.setLiveGain(1);
  }, []);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const s = band.snapshot();
      setSnap((prev) => (same(prev, s) ? prev : s));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [band]);

  // The first note starts the band (until Stop is pressed).
  useEffect(
    () =>
      bus.on((e) => {
        if (e.type === 'off') band.noteOff(e.midi);
        else {
          band.noteOn(e.midi, e.velocity);
          if (!band.isPlaying && armedRef.current) band.start();
        }
      }),
    [band],
  );

  const set = (fn: (s: BandSettings) => BandSettings) => setSettings((prev) => fn(prev));
  const style = getStyle(settings.style);
  const tempo = tempoOf(settings);
  const setTempo = (t: number) =>
    set((s) => ({ ...s, tempos: { ...s.tempos, [s.style]: Math.max(MIN_TEMPO, Math.min(MAX_TEMPO, Math.round(t))) } }));
  const setPart = (p: Part, change: Partial<BandSettings['parts'][Part]>) =>
    set((s) => ({ ...s, parts: { ...s.parts, [p]: { ...s.parts[p], ...change } } }));

  const start = () => {
    setArmed(true);
    band.start();
  };
  // First press: the band finishes on a last chord. Second press: silence now.
  const stop = () => {
    if (band.isEnding) band.stop();
    else band.end();
    setArmed(false);
  };

  const width = useWindowWidth();
  const octaves = width >= 1100 ? 4 : width >= 760 ? 3 : 2;
  const low = 48 - (octaves > 2 ? 12 : 0);
  const high = low + octaves * 12;
  useEffect(() => setKeysBase(48), [setKeysBase]);
  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(48) : undefined;
  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    held.forEach((k) => m.set(k, { fill: '#3D9BE9' }));
    return m;
  }, [held]);

  let stage: React.ReactNode;
  if (!snap.playing)
    stage = (
      <div className="jam-status">
        <p className="jam-big">
          {armed ? 'Play anything and the band will follow you.' : 'The band is taking a break.'}
        </p>
        <p className="jam-small">
          Try a tune you know with one hand, then chords or low notes with your left hand. Stop for a moment and the
          "Answer me" players reply.
        </p>
      </div>
    );
  else if (snap.countIn > 0)
    stage = (
      <div className="jam-status">
        <p className="jam-count" key={snap.countIn}>
          {snap.countIn}
        </p>
      </div>
    );
  else
    stage = (
      <>
        <div className="jam-key">{snap.key ? <>Key: {snap.key}</> : 'Listening for your key…'}</div>
        <div className={`jam-chord ${snap.tentative ? 'ft-tentative' : ''}`}>
          <span className="now">{snap.chord || '…'}</span>
        </div>
        <p className="jam-big">{snap.ending ? 'The end. Take a bow!' : snap.reason ? REASON[snap.reason] : ''}</p>
        <div className="jam-beats" aria-label={`Bar ${snap.bar}, beat ${snap.beat + 1}`}>
          {[0, 1, 2, 3].map((b) => (
            <span key={b} className={b === snap.beat ? 'on' : ''} />
          ))}
        </div>
        <div className="jam-members">
          {PARTS.filter((p) => settings.parts[p].on).map((p) => (
            <span key={p} className={`member ${snap.hits.includes(p) ? 'hit' : ''}`} title={PART_NAME[p]}>
              <Icon name={PART_ICON[p]} size={24} />
            </span>
          ))}
        </div>
        <p className="jam-small">
          {settings.follow ? `${ENERGY[snap.energy]} · ` : ''}
          {snap.chorus ? 'Chorus' : 'Verse'} · Chords so far: {snap.history.join(' → ') || '–'}
        </p>
      </>
    );

  return (
    <div className="jam follow-test">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onBack}>
          <Icon name="back" size={20} />
          <span>Back</span>
        </button>
        <h1>Band test</h1>
        <span className="spacer" />
        {snap.playing ? (
          <button className="btn primary" onClick={stop}>
            <Icon name="pause" size={18} /> {snap.ending ? 'Stop now' : 'Stop'}
          </button>
        ) : (
          <button className="btn primary" onClick={start}>
            <Icon name="play" size={18} /> Start
          </button>
        )}
      </header>

      <div className="jam-body">
        <section className="jam-stage ft-stage">{stage}</section>

        <section className="jam-setup ft-setup">
          <div className="jam-group">
            <h2>Style</h2>
            <div className="ft-chips">
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  className={`chip${settings.style === s.id ? ' on' : ''}`}
                  onClick={() => set((x) => ({ ...x, style: s.id }))}
                  title={s.blurb}
                >
                  {s.name}
                </button>
              ))}
            </div>
            <p className="jam-note">{style.blurb}</p>
          </div>

          <div className="jam-group">
            <h2>Speed</h2>
            <div className="jam-tempo ft-tempo">
              <button onClick={() => setTempo(tempo - 5)} aria-label="Slower">
                −
              </button>
              <span className="bpm">
                <strong>{tempo}</strong> BPM
              </span>
              <button onClick={() => setTempo(tempo + 5)} aria-label="Faster">
                +
              </button>
            </div>
            {tempo !== style.tempo && (
              <button className="link" onClick={() => setTempo(style.tempo)}>
                back to normal ({style.tempo})
              </button>
            )}
          </div>

          <div className="jam-group">
            <h2>Who picks the chords?</h2>
            <div className="seg wrap">
              <button
                className={settings.mode === 'follow' ? 'on' : ''}
                onClick={() => set((s) => ({ ...s, mode: 'follow' }))}
              >
                Follow me
              </button>
              <button
                className={settings.mode === 'band' ? 'on' : ''}
                onClick={() => set((s) => ({ ...s, mode: 'band' }))}
              >
                The band
              </button>
            </div>
          </div>

          <div className="jam-group">
            <h2>Count-in</h2>
            <div className="seg wrap">
              <button
                className={settings.countIn === 'off' ? 'on' : ''}
                onClick={() => set((s) => ({ ...s, countIn: 'off' }))}
              >
                Off
              </button>
              <button
                className={settings.countIn === 'sticks' ? 'on' : ''}
                onClick={() => set((s) => ({ ...s, countIn: 'sticks' }))}
              >
                Drum sticks
              </button>
            </div>
          </div>

          <div className="jam-group">
            <label className="chk">
              <input
                type="checkbox"
                checked={settings.follow}
                onChange={(e) => set((s) => ({ ...s, follow: e.target.checked }))}
              />
              Band follows how I play (bigger with lots of notes, softer when gentle)
            </label>
            <label className="chk">
              <input
                type="checkbox"
                checked={settings.duck}
                onChange={(e) => set((s) => ({ ...s, duck: e.target.checked }))}
              />
              Band makes room for me (chord players a little softer while I play)
            </label>
          </div>

          {PARTS.map((p) => {
            const ps = settings.parts[p];
            const current = soundOf(settings, p);
            return (
              <div className="jam-group bt-part" key={p}>
                <h2>
                  <label className="chk">
                    <input type="checkbox" checked={ps.on} onChange={(e) => setPart(p, { on: e.target.checked })} />
                    <Icon name={PART_ICON[p]} size={18} /> {PART_NAME[p]}
                  </label>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={ps.volume}
                    disabled={!ps.on}
                    onChange={(e) => setPart(p, { volume: Number(e.target.value) })}
                    aria-label={`${PART_NAME[p]} volume`}
                  />
                </h2>
                {ps.on && (
                  <>
                    <div className="seg small wrap" role="group" aria-label={`${PART_NAME[p]} playing style`}>
                      {PLAY_STYLES[p].map((o) => (
                        <button
                          key={o.id}
                          className={ps.play === o.id ? 'on' : ''}
                          onClick={() => setPart(p, { play: o.id })}
                          title={o.hint}
                        >
                          {o.name}
                        </button>
                      ))}
                    </div>
                    <p className="jam-note">{PLAY_STYLES[p].find((o) => o.id === ps.play)?.hint}</p>
                    <div className="ft-chips">
                      <button
                        className={`chip${ps.sound === 'style' ? ' on' : ''}`}
                        onClick={() => setPart(p, { sound: 'style' })}
                      >
                        Style's choice ({getInstrument(style.sounds[p]).name})
                      </button>
                      {INSTRUMENTS.filter((i) => i.part === p).map((i) => (
                        <button
                          key={i.id}
                          className={`chip${ps.sound === i.id ? ' on' : ''}`}
                          onClick={() => setPart(p, { sound: i.id })}
                          aria-pressed={current === i.id}
                        >
                          {i.name}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </section>
      </div>

      <Keyboard low={low} high={high} marks={marks} names hints={hints} className="free-kb" />
    </div>
  );
}
