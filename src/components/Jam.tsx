import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useApp } from '../AppContext';
import { Ambience } from '../audio/ambience';
import { Band, liveGainFor, type ChartView, type JamSnapshot } from '../audio/band';
import { say } from '../audio/phrases';
import { MAX_SECONDS, Recorder, canRecord, formatSeconds, recordings } from '../audio/recorder';
import { speak } from '../audio/speech';
import { synth } from '../audio/synth';
import { bus } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import {
  DEFAULT_JAM,
  DEFAULT_ME,
  DEFAULT_VENUE_VOLUME,
  GENRES,
  INSTRUMENTS,
  LEFT_HAND_BELOW,
  MAX_TEMPO,
  MIN_TEMPO,
  chordName,
  chordPcs,
  flairOf,
  getGenre,
  isJamSettings,
  jamKeyName,
  safeNotes,
  tapTempo,
  sameChord,
  sameKey,
  tempoFor,
  type Flair,
  type Genre,
  type Instrument,
  type JamChord,
  type JamSettings,
  type Leader,
} from '../music/jam';
import type { Key } from '../music/harmony';
import { pitchClass } from '../music/notes';
import { VENUES, getVenue, type VenueId } from '../music/ambience';
import { usePlayerState } from '../usePlayerState';
import { useWindowWidth } from '../useWindowWidth';
import { Icon, type IconName } from './Icon';
import { Keyboard, type KeyMark } from './Keyboard';
import { HAND_COLOURS } from './waterfall';

const PART_ICON: Record<Instrument, IconName> = {
  drums: 'drum',
  bass: 'bass',
  guitar: 'guitar',
  keys: 'keyboard',
  strings: 'violin',
};

const PART_NAME: Record<Instrument, string> = {
  drums: 'Drums',
  bass: 'Bass',
  guitar: 'Guitar',
  keys: 'Keys',
  strings: 'Strings',
};

const FLAIR_NAME: Record<Flair, string> = { 0: 'Simple', 1: 'Normal', 2: 'Fancy' };

/** What each flair level does, per band member, in a few words. */
const FLAIR_HINT: Record<Instrument, Record<Flair, string>> = {
  drums: { 0: 'Just the beat, no fills', 1: 'Fills at the ends of sections', 2: 'Lots of fills and quiet extra taps' },
  bass: { 0: 'Long, simple notes', 1: 'The usual bass line', 2: 'Walks into every new chord' },
  guitar: { 0: 'One strum each half bar', 1: 'The usual strumming', 2: 'Extra strums in the gaps' },
  keys: { 0: 'Long, simple chords', 1: 'The usual chords', 2: 'Bigger chords with a high note on top' },
  strings: { 0: 'Long, simple chords', 1: 'The usual chords', 2: 'A high note on top' },
};

const LEADER_NAME: Record<Leader, string> = { band: 'The band', learn: 'Copy my chords', left: 'My left hand' };

/** What each band member sounds like in a genre, in a few words. */
function soundName(g: Genre, inst: Instrument): string {
  switch (inst) {
    case 'drums':
      return g.id === 'dance' || g.id === 'hiphop' ? 'drum machine' : g.id === 'jazz' ? 'brushes and ride' : 'drum kit';
    case 'bass':
      return { finger: 'bass guitar', upright: 'double bass', synth: 'synth bass', sub: 'deep 808' }[g.bass.sound];
    case 'guitar':
      return { clean: 'clean', acoustic: 'acoustic', crunch: 'crunchy', drive: 'loud and fuzzy', jazz: 'smooth' }[
        g.guitar.sound
      ];
    case 'keys':
      return { piano: 'piano', epiano: 'electric piano', organ: 'organ', synth: 'synth' }[g.keys.sound];
    case 'strings':
      return g.strings.sound === 'pad' ? 'soft pad' : 'string section';
  }
}

