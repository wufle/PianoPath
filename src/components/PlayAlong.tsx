import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import { speak, speakLines, stopSpeaking } from '../audio/speech';
import { synth } from '../audio/synth';
import { bus, markAppSounding, micGate } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import { Engine, type Mode, type Practice, type Score } from '../music/engine';
import { BACKING_STYLES, buildBacking, isBackingStyle, type BackingStyle } from '../music/harmony';
import { layoutKeyboard } from '../music/keyboardLayout';
import { noteName } from '../music/notes';
import { bars, sliceEvents, sliceSong, troubleSpot, type Section } from '../music/practice';
import { restsFor } from '../music/notation';
import { songRange, type Hand, type Song } from '../music/song';
import { usePlayerState } from '../usePlayerState';
import { Confetti } from './Confetti';
import { Icon } from './Icon';
import { Keyboard, type KeyMark } from './Keyboard';
import { clefFor, drawStaff, staffColours, type StaffNote } from './staff';
import { HAND_COLOURS, drawWaterfall } from './waterfall';
import { JOKES, STREAKS, barNumbers, isFunMode, praiseFor, say } from '../audio/phrases';
import { useMidiPress } from '../input/useMidiPress';
import { MidiHint } from './MidiHint';

const GOOD = '#22B573';
const BAD = '#F2545B';
const NEUTRAL = '#B9C3DA';
/** Seconds stuck on a note before a hint, and before a second hint. */
const HINT_AFTER = 4;
const HINT_AGAIN = 10;

const isMode = (v: unknown): v is Mode => v === 'wait' || v === 'timed';
const isSpeed = (v: unknown): v is number => typeof v === 'number' && v >= 0.4 && v <= 1.5;
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

type Phase = 'ready' | 'playing' | 'paused' | 'done' | 'section-done';

interface Props {
  song: Song;
  intro?: string;
  practice?: Practice;
  /** Best stars so far on this song: note names switch off once it's mastered. */
  bestStars?: number;
  /** Called once each time the whole song is finished (not for "Listen" or practice loops). */
  onFinish: (score: Score) => void;
  /** Label and action for the button after finishing. */
  next: { label: string; go: () => void };
  /** Stars needed to move on (lessons); fewer means "have another go" instead of the next button. */
  passStars?: number;
}

interface Loop extends Section {
  speed: number;
  passes: number;
}

