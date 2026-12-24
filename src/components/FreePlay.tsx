import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import { Metronome } from '../audio/metronome';
import { synth } from '../audio/synth';
import { bus } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import type { HandChoice } from '../music/midiImport';
import { keyboardWindow } from '../music/keyboardLayout';
import { noteName, noteNameWithOctave } from '../music/notes';
import { NoteRecorder, recordingToSong, suggestHand, type TakenNote } from '../music/recording';
import type { Song } from '../music/song';
import { usePlayerState } from '../usePlayerState';
import { useWindowWidth } from '../useWindowWidth';
import { Keyboard, type KeyMark } from './Keyboard';
import { Icon } from './Icon';
import { SongArt } from './LessonArt';

const RAINBOW = ['#EF5B5B', '#F2884B', '#FFD166', '#3CC37E', '#3D9BE9', '#7B6CF2', '#D96BD1'];
const LETTER_INDEX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];

/** Click speeds for recording in time. */
const CLICKS = { off: 0, slow: 70, medium: 90, fast: 110 } as const;
type Click = keyof typeof CLICKS;
const isClick = (v: unknown): v is Click => typeof v === 'string' && v in CLICKS;
const BEATS_PER_BAR = 4;
/** A recording stops by itself after this long. */
const MAX_SECONDS = 300;

const HAND_CHOICES: { value: HandChoice; label: string }[] = [
  { value: 'R', label: 'Right hand' },
  { value: 'L', label: 'Left hand' },
  { value: 'split', label: 'Both hands' },
];

type Rec =
  | { kind: 'idle' }
  | { kind: 'counting'; beat: number }
  /** `zero` (seconds) is the first beat of the song when the click is on. */
  | { kind: 'recording'; zero?: number; bpm?: number }
  | { kind: 'review'; notes: TakenNote[]; zero?: number; bpm?: number }
  | { kind: 'saved'; id: string };

const now = () => performance.now() / 1000;

interface Props {
  onBack: () => void;
  /** Name of the player, for "Mia's song". */
  maker: string;
  mySongs: readonly Song[];
  onSave: (song: Song) => void;
  onOpenSong: (id: string) => void;
}