const ENERGY_WORDS = ['Playing gently', 'Grooving', 'Going big!'] as const;

const GLOW = '#22B573';
const RAINBOW = ['#EF5B5B', '#F2884B', '#FFD166', '#3CC37E', '#3D9BE9', '#7B6CF2', '#D96BD1'];
const LETTER_INDEX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];

function sameSnapshot(a: JamSnapshot, b: JamSnapshot): boolean {
  return (
    a.playing === b.playing &&
    a.countIn === b.countIn &&
    a.bar === b.bar &&
    a.beat === b.beat &&
    a.listening === b.listening &&
    a.energy === b.energy &&
    a.ending === b.ending &&
    (a.key === b.key || sameKey(a.key, b.key)) &&
    sameChord(a.chord, b.chord) &&
    sameChord(a.next, b.next) &&
    a.hits.join() === b.hits.join() &&
    a.parts.join() === b.parts.join() &&
    a.learn?.sig === b.learn?.sig &&
    a.chart?.sig === b.chart?.sig &&
    a.ball?.cell === b.ball?.cell &&
    a.ball?.next === b.ball?.next
  );
}

/** A row of bars, each with its chord (or two), like a chord chart. */
/**
 * The band's chords as a chart, with a ball that bounces on every beat over
 * the chord being played, then leaps to the next one, landing as it changes.
 */
function ChordTrack({ chart, band, snap }: { chart: ChartView; band: Band; snap: JamSnapshot }) {
  const wrap = useRef<HTMLDivElement>(null);
  const ball = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const el = wrap.current;
      const b = ball.current;
      if (!el || !b) return;
      const p = band.ballNow();
      const cells = el.querySelectorAll<HTMLElement>('.cell');
      const from = p ? cells[p.cell] : undefined;
      if (!p || !from) {
        b.style.opacity = '0';
        return;
      }
      const box = el.getBoundingClientRect();
      const spot = (c: HTMLElement) => {
        const r = c.getBoundingClientRect();
        return { x: r.left - box.left + r.width / 2, y: r.top - box.top };
      };
      const a = spot(from);
      const to = p.next >= 0 ? cells[p.next] : undefined;
      // A new pattern next: leap off the end of the row.
      const z = to ? spot(to) : { x: a.x + 80, y: a.y };
      // Small bounces in place on each beat, then one big hop on the last beat.
      const beats = Math.max(1, Math.round(p.beats));
      const t = p.frac * beats;
      const beat = Math.min(beats - 1, Math.floor(t));
      const f = t - beat;
      const hop = beat === beats - 1;
      const ease = hop ? f * f * (3 - 2 * f) : 0;
      const x = a.x + (z.x - a.x) * ease;
      const y = a.y + (z.y - a.y) * ease - (hop ? 46 : 22) * Math.sin(Math.PI * f);
      b.style.opacity = !to && hop ? String(1 - f) : '1';
      b.style.transform = `translate(${x}px, ${y}px)`;
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [band]);

  let i = 0;
  return (
    <div className="jam-track" ref={wrap}>
      {chart.bars.map((bar, bi) => (
        <div className="bar" key={bi}>
          {bar.map((c) => {
            const idx = i++;
            const state = idx === snap.ball?.cell ? 'now' : idx === snap.ball?.next ? 'next' : '';
            return (
              <span key={idx} className={`cell ${state}`}>
                {chordName(c, snap.key)}
              </span>
            );
          })}
        </div>
      ))}
      <span className="ball" ref={ball} aria-hidden />
    </div>
  );
}