export function PlayAlong({
  song,
  intro,
  practice: initialPractice,
  bestStars = 0,
  onFinish,
  next,
  passStars = 0,
}: Props) {
  const passRef = useRef(passStars);
  passRef.current = passStars;
  const { settings, held, setKeysBase, touch, midi, theme } = useApp();
  const [mode, setMode] = usePlayerState<Mode>('mode', 'wait', isMode);
  const [speed, setSpeed] = usePlayerState('speed', 1, isSpeed);
  const [metronome, setMetronome] = usePlayerState('metronome', true, isBool);
  const [backingStyle, setBackingStyle] = usePlayerState<BackingStyle | 'off'>(
    'backingStyle',
    'pop',
    (v): v is BackingStyle | 'off' => v === 'off' || isBackingStyle(v),
  );
  const backingOn = backingStyle !== 'off';
  const [staffOn, setStaffOn] = usePlayerState('staff', true, isBool);
  // Names fade away once a song has three stars, so reading takes over.
  const mastered = bestStars >= 3;
  const [names, setNames] = useState(settings.showNames && !mastered);
  const defaultPractice: Practice = initialPractice ?? (song.hands.length > 1 ? 'both' : song.hands[0]!);
  const [practice, setPractice] = useState<Practice>(defaultPractice);
  const [phase, setPhase] = useState<Phase>('ready');
  const [demo, setDemo] = useState(false);
  const [score, setScore] = useState<Score | null>(null);
  const [praise, setPraise] = useState('');
  const [joke, setJoke] = useState<(typeof JOKES)[number] | null>(null);
  const [showPunchline, setShowPunchline] = useState(false);
  /** Notes hit in a row, for fun-mode shout-outs. */
  const streak = useRef(0);
  const [trouble, setTrouble] = useState<Section | null>(null);
  const [loop, setLoop] = useState<Loop | null>(null);
  const [targets, setTargets] = useState<{ midi: number; hand: Hand; finger?: number }[]>([]);
  const [autoLit, setAutoLit] = useState<Map<number, Hand>>(new Map());
  const [flash, setFlash] = useState<Map<number, 'good' | 'bad'>>(new Map());
  const [feedback, setFeedback] = useState<{ text: string; key: number; bad?: boolean } | null>(null);
  const [hint, setHint] = useState<{ midis: number[]; text: string; hand: Hand } | null>(null);

  const range = useMemo(() => songRange(song), [song]);
  const keys = useMemo(() => layoutKeyboard(range.low, range.high), [range]);
  const fullBacking = useMemo(
    () => buildBacking(song, backingStyle === 'off' ? 'classic' : backingStyle),
    [song, backingStyle],
  );
  const clef = useMemo(() => clefFor(song.hands, song.low), [song]);

  // What's being played: the whole song, or just the bars in a practice loop.
  const active = useMemo(() => {
    if (!loop) return { song, events: fullBacking.events, chords: fullBacking.chords };
    return {
      song: sliceSong(song, loop),
      events: sliceEvents(fullBacking.events, song, loop),
      chords: sliceEvents(fullBacking.chords, song, loop),
    };
  }, [song, loop, fullBacking]);
  const barStarts = useMemo(() => bars(active.song).map((b) => b.start), [active.song]);
  const rests = useMemo(() => restsFor(active.song), [active.song]);

  const engineRef = useRef<Engine | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const staffRef = useRef<HTMLCanvasElement>(null);
  const targetsKey = useRef('');
  const namesRef = useRef(names);
  namesRef.current = names;
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const stuck = useRef<{ key: string; since: number; level: number; wrongs: number }>({
    key: '',
    since: 0,
    level: 0,
    wrongs: 0,
  });
  const colours = useMemo(() => staffColours(), [theme]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Start playing as soon as the next reset happens (after leaving a practice loop). */
  const autoStart = useRef(false);

  useEffect(() => setKeysBase(range.low), [range.low, setKeysBase]);
  /** Things due in a moment: keys going out, the next practice pass, a punchline. */
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(
    () => () => {
      clearTimers();
      stopSpeaking();
      synth.stopScheduled();
    },
    [],
  );

  /** Build a fresh engine (shown paused at the start, before Play). */
  const reset = useCallback(
    (asDemo = false) => {
      clearTimers();
      synth.stopScheduled();
      engineRef.current = new Engine(active.song, {
        mode: asDemo ? 'wait' : mode,
        speed: loop && !asDemo ? loop.speed : speed,
        practice: asDemo ? 'none' : practice,
        backing: backingOn ? active.events : [],
      });
      setAutoLit(new Map());
      setFlash(new Map());
      setTargets([]);
      setHint(null);
      targetsKey.current = '';
      stuck.current = { key: '', since: 0, level: 0, wrongs: 0 };
      streak.current = 0;
    },
    [active, mode, speed, practice, backingOn, loop],
  );

  // Any change of options goes back to the start (practice loops restart themselves).
  useEffect(() => {
    reset();
    if (!loop) {
      setDemo(false);
      if (autoStart.current) {
        autoStart.current = false;
        setScore(null);
        setPhase('playing');
      } else setPhase('ready');
    }
  }, [reset]); // eslint-disable-line react-hooks/exhaustive-deps

  // Read the introduction aloud when the song opens.
  useEffect(() => {
    speak(say.songIntro(song.title, intro, mastered && settings.showNames));
  }, [song.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (asDemo: boolean) => {
    synth.unlock();
    stopSpeaking();
    reset(asDemo);
    setScore(null);
    setDemo(asDemo);
    setPhase('playing');
  };

  const stop = () => {
    synth.stopScheduled();
    setLoop(null);
    reset();
    setDemo(false);
    setPhase('ready');
  };

  const startLoop = (section: Section) => {
    const l = { ...section, speed: Math.min(0.7, speed), passes: 0 };
    setLoop(l);
    setScore(null);
    speak(say.practise(section.from, section.to));
    synth.unlock();
    setPhase('playing');
  };

  const togglePause = useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    if (phase === 'playing') {
      e.pause();
      synth.stopScheduled();
      setPhase('paused');
    } else if (phase === 'paused') {
      e.resume();
      setPhase('playing');
    }
  }, [phase]);

  // Pause when the tab is hidden; Space toggles pause.
  useEffect(() => {
    const onVis = () => document.hidden && phase === 'playing' && togglePause();
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && (phase === 'playing' || phase === 'paused')) {
        e.preventDefault();
        if (!e.repeat) togglePause();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('keydown', onKey);
    };
  }, [phase, togglePause]);

  /** Show, play and say the note(s) the player is stuck on. */
  const giveHint = useCallback((e: Engine) => {
    const t = e.targets().filter((n) => Math.abs(n.start - e.beat) < 0.7);
    if (t.length === 0) return;
    const first = t[0]!;
    const midis = t.map((n) => n.midi);
    synth.playChord(midis, 0.9, undefined, 70);
    midis.forEach((m) => markAppSounding(m, 0.9));
    const notes = t.map((n) => noteName(n.midi));
    const text = t.length === 1 && first.finger ? say.fingerHint(first.finger, notes[0]!) : say.lookFor(notes).trim();
    setHint({ midis, text, hand: first.hand });
    speak(text);
  }, []);

  // Animation loop: advance the engine, play the app's notes, draw.
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const e = engineRef.current;
      const canvas = canvasRef.current;
      if (!e || !canvas) return;
      const now = performance.now() / 1000;
      if (phase === 'playing') {
        if (demo) micGate.until = performance.now() + 600;
        for (const ev of e.update(now)) {
          if (ev.type === 'auto') {
            synth.playChord([ev.note.midi], Math.max(0.2, ev.seconds * 0.95), undefined, 75);
            markAppSounding(ev.note.midi, ev.seconds);
            const { midi: m, hand } = ev.note;
            setAutoLit((prev) => new Map(prev).set(m, hand));
            timers.current.push(
              window.setTimeout(
                () =>
                  setAutoLit((prev) => {
                    const nextMap = new Map(prev);
                    nextMap.delete(m);
                    return nextMap;
                  }),
                Math.max(150, ev.seconds * 1000 * 0.9),
              ),
            );
          } else if (ev.type === 'backing') {
            const b = ev.event;
            if (b.kind === 'kick' || b.kind === 'hat' || b.kind === 'snare' || b.kind === 'clap')
              synth.drum(b.kind, b.velocity);
            else {
              synth.playChord(b.midis, Math.max(0.3, ev.seconds * 0.98), undefined, b.velocity);
              b.midis.forEach((m) => markAppSounding(m, ev.seconds));
            }
          } else if (ev.type === 'beat') {
            // The click helps in timed mode; the backing beat replaces it when on.
            const clickOn = ev.beat < 0 || (metronome && !backingOn);
            if (!demo && e.opts.mode === 'timed' && clickOn) synth.click(ev.accent);
          } else if (ev.type === 'miss') {
            streak.current = 0;
            setFeedback({ text: 'Missed', key: Math.random(), bad: true });
          }
        }

        // Stuck in wait mode? Help after a few seconds.
        if (!demo && e.opts.mode === 'wait' && e.waiting) {
          const key = e
            .targets()
            .map((n) => n.id)
            .join(',');
          const st = stuck.current;
          if (st.key !== key) {
            stuck.current = { key, since: now, level: 0, wrongs: 0 };
            setHint(null);
          } else if (
            (st.level === 0 && now - st.since > HINT_AFTER) ||
            (st.level === 1 && now - st.since > HINT_AGAIN)
          ) {
            st.level++;
            giveHint(e);
          }
        }

        if (e.done) {
          if (demo) {
            reset();
            setDemo(false);
            setPhase('ready');
          } else if (loop) {
            // Practice loop: clean pass → faster; otherwise go again.
            const clean = e.clean;
            const nextSpeed = Math.min(1, Math.round((loop.speed + 0.1) * 10) / 10);
            if (clean && loop.speed >= 1) {
              setPhase('section-done');
              speak(say.gotIt);
            } else {
              setFeedback({ text: clean ? 'Faster!' : 'Again!', key: Math.random() });
              const nextLoop = { ...loop, speed: clean ? nextSpeed : loop.speed, passes: loop.passes + 1 };
              engineRef.current = null;
              timers.current.push(window.setTimeout(() => setLoop(nextLoop), 900));
            }
          } else {
            const s = e.score();
            setScore(s);
            setTrouble(troubleSpot(song, e.mistakes));
            setPhase('done');
            finishRef.current(s);
            // Not passed yet: the "nice try, again!" lines, not "you did it!".
            const options = praiseFor(s.stars < passRef.current ? 0 : s.stars);
            const line = options[Math.floor(Math.random() * options.length)]!;
            setPraise(line);
            // Fun mode: a surprise joke after about half the songs.
            const j = isFunMode() && Math.random() < 0.5 ? JOKES[Math.floor(Math.random() * JOKES.length)]! : null;
            setJoke(j);
            setShowPunchline(false);
            if (j) {
              speakLines([line, say.jokeIntro, j.setup, j.punchline], 800);
              timers.current.push(window.setTimeout(() => setShowPunchline(true), 6500));
            } else speak(line);
          }
        }
        const t = e.targets();
        const key = t.map((n) => n.id).join(',');
        if (key !== targetsKey.current) {
          targetsKey.current = key;
          setTargets(t.map((n) => ({ midi: n.midi, hand: n.hand, finger: n.finger })));
        }
      }
      drawWaterfall(canvas, e, keys, {
        names: namesRef.current,
        time: now,
        chords: backingOn ? active.chords : undefined,
      });
      const staff = staffRef.current;
      if (staff) {
        const targetIds = new Set(e.targets().map((n) => n.id));
        const notes: StaffNote[] = e.song.notes.map((n, i) => {
          const st = e.states[i]!;
          const state = st === 'pending' && targetIds.has(n.id) ? 'target' : st;
          return {
            midi: n.midi,
            start: n.start,
            dur: n.dur,
            state,
            colour: HAND_COLOURS[n.hand],
            hand: n.hand,
            ...(n.flat ? { flat: true } : {}),
          };
        });
        drawStaff(staff, { clef, notes, rests, beat: e.beat, barStarts, colours, playhead: true });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, demo, keys, metronome, backingOn, reset, loop, song, active, clef, barStarts, rests, colours, giveHint]);

  // The player's key presses.
  useEffect(() => {
    return bus.on((ev) => {
      if (ev.type === 'off') {
        setFlash((prev) => {
          if (!prev.has(ev.midi)) return prev;
          const m = new Map(prev);
          m.delete(ev.midi);
          return m;
        });
        return;
      }
      const e = engineRef.current;
      if (!e || phase !== 'playing' || demo) return;
      e.update(performance.now() / 1000);
      const r = e.press(ev.midi, { wholeChord: ev.source === 'mic' });
      if (r.type === 'early') return;
      setFlash((prev) => new Map(prev).set(ev.midi, r.type === 'hit' ? 'good' : 'bad'));
      if (r.type === 'hit') setHint(null);
      if (r.type === 'hit' && e.opts.mode === 'timed')
        setFeedback({ text: r.timing === 'perfect' ? 'Perfect!' : 'Good', key: Math.random() });
      // Fun mode: shout out streaks of right notes.
      if (r.type === 'hit') {
        streak.current++;
        const shout = isFunMode() ? STREAKS[streak.current] : undefined;
        if (shout) setFeedback({ text: shout, key: Math.random() });
      } else streak.current = 0;
      // Two wrong keys in a row on the same note: help straight away.
      if (r.type === 'wrong' && e.opts.mode === 'wait') {
        const st = stuck.current;
        st.wrongs++;
        if (st.wrongs >= 2 && st.level === 0) {
          st.level = 1;
          giveHint(e);
        }
      }
    });
  }, [phase, demo, giveHint]);

  // Any key on the MIDI keyboard presses the main button of whatever panel is showing.
  useMidiPress(
    phase === 'ready'
      ? () => start(false)
      : phase === 'paused'
        ? togglePause
        : phase === 'done'
          ? score && score.stars < passStars
            ? () => start(false)
            : next.go
          : phase === 'section-done'
            ? () => {
                autoStart.current = true;
                setLoop(null);
              }
            : null,
    phase,
    phase === 'done' || phase === 'section-done' ? 1800 : 700,
  );

  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    for (const t of targets) m.set(t.midi, { ring: HAND_COLOURS[t.hand], ...(t.finger ? { finger: t.finger } : {}) });
    hint?.midis.forEach((midi) => m.set(midi, { ...m.get(midi), ring: HAND_COLOURS[hint.hand], hint: true }));
    autoLit.forEach((hand, midi) => m.set(midi, { ...m.get(midi), fill: HAND_COLOURS[hand] }));
    held.forEach((midi) => {
      const f = flash.get(midi);
      m.set(midi, { ...m.get(midi), fill: f === 'good' ? GOOD : f === 'bad' ? BAD : NEUTRAL });
    });
    return m;
  }, [targets, autoLit, held, flash, hint]);

  const hints = useMemo(
    () => (!touch && midi.devices.length === 0 ? computerKeyLabels(range.low) : undefined),
    [touch, midi.devices.length, range.low],
  );

  const handName = (p: Practice) => (p === 'R' ? 'Right hand' : p === 'L' ? 'Left hand' : 'Both hands');
  const barsLabel = (s: Section) => {
    const [a, b] = barNumbers(s.from, s.to);
    return a === b ? `bar ${a}` : `bars ${a}–${b}`;
  };

  return (
    <div className="play">
      <div className="play-bar">
        <div className="seg" role="group" aria-label="Mode">
          <button
            className={mode === 'wait' ? 'on' : ''}
            onClick={() => setMode('wait')}
            title="The music waits for you"
          >
            <Icon name="turtle" size={18} /> Wait for me
          </button>
          <button
            className={mode === 'timed' ? 'on' : ''}
            onClick={() => setMode('timed')}
            title="Keep in time with the music"
          >
            <Icon name="metronome" size={18} /> Keep time
          </button>
        </div>
        {song.hands.length > 1 && (
          <div className="seg" role="group" aria-label="Hands">
            {(['L', 'both', 'R'] as const).map((p) => (
              <button key={p} className={practice === p ? 'on' : ''} onClick={() => setPractice(p)}>
                {p === 'L' ? 'Left' : p === 'R' ? 'Right' : 'Both'}
              </button>
            ))}
          </div>
        )}
        <div className="speed" aria-label="Speed">
          <button onClick={() => setSpeed(Math.max(0.4, Math.round((speed - 0.1) * 10) / 10))} aria-label="Slower">
            −
          </button>
          <span title="Speed">{Math.round((loop ? loop.speed : speed) * 100)}%</span>
          <button onClick={() => setSpeed(Math.min(1.5, Math.round((speed + 0.1) * 10) / 10))} aria-label="Faster">
            +
          </button>
        </div>
        <label className="chk">
          <input type="checkbox" checked={names} onChange={(e) => setNames(e.target.checked)} /> Note names
        </label>
        <label className="chk">
          <input type="checkbox" checked={staffOn} onChange={(e) => setStaffOn(e.target.checked)} /> Sheet music
        </label>
        <label className="pick">
          Beat
          <select value={backingStyle} onChange={(e) => setBackingStyle(e.target.value as BackingStyle | 'off')}>
            {BACKING_STYLES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
            <option value="off">Off</option>
          </select>
        </label>
        {mode === 'timed' && !backingOn && (
          <label className="chk">
            <input type="checkbox" checked={metronome} onChange={(e) => setMetronome(e.target.checked)} /> Click
          </label>
        )}
        <span className="spacer" />
        {(phase === 'playing' || phase === 'paused') && (
          <>
            <button className="btn ghost small" onClick={togglePause}>
              {phase === 'paused' ? <Icon name="play" size={16} /> : <Icon name="pause" size={16} />}
              {phase === 'paused' ? 'Continue' : 'Pause'}
            </button>
            <button className="btn ghost small" onClick={stop}>
              <Icon name="restart" size={16} /> Restart
            </button>
          </>
        )}
      </div>

      {staffOn && <canvas ref={staffRef} className={`staff-strip ${clef}`} aria-label="Sheet music" />}

      <div className="stage">
        <canvas ref={canvasRef} className="falls" />
        {feedback && (
          <div key={feedback.key} className={`pop ${feedback.bad ? 'bad' : ''}`}>
            {feedback.text}
          </div>
        )}
        {hint && phase === 'playing' && (
          <div className="hint-bubble" style={{ '--ring': HAND_COLOURS[hint.hand] } as React.CSSProperties}>
            {hint.text}
          </div>
        )}
        {demo && phase === 'playing' && (
          <div className="badge">
            <Icon name="ear" size={18} /> Listening… <button onClick={stop}>Stop</button>
          </div>
        )}
        {loop && (phase === 'playing' || phase === 'paused') && (
          <div className="badge">
            <Icon name="restart" size={16} /> Practising {barsLabel(loop)} · {Math.round(loop.speed * 100)}%
            {loop.passes > 0 && ` · try ${loop.passes + 1}`}
            <button onClick={stop}>Done</button>
          </div>
        )}

        {phase === 'ready' && (
          <div className="overlay">
            <div className="panel">
              <h2>{song.title}</h2>
              {intro && <p className="intro">{intro}</p>}
              {mastered && settings.showNames && (
                <p className="tip">You know this one! Note names are hidden. Read the notes on the lines.</p>
              )}
              <p className="rotate-hint">
                <Icon name="rotate" size={18} /> Turn your device sideways for bigger keys
              </p>
              <p className="sub">
                {handName(practice)} · {mode === 'wait' ? 'The music waits for you' : 'Keep in time'} ·{' '}
                {Math.round(speed * 100)}% speed
              </p>
              <div className="row">
                <button className="btn primary big" onClick={() => start(false)} autoFocus>
                  <Icon name="play" size={18} /> Play
                </button>
                <button className="btn ghost big" onClick={() => start(true)}>
                  <Icon name="ear" size={18} /> Listen first
                </button>
              </div>
              <MidiHint />
            </div>
          </div>
        )}

        {phase === 'paused' && (
          <div className="overlay">
            <div className="panel">
              <h2>Paused</h2>
              <div className="row">
                <button className="btn primary big" onClick={togglePause} autoFocus>
                  <Icon name="play" size={18} /> Continue
                </button>
                <button className="btn ghost big" onClick={stop}>
                  <Icon name="restart" size={18} /> Start over
                </button>
              </div>
              <MidiHint />
            </div>
          </div>
        )}

        {phase === 'section-done' && loop && (
          <div className="overlay">
            <Confetti count={40} />
            <div className="panel">
              <h2>You've got it!</h2>
              <p className="intro">
                You played {barsLabel(loop)} at full speed with no mistakes. Now try the whole song.
              </p>
              <div className="row">
                <button
                  className="btn primary big"
                  onClick={() => {
                    autoStart.current = true;
                    setLoop(null);
                  }}
                  autoFocus
                >
                  <Icon name="play" size={18} /> Play the whole song
                </button>
              </div>
            </div>
          </div>
        )}

        {phase === 'done' && score && (
          <div className="overlay">
            {score.stars >= 2 && <Confetti />}
            <div className="panel results">
              <div className="stars" aria-label={`${score.stars} stars`}>
                {[1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={i <= score.stars ? 'star on' : 'star'}
                    style={{ animationDelay: `${i * 0.25}s` }}
                  >
                    <Icon name="star" size={64} />
                  </span>
                ))}
              </div>
              <h2>{praise}</h2>
              <p className="sub">
                {score.hits} of {score.total} notes
                {score.wrong > 0 && ` · ${score.wrong} wrong key${score.wrong === 1 ? '' : 's'}`}
                {mode === 'timed' && ` · ${score.perfect} perfect`}
              </p>
              {joke && (
                <button className="joke" onClick={() => setShowPunchline(true)}>
                  <small>Joke time!</small>
                  <span>{joke.setup}</span>
                  {showPunchline ? <strong>{joke.punchline}</strong> : <em>Tap for the answer</em>}
                </button>
              )}
              {score.stars < passStars && (
                <p className="tip need-stars">You need {passStars} stars to pass this lesson. Have another go!</p>
              )}
              {trouble ? (
                <p className="tip">
                  The trickiest part was {barsLabel(trouble)}. Practise just that bit, slowly at first.
                </p>
              ) : (
                score.stars === 3 &&
                mode === 'wait' && <p className="tip">Ready for a challenge? Try Keep time mode.</p>
              )}
              <div className="row">
                {trouble && (
                  <button className="btn ghost big" onClick={() => startLoop(trouble)}>
                    <Icon name="restart" size={18} /> Practise {barsLabel(trouble)}
                  </button>
                )}
                {score.stars < passStars ? (
                  <button className="btn primary big" onClick={() => start(false)} autoFocus>
                    <Icon name="restart" size={18} /> Try again
                  </button>
                ) : (
                  <>
                    <button className="btn ghost big" onClick={() => start(false)}>
                      <Icon name="restart" size={18} /> Play again
                    </button>
                    <button className="btn primary big" onClick={next.go} autoFocus>
                      {next.label} <Icon name="next" size={18} />
                    </button>
                  </>
                )}
              </div>
              <MidiHint />
            </div>
          </div>
        )}
      </div>

      <Keyboard low={range.low} high={range.high} marks={marks} names={names} hints={hints} className="play-kb" />
    </div>
  );
}
