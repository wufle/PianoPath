import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useApp } from '../AppContext';
import { Ambience } from '../audio/ambience';
import {
  DEFAULT_JAM,
  JamBand,
  isJamSettings,
  liveGainFor,
  tempoOf,
  type BandSnapshot,
  type JamSettings,
} from '../audio/jam/jamBand';
import { say } from '../audio/phrases';
import { MAX_SECONDS, Recorder, canRecord, formatSeconds, prepareRecording, recordings } from '../audio/recorder';
import { speak } from '../audio/speech';
import { synth } from '../audio/synth';
import { bus } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import { CrowdFollower, getVenue, isVenueId, type VenueId } from '../music/ambience';
import { safeNotes } from '../music/band/chords';
import { getStyle, type Part } from '../music/band/styles';
import { clampTempo } from '../music/band/tempo';
import { keyboardWindow } from '../music/keyboardLayout';
import { pitchClass } from '../music/notes';
import { usePlayerState } from '../usePlayerState';
import { useWindowWidth } from '../useWindowWidth';
import { Icon } from './Icon';
import { JamPanel, type Tab } from './jam/JamPanel';
import { JamStage } from './jam/JamStage';
import { Keyboard, type KeyMark } from './Keyboard';

const GLOW = '#22B573';
const RAINBOW = ['#EF5B5B', '#F2884B', '#FFD166', '#3CC37E', '#3D9BE9', '#7B6CF2', '#D96BD1'];
const LETTER_INDEX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];

const isSettings = (v: unknown): v is JamSettings => isJamSettings(v, isVenueId);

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
    a.hits.join() === b.hits.join() &&
    a.upcoming.join() === b.upcoming.join() &&
    a.history.join() === b.history.join()
  );
}