/** Speed in beats per minute, right on the stage: buttons, and tapping along. */
function TempoControl({ tempo, setTempo }: { tempo: number; setTempo: (bpm: number) => void }) {
  const taps = useRef<number[]>([]);
  const [tapped, setTapped] = useState(false);
  const tap = () => {
    const now = performance.now() / 1000;
    taps.current = [...taps.current.slice(-7), now];
    const bpm = tapTempo(taps.current);
    if (bpm !== null) setTempo(bpm);
    setTapped(true);
    window.setTimeout(() => setTapped(false), 120);
  };
  return (
    <div className="jam-tempo" role="group" aria-label="Speed">
      <button onClick={() => setTempo(tempo - 5)} disabled={tempo <= MIN_TEMPO} aria-label="Slower">
        −
      </button>
      <span className="bpm">
        <strong>{tempo}</strong> BPM
      </span>
      <button onClick={() => setTempo(tempo + 5)} disabled={tempo >= MAX_TEMPO} aria-label="Faster">
        +
      </button>
      <button className={`tap ${tapped ? 'on' : ''}`} onClick={tap} title="Tap in time to set the speed">
        Tap
      </button>
    </div>
  );
}

function ChordChart({ bars, now, keyName }: { bars: JamChord[][]; now?: number; keyName: Key | null }) {
  return (
    <div className="jam-chart">
      {bars.map((b, i) => (
        <span key={i} className={i === now ? 'now' : ''}>
          {b.length ? b.map((c) => chordName(c, keyName)).join(' ') : '–'}
        </span>
      ))}
    </div>
  );
}