/** Just play, with each note shown in its own colour. Record it to make your own song. */
export function FreePlay({ onBack, maker, mySongs, onSave, onOpenSong }: Props) {
  const { held, setKeysBase, touch, midi } = useApp();
  const width = useWindowWidth();
  const octaves = width >= 1100 ? 4 : width >= 760 ? 3 : 2;
  const [shift, setShift] = useState(0);
  const keys = keyboardWindow(octaves, shift);
  const { low, high } = keys;

  useEffect(() => setKeysBase(keys.base), [keys.base, setKeysBase]);

  const colourOf = (m: number) => RAINBOW[LETTER_INDEX[m % 12]!]!;
  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    held.forEach((k) => m.set(k, { fill: colourOf(k) }));
    return m;
  }, [held]);
  const notes = [...held].sort((a, b) => a - b);
  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(keys.base) : undefined;

  // ------------------------------------------------------------ recording
  const [click, setClick] = usePlayerState<Click>('recordClick', 'off', isClick);
  const [rec, setRec] = useState<Rec>({ kind: 'idle' });
  const recorder = useRef(new NoteRecorder());
  const [metronome] = useState(() => new Metronome());
  const [seconds, setSeconds] = useState(0);

  const live = rec.kind === 'counting' || rec.kind === 'recording';
  useEffect(() => {
    if (!live) return;
    return bus.on((e) => {
      if (e.type === 'on') recorder.current.noteOn(e.midi, now());
      else recorder.current.noteOff(e.midi, now());
    });
  }, [live]);

  const startRecording = () => {
    synth.stopScheduled();
    recorder.current = new NoteRecorder();
    setSeconds(0);
    const bpm = CLICKS[click];
    if (!bpm) return setRec({ kind: 'recording' });
    const spb = 60 / bpm;
    let zero = 0;
    const first = metronome.start(bpm, BEATS_PER_BAR, (beat) => {
      if (beat < BEATS_PER_BAR) setRec({ kind: 'counting', beat });
      else if (beat === BEATS_PER_BAR) setRec({ kind: 'recording', zero, bpm });
    });
    if (first === null) return setRec({ kind: 'recording' }); // no sound yet: record without the click
    zero = first / 1000 + BEATS_PER_BAR * spb;
    setRec({ kind: 'counting', beat: -1 });
  };

  const stopRecording = () => {
    metronome.stop();
    const taken = recorder.current.finish(now());
    if (rec.kind !== 'recording' || taken.length === 0) return setRec({ kind: 'idle' });
    setRec({ kind: 'review', notes: taken, zero: rec.zero, bpm: rec.bpm });
  };
  const stopRef = useRef(stopRecording);
  stopRef.current = stopRecording;

  // The timer: from the first note (or the first beat, with the click).
  useEffect(() => {
    if (rec.kind !== 'recording') return;
    const id = window.setInterval(() => {
      const from = rec.zero ?? recorder.current.firstOn;
      const s = from === undefined ? 0 : Math.max(0, now() - from);
      setSeconds(s);
      if (s >= MAX_SECONDS) stopRef.current();
    }, 250);
    return () => window.clearInterval(id);
  }, [rec]);

  useEffect(
    () => () => {
      metronome.stop();
      synth.stopScheduled();
    },
    [metronome],
  );

  return (
    <div className="free">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onBack}>
          <Icon name="back" size={20} />
          <span>Back</span>
        </button>
        <h1>Free play</h1>
        <span className="spacer" />
        {(rec.kind === 'idle' || live) && (
          <>
            <label className="pick" title="A click to keep in time while you record">
              Click
              <select value={click} onChange={(e) => setClick(e.target.value as Click)} disabled={live}>
                <option value="off">Off</option>
                <option value="slow">Slow</option>
                <option value="medium">Medium</option>
                <option value="fast">Fast</option>
              </select>
            </label>
            <button
              className={`btn small ghost rec-btn${live ? ' on' : ''}`}
              onClick={live ? stopRecording : startRecording}
              aria-pressed={live}
            >
              <Icon name="record" size={18} className="rec-dot" />
              {live ? <>Stop {rec.kind === 'recording' && formatTime(seconds)}</> : 'Record'}
            </button>
          </>
        )}
        <button className="btn small ghost" onClick={() => setShift(keys.shift - 1)} disabled={!keys.canLower}>
          <Icon name="back" size={18} /> Lower
        </button>
        <button className="btn small ghost" onClick={() => setShift(keys.shift + 1)} disabled={!keys.canHigher}>
          Higher <Icon name="next" size={18} />
        </button>
      </header>
      <div className="free-stage">
        {rec.kind === 'recording' && (
          <div className="rec-status">
            <span className="rec-light" />
            {rec.zero === undefined && recorder.current.count === 0 && notes.length === 0
              ? 'Ready! Recording starts with your first note.'
              : 'Recording. Press Stop when your song is finished.'}
          </div>
        )}
        {rec.kind === 'counting' ? (
          <div className="count-in" key={rec.beat}>
            {rec.beat < 0 ? 'Get ready' : rec.beat + 1}
          </div>
        ) : rec.kind === 'review' ? (
          <Review
            key={rec.notes.length}
            rec={rec}
            maker={maker}
            mySongs={mySongs}
            onRetry={startRecording}
            onCancel={() => setRec({ kind: 'idle' })}
            onSave={(song) => {
              onSave(song);
              setRec({ kind: 'saved', id: song.id });
            }}
          />
        ) : rec.kind === 'saved' ? (
          <div className="rec-card saved">
            <Icon name="check" size={36} />
            <h2>Saved to My songs!</h2>
            <p className="muted">Now you can learn it like any other song. Or give it to someone else to learn!</p>
            <div className="actions">
              <button className="btn ghost" onClick={() => setRec({ kind: 'idle' })}>
                Keep playing
              </button>
              <button className="btn primary" onClick={() => onOpenSong(rec.id)}>
                <Icon name="play" size={18} /> Play it now
              </button>
            </div>
          </div>
        ) : notes.length === 0 ? (
          <p className="muted big-hint">
            {rec.kind === 'recording' ? '' : 'Play anything! Press Record to make your own song.'}
          </p>
        ) : (
          <div className="bubbles">
            {notes.map((n) => (
              <span key={n} className="bubble" style={{ background: colourOf(n) }} title={noteNameWithOctave(n)}>
                {noteName(n)}
              </span>
            ))}
          </div>
        )}
      </div>
      <Keyboard low={low} high={high} marks={marks} names hints={hints} className="free-kb" />
    </div>
  );
}

