import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../AppContext';
import { DEFAULT_FOLLOW, FollowBand, type FollowSettings, type FollowSnapshot } from '../audio/jam/followBand';
import { INSTRUMENTS } from '../audio/jam/instruments';
import { bus } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import { STYLE_IDS, isStyleId, type StyleId } from '../music/band/harmonyStyles';
import { usePersistentState } from '../usePersistentState';
import { useWindowWidth } from '../useWindowWidth';
import { Icon } from './Icon';
import { Keyboard, type KeyMark } from './Keyboard';

/**
 * A grown-up page for trying the new band's ears before the full jam is
 * built: play anything and a plain band (drums, bass, keys) follows. Shows
 * what the band heard and why it chose each chord.
 */

const STYLE_NAME: Record<StyleId, string> = {
  pop: 'Pop',
  rock: 'Rock',
  blues: 'Blues',
  funk: 'Funk',
  reggae: 'Reggae',
  hiphop: 'Hip-hop',
  dance: 'Dance',
  jazz: 'Jazz',
  country: 'Country',
  ballad: 'Ballad',
};

const REASON: Record<NonNullable<FollowSnapshot['reason']>, string> = {
  start: 'Listening for your key…',
  keep: 'Carrying on, listening for your next note…',
  tune: 'Following your tune',
  chords: 'Following your left hand',
  fix: 'Changed to fit your note',
  pattern: "Playing the band's own chords",
};

const MIN_TEMPO = 50;
const MAX_TEMPO = 180;

function isSettings(v: unknown): v is FollowSettings {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as FollowSettings;
  const ids = new Set(INSTRUMENTS.map((i) => i.id));
  return (
    typeof s.tempo === 'number' &&
    s.tempo >= MIN_TEMPO &&
    s.tempo <= MAX_TEMPO &&
    isStyleId(s.style) &&
    (s.mode === 'follow' || s.mode === 'band') &&
    typeof s.parts === 'object' &&
    s.parts !== null &&
    ['drums', 'bass', 'keys'].every((p) => typeof s.parts[p as keyof FollowSettings['parts']] === 'boolean') &&
    ids.has(s.drums) &&
    ids.has(s.bass) &&
    ids.has(s.keys)
  );
}

const choices = (part: string) => INSTRUMENTS.filter((i) => i.part === part);

export function FollowTest({ onBack }: { onBack: () => void }) {
  const { held, setKeysBase, touch, midi, sound } = useApp();
  const [settings, setSettings] = usePersistentState('pianopath.followTest', DEFAULT_FOLLOW, isSettings);
  const [band] = useState(() => new FollowBand(settings));
  const [snap, setSnap] = useState<FollowSnapshot>(() => band.snapshot());
  const [armed, setArmed] = useState(true);

  useEffect(() => band.configure(settings), [band, settings]);
  useEffect(() => {
    if (!sound.suspended) band.prepare();
  }, [band, sound.suspended]);
  useEffect(() => () => band.stop(), [band]);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const s = band.snapshot();
      setSnap((prev) =>
        prev.playing === s.playing &&
        prev.bar === s.bar &&
        prev.beat === s.beat &&
        prev.chord === s.chord &&
        prev.key === s.key &&
        prev.reason === s.reason &&
        prev.tentative === s.tentative
          ? prev
          : s,
      );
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
          if (!band.isPlaying && armed) band.start();
        }
      }),
    [band, armed],
  );

  const set = (fn: (s: FollowSettings) => FollowSettings) => setSettings((prev) => fn(prev));
  const setTempo = (t: number) =>
    set((s) => ({ ...s, tempo: Math.max(MIN_TEMPO, Math.min(MAX_TEMPO, Math.round(t))) }));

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

  return (
    <div className="jam follow-test">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onBack}>
          <Icon name="back" size={20} />
          <span>Back</span>
        </button>
        <h1>Band follow test</h1>
        <span className="spacer" />
        {snap.playing ? (
          <button
            className="btn primary"
            onClick={() => {
              band.stop();
              setArmed(false);
            }}
          >
            <Icon name="pause" size={18} /> Stop
          </button>
        ) : (
          <button
            className="btn primary"
            onClick={() => {
              setArmed(true);
              band.start();
            }}
          >
            <Icon name="play" size={18} /> Start
          </button>
        )}
      </header>

      <div className="jam-body">
        <section className="jam-stage ft-stage">
          {snap.playing ? (
            <>
              <div className="jam-key">{snap.key ? <>Key: {snap.key}</> : 'Listening for your key…'}</div>
              <div className={`jam-chord ${snap.tentative ? 'ft-tentative' : ''}`}>
                <span className="now">{snap.chord || '…'}</span>
              </div>
              <p className="jam-big">{snap.reason ? REASON[snap.reason] : ''}</p>
              <div className="jam-beats" aria-label={`Bar ${snap.bar}, beat ${snap.beat + 1}`}>
                {[0, 1, 2, 3].map((b) => (
                  <span key={b} className={b === snap.beat ? 'on' : ''} />
                ))}
              </div>
              <p className="jam-small">Chords so far: {snap.history.join(' → ') || '–'}</p>
            </>
          ) : (
            <div className="jam-status">
              <p className="jam-big">
                {armed ? 'Play anything and the band will follow you.' : 'The band is taking a break.'}
              </p>
              <p className="jam-small">
                Try a tune you know with one hand. Then try chords or low notes with your left hand: the band follows
                those straight away.
              </p>
            </div>
          )}
        </section>

        <section className="jam-setup ft-setup">
          <div className="jam-group">
            <h2>Speed</h2>
            <div className="jam-tempo ft-tempo">
              <button onClick={() => setTempo(settings.tempo - 5)} aria-label="Slower">
                −
              </button>
              <span className="bpm">
                <strong>{settings.tempo}</strong> BPM
              </span>
              <button onClick={() => setTempo(settings.tempo + 5)} aria-label="Faster">
                +
              </button>
            </div>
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
            <h2>Chord style</h2>
            <div className="ft-chips">
              {STYLE_IDS.map((id) => (
                <button
                  key={id}
                  className={`chip${settings.style === id ? ' on' : ''}`}
                  onClick={() => set((s) => ({ ...s, style: id }))}
                >
                  {STYLE_NAME[id]}
                </button>
              ))}
            </div>
            <p className="jam-note">Blues, funk, hip-hop and jazz add sevenths once the band is sure of a chord.</p>
          </div>
          {(
            [
              ['drums', 'Drums', choices('drums')],
              ['bass', 'Bass', choices('bass')],
              ['keys', 'Keys', choices('keys')],
            ] as const
          ).map(([part, name, list]) => (
            <div className="jam-group" key={part}>
              <h2>
                <label className="chk">
                  <input
                    type="checkbox"
                    checked={settings.parts[part]}
                    onChange={(e) => set((s) => ({ ...s, parts: { ...s.parts, [part]: e.target.checked } }))}
                  />
                  {name}
                </label>
              </h2>
              <div className="ft-chips">
                {list.map((i) => (
                  <button
                    key={i.id}
                    className={`chip${settings[part] === i.id ? ' on' : ''}`}
                    onClick={() => set((s) => ({ ...s, [part]: i.id }))}
                  >
                    {i.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      </div>

      <Keyboard low={low} high={high} marks={marks} names hints={hints} className="free-kb" />
    </div>
  );
}