/** Play anything, and a band in the chosen style works out the key and plays along. */
export function Jam({ onBack }: { onBack: () => void }) {
  const { held, setKeysBase, touch, midi, mic, theme, sound } = useApp();
  const [jam, setJam] = usePlayerState<JamSettings>('jam', DEFAULT_JAM, isJamSettings);
  const [band] = useState(() => new Band(jam));
  const [snap, setSnap] = useState<JamSnapshot>(() => band.snapshot());
  // The first note starts the band, until the player presses Stop.
  const [armed, setArmed] = useState(true);
  const armedRef = useRef(armed);
  armedRef.current = armed;

  const genre = getGenre(jam.genre);
  const tempo = tempoFor(jam);
  const update = (fn: (s: JamSettings) => JamSettings) => setJam((prev) => fn(prev));

  useEffect(() => band.configure(jam), [band, jam]);
  useEffect(() => () => band.stop(), [band]);
  // Start loading the style's recordings as soon as the browser allows sound.
  useEffect(() => {
    if (!sound.suspended) band.prepare();
  }, [band, sound.suspended]);
  useEffect(() => speak(say.jamIntro), []);

  // The player's own piano, turned up to sit on top of the band (back to normal when leaving).
  const me = jam.me ?? DEFAULT_ME;
  useEffect(() => synth.setLiveGain(liveGainFor(me)), [me]);
  useEffect(() => () => synth.setLiveGain(1), []);

  // ------------------------------------------------------------ background sounds

  const [ambience] = useState(() => new Ambience());
  const venueId = jam.venue ?? null;
  const venueVolume = jam.venueVolume ?? DEFAULT_VENUE_VOLUME;
  const ambienceStatus = useSyncExternalStore(
    (fn) => ambience.onChange(fn),
    () => ambience.status,
  );
  useEffect(() => ambience.setVenue(venueId), [ambience, venueId, sound.suspended]);
  useEffect(() => ambience.setVolume(venueVolume), [ambience, venueVolume]);
  useEffect(() => () => ambience.stop(), [ambience]);

  // Follow the band's clock for the screen (only re-render when something shows a change).
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const s = band.snapshot();
      setSnap((prev) => (sameSnapshot(prev, s) ? prev : s));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [band]);

  // The crowd listens: quieter while the band plays, a cheer when it gets going or goes big, applause at the end.
  const live = snap.playing && snap.countIn === 0 && !snap.ending;
  useEffect(() => ambience.setActivity(live, snap.energy), [ambience, live, snap.energy]);
  useEffect(() => {
    if (live) ambience.react('start');
  }, [ambience, live]);
  useEffect(() => {
    if (live && snap.energy === 2) ambience.react('big');
  }, [ambience, snap.energy]);
  useEffect(() => {
    if (snap.ending) ambience.react('end', 1.1);
  }, [ambience, snap.ending]);

  useEffect(
    () =>
      bus.on((e) => {
        if (e.type === 'off') {
          band.noteOff(e.midi);
          return;
        }
        band.noteOn(e.midi, e.velocity);
        if (!band.isPlaying && armedRef.current) band.start(false);
      }),
    [band],
  );

  // ------------------------------------------------------------ recording

  const [recorder] = useState(() => new Recorder());
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const recList = useSyncExternalStore(recordings.subscribe, recordings.get);
  const recTitle = useRef('');

  const stopRecording = () => {
    if (!recorder.recording) return;
    void recorder.stop(recTitle.current);
    setRecording(false);
  };
  const startRecording = () => {
    const begin = () => {
      if (!recorder.start()) return false;
      recTitle.current = `${genre.name} jam ${recordings.get().length + 1}`;
      setRecSeconds(0);
      setRecording(true);
      return true;
    };
    if (begin()) return;
    // Sound isn't switched on yet: this press allows it, so try again in a moment.
    synth.unlock();
    window.setTimeout(begin, 200);
  };
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      setRecSeconds(recorder.seconds);
      if (recorder.seconds >= MAX_SECONDS) stopRecording();
    }, 250);
    return () => window.clearInterval(timer);
  }, [recording, recorder]);
  // When the band finishes its last chord, the recording ends too.
  const wasPlaying = useRef(false);
  const stopRef = useRef(stopRecording);
  stopRef.current = stopRecording;
  useEffect(() => {
    if (wasPlaying.current && !snap.playing && recorder.recording) {
      // With an audience, keep going a moment so the applause is in the recording.
      if (venueId) {
        const timer = window.setTimeout(() => !band.isPlaying && stopRef.current(), 3500);
        wasPlaying.current = snap.playing;
        return () => window.clearTimeout(timer);
      }
      stopRecording();
    }
    wasPlaying.current = snap.playing;
  }, [snap.playing, recorder, venueId, band]);
  // Leaving the jam keeps what was recorded.
  useEffect(
    () => () => {
      if (recorder.recording) void recorder.stop(recTitle.current);
    },
    [recorder],
  );

  // ------------------------------------------------------------ keyboard

  // Same sizes as free play, starting low enough for the left hand.
  const width = useWindowWidth();
  const octaves = width >= 1100 ? 4 : width >= 760 ? 3 : 2;
  const [shift, setShift] = useState(0);
  const low = Math.max(21, Math.min(96 - octaves * 12, 48 - (octaves > 2 ? 12 : 0) + shift * 12));
  const high = low + octaves * 12;
  useEffect(() => setKeysBase(48 + shift * 12), [shift, setKeysBase]);
  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(48 + shift * 12) : undefined;

  const leftLeads = jam.leader === 'left';
  const learning = jam.leader === 'learn';
  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    const safe = snap.key ? new Set(safeNotes(snap.key, jam.genre)) : null;
    const chordTones = snap.chord ? new Set(chordPcs(snap.chord)) : null;
    for (let k = low; k <= high; k++) {
      const p = pitchClass(k);
      if (chordTones?.has(p)) m.set(k, { glow: GLOW, glowStrong: true });
      else if (safe?.has(p)) m.set(k, { glow: GLOW });
    }
    held.forEach((k) => {
      const fill = leftLeads
        ? k < LEFT_HAND_BELOW
          ? HAND_COLOURS.L
          : HAND_COLOURS.R
        : RAINBOW[LETTER_INDEX[k % 12]!]!;
      m.set(k, { ...m.get(k), fill });
    });
    return m;
  }, [held, snap.key, snap.chord, jam.genre, low, high, leftLeads]);

  // ------------------------------------------------------------ settings

  const start = () => {
    setArmed(true);
    band.start(true);
  };
  // First press: the band finishes on its last chord. Second press: silence now.
  const stop = () => {
    if (band.isEnding) band.stop();
    else band.end();
    setArmed(false);
    setSnap(band.snapshot());
  };

  const pickGenre = (id: Genre['id']) => {
    update((s) => ({ ...s, genre: id }));
    if (!band.isPlaying) setArmed(true);
  };
  const setTempo = (bpm: number) =>
    update((s) => ({
      ...s,
      tempos: { ...s.tempos, [s.genre]: Math.max(MIN_TEMPO, Math.min(MAX_TEMPO, Math.round(bpm))) },
    }));
  const togglePart = (i: Instrument) =>
    update((s) => ({ ...s, parts: { ...s.parts, [i]: { ...s.parts[i], on: !s.parts[i].on } } }));
  const setVolume = (i: Instrument, volume: number) =>
    update((s) => ({ ...s, parts: { ...s.parts, [i]: { ...s.parts[i], volume } } }));
  const setFlair = (i: Instrument, flair: Flair) =>
    update((s) => ({ ...s, parts: { ...s.parts, [i]: { ...s.parts[i], flair } } }));
  const setMe = (v: number) => update((s) => ({ ...s, me: v }));
  const setVenue = (v: VenueId | null) => update((s) => ({ ...s, venue: v }));
  const setVenueVolume = (v: number) => update((s) => ({ ...s, venueVolume: v }));
  const setLeader = (leader: Leader) => update((s) => ({ ...s, leader }));
  const follow = jam.follow !== false;
  const setFollow = (on: boolean) => update((s) => ({ ...s, follow: on }));
  const duck = jam.duck !== false;
  const setDuck = (on: boolean) => update((s) => ({ ...s, duck: on }));

  const anyPart = INSTRUMENTS.some((i) => jam.parts[i].on);
  const genreColour = (i: number) => theme.units[i % theme.units.length]!;
  const usingMic = mic.status === 'on';

  // ------------------------------------------------------------ the stage

  const learn = snap.learn;
  let stage: React.ReactNode;
  if (!snap.playing) {
    stage = (
      <div className="jam-status">
        <p className="jam-big">
          {!armed
            ? 'The band is taking a break.'
            : learning
              ? 'Play a chord pattern, and the band will learn it!'
              : 'Play any note and the band will join in!'}
        </p>
        <p className="jam-small">{armed ? 'Or press Start to hear a count-in first.' : 'Press Start to jam again.'}</p>
      </div>
    );
  } else if (snap.ending) {
    stage = (
      <div className="jam-status">
        {snap.chord && (
          <div className="jam-chord">
            <span className="now">{chordName(snap.chord, snap.key)}</span>
          </div>
        )}
        <p className="jam-big">{snap.chord ? 'The end. Take a bow!' : 'Finishing…'}</p>
      </div>
    );
  } else if (snap.countIn > 0) {
    stage = (
      <div className="jam-status">
        <p className="jam-count" key={snap.countIn}>
          {snap.countIn}
        </p>
        <p className="jam-small">Get ready…</p>
      </div>
    );
  } else {
    const waitingFor = INSTRUMENTS.filter((i) => jam.parts[i].on && !snap.parts.includes(i));
    stage = (
      <div className="jam-live">
        <div className="jam-key">
          {snap.key ? (
            <>
              <span className="label">Key</span> {jamKeyName(snap.key)}
            </>
          ) : (
            <>
              <Icon name="ear" size={18} />{' '}
              {leftLeads ? 'Waiting for a chord' : learning ? 'Listening to your chords…' : 'Listening for your key…'}
            </>
          )}
        </div>
        {snap.chord ? (
          <div className="jam-chord">
            <span className="now">{chordName(snap.chord, snap.key)}</span>
            {snap.next && <span className="then">then {chordName(snap.next, snap.key)}</span>}
          </div>
        ) : (
          <p className="jam-big">
            {leftLeads
              ? 'Play a low note with your left hand to pick a chord.'
              : learning
                ? 'Play your chords again and again. The band is learning them!'
                : 'Keep playing! The band is listening to find your key.'}
          </p>
        )}
        {learning && learn && (
          <div className="jam-learn">
            {learn.loop ? (
              <span className="label">Your pattern</span>
            ) : learn.heard.length > 0 ? (
              <>
                <span className="label">I hear</span>
                <ChordChart bars={learn.heard} keyName={snap.key} />
              </>
            ) : null}
          </div>
        )}
        {snap.chart && <ChordTrack chart={snap.chart} band={band} snap={snap} />}
        <div className="jam-beats" aria-label={`Bar ${snap.bar}, beat ${snap.beat + 1}`}>
          {[0, 1, 2, 3].map((b) => (
            <span key={b} className={b === snap.beat ? 'on' : ''} />
          ))}
        </div>
        <div className="jam-members">
          {INSTRUMENTS.filter((i) => jam.parts[i].on).map((i) => (
            <span
              key={i}
              className={`member ${snap.hits.includes(i) ? 'hit' : ''} ${snap.parts.includes(i) ? '' : 'waiting'}`}
              title={PART_NAME[i]}
            >
              <Icon name={PART_ICON[i]} size={26} />
            </span>
          ))}
        </div>
        {snap.chord && waitingFor.length > 0 && (
          <p className="jam-small">
            {waitingFor.includes('bass') ? 'The bass is coming in…' : 'The rest of the band is coming in…'}
          </p>
        )}
        {follow && snap.chord && waitingFor.length === 0 && (
          <div className={`jam-energy level-${snap.energy}`} aria-label={ENERGY_WORDS[snap.energy]}>
            <span className="bars" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            {ENERGY_WORDS[snap.energy]}
          </div>
        )}
        <p className="jam-small">
          {snap.key && waitingFor.length === 0
            ? follow
              ? 'Green keys always sound good. Play more notes and the band gets bigger; play gently and it gets softer.'
              : 'Green keys always sound good with the band. The brightest ones match the chord.'
            : ''}
        </p>
      </div>
    );
  }

  return (
    <div className="jam">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onBack}>
          <Icon name="back" size={20} />
          <span>Back</span>
        </button>
        <h1>Jam with the band</h1>
        <span className="spacer" />
        {canRecord() && (
          <button
            className={`btn ghost rec-btn ${recording ? 'on' : ''}`}
            onClick={recording ? stopRecording : startRecording}
            aria-pressed={recording}
          >
            <Icon name="record" size={18} className="rec-dot" />
            {recording ? <>Stop recording {formatSeconds(recSeconds)}</> : 'Record'}
          </button>
        )}
        {snap.playing ? (
          <button className="btn primary" onClick={stop}>
            <Icon name="pause" size={18} /> {snap.ending ? 'Stop now' : 'Stop'}
          </button>
        ) : (
          <button className="btn primary" onClick={start} disabled={!anyPart}>
            <Icon name="play" size={18} /> Start
          </button>
        )}
      </header>

      <div className="jam-body">
        <section className="jam-stage">
          <TempoControl tempo={tempo} setTempo={setTempo} />
          {stage}
        </section>

        <section className="jam-setup">
          {recList.length > 0 && (
            <div className="jam-group">
              <h2>Your recordings</h2>
              <ul className="recordings">
                {recList.map((r) => (
                  <li key={r.id}>
                    <div className="rec-head">
                      <strong>{r.title}</strong>
                      <small>{formatSeconds(r.seconds)}</small>
                    </div>
                    <audio controls preload="metadata" src={r.url} />
                    <div className="rec-actions">
                      <a className="btn small ghost" href={r.url} download={r.file}>
                        <Icon name="save" size={16} /> Save
                      </a>
                      <button className="btn small ghost" onClick={() => recordings.remove(r.id)}>
                        <Icon name="trash" size={16} /> Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="jam-note">These stay until you close PianoPath. Press Save to keep one for ever.</p>
            </div>
          )}

          <div className="jam-group">
            <h2>Style</h2>
            <div className="genres">
              {GENRES.map((g, i) => (
                <button
                  key={g.id}
                  className={`genre ${g.id === jam.genre ? 'on' : ''}`}
                  style={{ '--unit': genreColour(i) } as React.CSSProperties}
                  onClick={() => pickGenre(g.id)}
                  aria-pressed={g.id === jam.genre}
                >
                  <strong>{g.name}</strong>
                  <small>{g.blurb}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="jam-group">
            <h2>Where are you playing?</h2>
            <div className="genres venues">
              {[null, ...VENUES.map((v) => v.id)].map((id, i) => {
                const v = id ? getVenue(id) : null;
                return (
                  <button
                    key={id ?? 'none'}
                    className={`genre ${id === venueId ? 'on' : ''}`}
                    style={{ '--unit': id ? genreColour(i + 3) : 'var(--muted)' } as React.CSSProperties}
                    onClick={() => setVenue(id)}
                    aria-pressed={id === venueId}
                  >
                    <strong>{v ? v.name : 'Just us'}</strong>
                    <small>{v ? v.blurb : 'No background sounds.'}</small>
                  </button>
                );
              })}
            </div>
            {venueId && (
              <div className="tempo venue-volume">
                <span>Background</span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={venueVolume}
                  onChange={(e) => setVenueVolume(Number(e.target.value))}
                  aria-label="Background sound volume"
                />
              </div>
            )}
            <p className="jam-note">
              {!venueId
                ? 'Pick a place to play, and hear the people (or the waves) around you.'
                : ambienceStatus === 'loading'
                  ? 'Setting the scene…'
                  : sound.suspended
                    ? 'Press any key to hear it.'
                    : getVenue(venueId).audience > 0
                      ? 'Listen out for the clapping when you finish!'
                      : ''}
              {venueId && usingMic && ' Using the microphone? Keep the background quiet, or wear headphones.'}
            </p>
          </div>

          <div className="jam-group">
            <h2>Who picks the chords?</h2>
            <div className="seg wrap">
              {(['band', 'learn', 'left'] as const).map((l) => (
                <button key={l} className={jam.leader === l ? 'on' : ''} onClick={() => setLeader(l)}>
                  {LEADER_NAME[l]}
                </button>
              ))}
            </div>
            <p className="jam-note">
              {leftLeads
                ? 'You are the band leader! Play one low note, or a chord, below middle C. The band changes to match.'
                : learning
                  ? 'Play a chord pattern again and again, like C, G, A minor, F. The drums start straight away. When the band has learned your pattern, the bass joins in, then everyone else.'
                  : 'The band plays a chord pattern in your key. Play a tune on top!'}
            </p>
          </div>

          <div className="jam-group">
            <h2>Your band</h2>
            <div className="parts">
              <div className="part on me">
                <div className="part-toggle">
                  <Icon name="keyboard" size={26} />
                  <span>
                    <strong>You</strong>
                    <small>{usingMic ? 'your real piano' : 'your piano'}</small>
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={me}
                  onChange={(e) => setMe(Number(e.target.value))}
                  aria-label="Your piano volume"
                />
              </div>
              {usingMic && (
                <p className="jam-note">
                  Your real piano makes its own sound. If the band is too loud, turn the band members down.
                </p>
              )}
              {INSTRUMENTS.map((i) => {
                const part = jam.parts[i];
                const flair = flairOf(part);
                return (
                  <div key={i} className={`part ${part.on ? 'on' : ''}`}>
                    <button className="part-toggle" onClick={() => togglePart(i)} aria-pressed={part.on}>
                      <Icon name={PART_ICON[i]} size={26} />
                      <span>
                        <strong>{PART_NAME[i]}</strong>
                        <small>{part.on ? soundName(genre, i) : 'Not playing'}</small>
                      </span>
                      <span className={`switch ${part.on ? 'on' : ''}`} aria-hidden />
                    </button>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={part.volume}
                      disabled={!part.on}
                      onChange={(e) => setVolume(i, Number(e.target.value))}
                      aria-label={`${PART_NAME[i]} volume`}
                    />
                    {part.on && (
                      <div className="flair">
                        <div className="seg small" role="group" aria-label={`${PART_NAME[i]} flair`}>
                          {([0, 1, 2] as const).map((f) => (
                            <button key={f} className={flair === f ? 'on' : ''} onClick={() => setFlair(i, f)}>
                              {FLAIR_NAME[f]}
                            </button>
                          ))}
                        </div>
                        <small>{FLAIR_HINT[i][flair]}</small>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {!anyPart && <p className="jam-note">Turn on at least one band member.</p>}
          </div>

          <div className="jam-group">
            <h2>Speed (BPM)</h2>
            <div className="tempo">
              <button className="btn small ghost" onClick={() => setTempo(tempo - 5)} disabled={tempo <= MIN_TEMPO}>
                Slower
              </button>
              <input
                type="range"
                min={MIN_TEMPO}
                max={MAX_TEMPO}
                step={1}
                value={tempo}
                onChange={(e) => setTempo(Number(e.target.value))}
                aria-label="Speed in beats per minute"
              />
              <button className="btn small ghost" onClick={() => setTempo(tempo + 5)} disabled={tempo >= MAX_TEMPO}>
                Faster
              </button>
            </div>
            <p className="jam-note">
              {tempo} beats a minute (BPM). Or tap Tap on the stage in time with a song you know.
              {tempo !== genre.tempo && (
                <>
                  {' · '}
                  <button className="link" onClick={() => setTempo(genre.tempo)}>
                    back to normal ({genre.tempo})
                  </button>
                </>
              )}
            </p>
          </div>

          <div className="jam-group switches">
            <button className="part-toggle follow" onClick={() => setFollow(!follow)} aria-pressed={follow}>
              <span>
                <strong>Band follows how I play</strong>
                <small>
                  {follow
                    ? 'Play lots of notes and the band gets bigger. Play gently and it calms down.'
                    : 'The band keeps the same groove all the time.'}
                </small>
              </span>
              <span className={`switch ${follow ? 'on' : ''}`} aria-hidden />
            </button>
            <button className="part-toggle follow" onClick={() => setDuck(!duck)} aria-pressed={duck}>
              <span>
                <strong>Band makes room for me</strong>
                <small>
                  {duck
                    ? 'Guitar, keys and strings play a little softer while you play, so your tune stands out.'
                    : 'The band stays at the same loudness while you play.'}
                </small>
              </span>
              <span className={`switch ${duck ? 'on' : ''}`} aria-hidden />
            </button>
          </div>
        </section>
      </div>

      <div className="jam-kb-bar">
        <button className="btn small ghost" onClick={() => setShift(shift - 1)} disabled={low - 12 < 21}>
          <Icon name="back" size={18} /> Lower
        </button>
        {leftLeads && (
          <span className="jam-hands">
            <span>
              <i style={{ background: HAND_COLOURS.L }} /> Left hand: chords
            </span>
            <span>
              <i style={{ background: HAND_COLOURS.R }} /> Right hand: tune
            </span>
          </span>
        )}
        <button className="btn small ghost" onClick={() => setShift(shift + 1)} disabled={high + 12 > 108}>
          Higher <Icon name="next" size={18} />
        </button>
      </div>
      <Keyboard low={low} high={high} marks={marks} names hints={hints} className="free-kb" />
    </div>
  );
}