function formatTime(s: number): string {
  const whole = Math.floor(s);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** A name for a new song that isn't taken yet: "Mia's song", "Mia's song 2"… */
function freshTitle(maker: string, mySongs: readonly Song[]): string {
  const base = `${maker}’s song`;
  const taken = new Set(mySongs.map((s) => s.title));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`)) return `${base} ${n}`;
}

interface ReviewProps {
  rec: { notes: TakenNote[]; zero?: number; bpm?: number };
  maker: string;
  mySongs: readonly Song[];
  onRetry: () => void;
  onCancel: () => void;
  onSave: (song: Song) => void;
}

/** After recording: listen, name it, pick the hand, save. */
function Review({ rec, maker, mySongs, onRetry, onCancel, onSave }: ReviewProps) {
  const [title, setTitle] = useState(() => freshTitle(maker, mySongs));
  const [hands, setHands] = useState<HandChoice>(() => suggestHand(rec.notes));
  const [listening, setListening] = useState(false);
  const listenTimer = useRef<number | null>(null);

  const song = useMemo(() => {
    try {
      return recordingToSong(rec.notes, {
        id: 'new',
        title,
        hands,
        bpm: rec.bpm,
        zero: rec.zero,
        beatsPerBar: BEATS_PER_BAR,
      });
    } catch {
      return null;
    }
  }, [rec, title, hands]);

  const stopListening = () => {
    synth.stopScheduled();
    if (listenTimer.current !== null) window.clearTimeout(listenTimer.current);
    setListening(false);
  };
  useEffect(() => stopListening, []);

  const listen = () => {
    if (!song) return;
    if (listening) return stopListening();
    synth.unlock();
    synth.stopScheduled();
    const spb = 60 / song.bpm;
    const t0 = synth.now() + 0.1;
    for (const n of song.notes) synth.playChord([n.midi], n.dur * spb * 0.95, t0 + n.start * spb, 80);
    setListening(true);
    listenTimer.current = window.setTimeout(() => setListening(false), (song.length * spb + 0.6) * 1000);
  };

  if (!song) {
    return (
      <div className="rec-card">
        <h2>No notes in that one</h2>
        <p className="muted">Press Record, then play your song.</p>
        <div className="actions">
          <button className="btn ghost" onClick={onCancel}>
            Back to playing
          </button>
          <button className="btn primary" onClick={onRetry}>
            <Icon name="record" size={18} /> Record again
          </button>
        </div>
      </div>
    );
  }

  const count = song.notes.length;
  return (
    <div className="rec-card">
      <div className="rec-art">
        <SongArt song={song} colour="#FF7AA2" />
      </div>
      <h2>Your song</h2>
      <p className="muted">
        {count} {count === 1 ? 'note' : 'notes'} · {formatTime((song.length * 60) / song.bpm)}
      </p>
      <label className="rec-field">
        <span>Name</span>
        <input className="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} />
      </label>
      <div className="rec-field">
        <span>Who plays it?</span>
        <div className="seg" role="group" aria-label="Who plays it?">
          {HAND_CHOICES.map((c) => (
            <button key={c.value} className={hands === c.value ? 'on' : ''} onClick={() => setHands(c.value)}>
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <div className="actions">
        <button className="btn ghost" onClick={listen}>
          <Icon name={listening ? 'pause' : 'sound'} size={18} /> {listening ? 'Stop' : 'Listen'}
        </button>
        <button
          className="btn ghost"
          onClick={() => {
            stopListening();
            onRetry();
          }}
        >
          <Icon name="restart" size={18} /> Try again
        </button>
        <button
          className="btn primary"
          onClick={() => {
            stopListening();
            const id = Math.random().toString(36).slice(2, 10);
            onSave({ ...song, id, madeBy: maker });
          }}
        >
          <Icon name="save" size={18} /> Save
        </button>
      </div>
    </div>
  );
}