/** Play anything, and a band in the chosen style follows along. */
export function Jam({ onBack }: { onBack: () => void }) {
  const { held, setKeysBase, touch, midi, theme, sound } = useApp();
  const [jam, setJam] = usePlayerState<JamSettings>('jamBand', DEFAULT_JAM, isSettings);
  const [band] = useState(() => new JamBand(jam));
  const [snap, setSnap] = useState<BandSnapshot>(() => band.snapshot());
  // The first note starts the band, until the player presses Stop.
  const [armed, setArmed] = useState(true);
  const armedRef = useRef(armed);
  armedRef.current = armed;
  const [tab, setTab] = useState<Tab>('style');
  const [member, setMember] = useState<Part | null>(null);
  const update = (fn: (s: JamSettings) => JamSettings) => setJam((prev) => fn(prev));

  useEffect(() => band.configure(jam), [band, jam]);
  useEffect(() => () => band.stop(), [band]);
  useEffect(() => {
    if (sound.suspended) return;
    band.prepare();
    prepareRecording();
  }, [band, sound.suspended]);
  useEffect(() => speak(say.jamIntro), []);

  // The player's own piano sits on top of the band (back to normal when leaving).
  useEffect(() => synth.setLiveGain(liveGainFor(jam.me)), [jam.me]);
  useEffect(() => () => synth.setLiveGain(1), []);

  // Follow the band's clock for the screen (only re-render when something shows a change).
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

  useEffect(
    () =>
      bus.on((e) => {
        if (e.type === 'off') {
          band.noteOff(e.midi);
          return;
        }
        band.noteOn(e.midi, e.velocity);
        if (!band.isPlaying && armedRef.current) band.start();
      }),
    [band],
  );

  // ------------------------------------------------------------ background place

  const [ambience] = useState(() => new Ambience());
  const venue = (jam.venue as VenueId | null) ?? null;
  const ambienceStatus = useSyncExternalStore(
    (fn) => ambience.onChange(fn),
    () => ambience.status,
  );
  useEffect(() => ambience.setVenue(venue), [ambience, venue, sound.suspended]);
  useEffect(() => ambience.setVolume(jam.venueVolume), [ambience, jam.venueVolume]);
  useEffect(() => () => ambience.stop(), [ambience]);
  // The crowd listens: quieter while the band plays, a cheer when it gets going or goes big, applause at the end.
  const live = snap.playing && snap.countIn === 0 && !snap.ending;
  useEffect(() => ambience.setActivity(live, snap.energy), [ambience, live, snap.energy]);
  // Each place has its own echo, for the band and the player's piano. Back to the usual room on leaving.
  useEffect(() => {
    const a = venue ? getVenue(venue).acoustics : null;
    synth.setRoom(a);
    band.setPlate(a?.plate ?? 1);
  }, [venue, band, sound.suspended]);
  useEffect(() => () => synth.setRoom(null), []);
  // The crowd joins in: clapping on 2 and 4 when the band goes big or reaches the chorus, a cheer after fills.
  const follower = useMemo(() => (venue ? new CrowdFollower(getVenue(venue)) : null), [venue]);
  useEffect(() => {
    band.onBeat = follower
      ? (b) => {
          const a = follower.beat({ ...b, time: b.at });
          if (a.clap) ambience.clap(b.at, a.clap);
          if (a.cheer) ambience.react('fill', Math.max(0, b.at - synth.now()));
        }
      : null;
    return () => {
      band.onBeat = null;
    };
  }, [band, follower, ambience]);
  useEffect(() => {
    if (live) ambience.react('start');
  }, [ambience, live]);
  useEffect(() => {
    if (live) follower?.reset();
  }, [live, follower]);
  useEffect(() => {
    if (live && snap.energy === 2) {
      ambience.react('big');
      follower?.cheered(synth.now());
    }
  }, [ambience, snap.energy]);
  useEffect(() => {
    if (snap.ending) ambience.react('end', 1.1);
  }, [ambience, snap.ending]);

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
      recTitle.current = `${getStyle(jam.style).name} jam ${recordings.get().length + 1}`;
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
  // When the band finishes its last chord, the recording ends too (after the applause, with an audience).
  const wasPlaying = useRef(false);
  const stopRef = useRef(stopRecording);
  stopRef.current = stopRecording;
  useEffect(() => {
    if (wasPlaying.current && !snap.playing && recorder.recording) {
      if (venue) {
        const timer = window.setTimeout(() => !band.isPlaying && stopRef.current(), 3500);
        wasPlaying.current = snap.playing;
        return () => window.clearTimeout(timer);
      }
      stopRecording();
    }
    wasPlaying.current = snap.playing;
  }, [snap.playing, recorder, venue, band]);
  // A new recording shows up in its own tab.
  const recCount = recList.length;
  const lastCount = useRef(recCount);
  useEffect(() => {
    if (recCount > lastCount.current) setTab('recordings');
    if (recCount === 0 && tab === 'recordings') setTab('style');
    lastCount.current = recCount;
  }, [recCount, tab]);
  // Leaving the jam keeps what was recorded.
  useEffect(
    () => () => {
      if (recorder.recording) void recorder.stop(recTitle.current);
    },
    [recorder],
  );

  // ------------------------------------------------------------ keyboard

  const width = useWindowWidth();
  const octaves = width >= 1100 ? 4 : width >= 760 ? 3 : 2;
  const [shift, setShift] = useState(0);
  const keys = keyboardWindow(octaves, shift);
  const { low, high } = keys;
  useEffect(() => setKeysBase(keys.base), [keys.base, setKeysBase]);
  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(keys.base) : undefined;
  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    const key = snap.playing ? snap.keyInfo : null;
    const safe = key ? new Set(safeNotes(key, jam.style === 'blues')) : null;
    const tones = new Set(snap.playing ? snap.tones : []);
    for (let k = low; k <= high; k++) {
      const p = pitchClass(k);
      if (tones.has(p)) m.set(k, { glow: GLOW, glowStrong: true });
      else if (safe?.has(p)) m.set(k, { glow: GLOW });
    }
    held.forEach((k) => m.set(k, { ...m.get(k), fill: RAINBOW[LETTER_INDEX[k % 12]!]! }));
    return m;
  }, [held, snap.playing, snap.keyInfo, snap.tones, jam.style, low, high]);

  // ------------------------------------------------------------ actions

  const start = () => {
    setArmed(true);
    band.start();
  };
  // First press: the band finishes on a last chord. Second press: silence now.
  const stop = () => {
    if (band.isEnding) band.stop();
    else band.end();
    setArmed(false);
    setSnap(band.snapshot());
  };
  const setTempo = (bpm: number) => update((s) => ({ ...s, tempos: { ...s.tempos, [s.style]: clampTempo(bpm) } }));
  const selectMember = (p: Part) => {
    setMember(p);
    setTab('band');
  };
  const toggleMember = (p: Part) =>
    update((s) => ({ ...s, parts: { ...s.parts, [p]: { ...s.parts[p], on: !s.parts[p].on } } }));

  const placeNote = !venue
    ? 'Pick a place to play, and hear the people (or the waves) around you.'
    : ambienceStatus === 'loading'
      ? 'Setting the scene…'
      : sound.suspended
        ? 'Press any key to hear it.'
        : getVenue(venue).audience > 0
          ? 'Listen out for the clapping when you finish.'
          : '';

  return (
    <div className="jam jx">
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
          <button className="btn primary" onClick={start} title={`${tempoOf(jam)} BPM`}>
            <Icon name="play" size={18} /> Start
          </button>
        )}
      </header>

      <div className="jam-body jx-body">
        <JamStage
          snap={snap}
          jam={jam}
          armed={armed}
          selected={tab === 'band' ? member : null}
          onTempo={setTempo}
          onSelect={selectMember}
          onToggle={toggleMember}
        />
        <JamPanel
          jam={jam}
          update={update}
          tab={tab}
          setTab={setTab}
          member={member}
          setMember={setMember}
          recs={recList}
          placeNote={placeNote}
          colours={theme.units}
        />
      </div>

      <div className="jam-kb-bar">
        <button className="btn small ghost" onClick={() => setShift(keys.shift - 1)} disabled={!keys.canLower}>
          <Icon name="back" size={18} /> Lower
        </button>
        <span className="jx-kb-note">Green keys always sound good. The brightest ones are in the chord.</span>
        <button className="btn small ghost" onClick={() => setShift(keys.shift + 1)} disabled={!keys.canHigher}>
          Higher <Icon name="next" size={18} />
        </button>
      </div>
      <Keyboard low={low} high={high} marks={marks} names hints={hints} className="free-kb" />
    </div>
  );
}
