/** Rhythm and listening games used as lesson steps. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import { speak, stopSpeaking } from '../audio/speech';
import { synth } from '../audio/synth';
import { bus, markAppSounding, micGate } from '../input/bus';
import { checkCopy, copyRound, higherLowerRound } from '../music/ear';
import { judgeRhythm, onsets, parseRhythm, type RhythmResult } from '../music/rhythm';
import { songRange } from '../music/song';
import { Icon } from './Icon';
import { Keyboard, type KeyMark } from './Keyboard';
import { say } from '../audio/phrases';
import { useMidiPress } from '../input/useMidiPress';
import { MidiHint } from './MidiHint';

const GOOD = '#22B573';
const BAD = '#F2545B';
const NEUTRAL = '#B9C3DA';

function DoneCard({ title, text, onDone }: { title: string; text: string; onDone: () => void }) {
  useEffect(() => speak(say.doneLine({ title, text })), [title, text]);
  useMidiPress(onDone);
  return (
    <div className="cards">
      <div className="card">
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <div className="row center">
        <button className="btn primary big" onClick={onDone} autoFocus>
          Next <Icon name="next" size={18} />
        </button>
      </div>
      <MidiHint />
    </div>
  );
}

/* ---------------- Rhythm ---------------- */

/** What to say for each length: long notes are a held "too". */
const SYLLABLE: Record<number, string> = {
  0.5: 'ti',
  1: 'ta',
  1.5: 'ta-i',
  2: 'too-oo',
  3: 'too-oo-oo',
  4: 'too-oo-oo-oo',
};

type RhythmPhase = 'ready' | 'count-a' | 'listen' | 'count-b' | 'tap' | 'result';

interface RhythmProps {
  game: 'beat' | 'copy';
  patterns: string[];
  bpm: number;
  /** Beats in a bar: 4, or 3 for waltz time. */
  beatsPerBar?: number;
  onDone: () => void;
}

/**
 * "beat": tap along with the click. "copy": the app plays a rhythm, then the
 * player taps it back. Any key, the big pad or the space bar counts as a tap.
 */
export function RhythmStep({ game, patterns, bpm, beatsPerBar = 4, onDone }: RhythmProps) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<RhythmPhase>('ready');
  const [pos, setPos] = useState(0); // beats into the current phase
  const [result, setResult] = useState<RhythmResult | null>(null);
  const [taps, setTaps] = useState<number[]>([]);
  const [complete, setComplete] = useState(false);
  const pattern = useMemo(() => parseRhythm(patterns[index] ?? 'q'), [patterns, index]);
  const expected = useMemo(() => onsets(pattern), [pattern]);
  const spb = 60 / bpm;
  const run = useRef<{ perfStart: number; tapStart: number; taps: number[]; raf: number } | null>(null);

  const intro = say.rhythmIntro[game];
  useEffect(() => {
    speak(intro);
    return () => {
      stopSpeaking();
      if (!run.current) return;
      // Leaving part-way: the clicks ahead are already booked, and the microphone is paused for them.
      cancelAnimationFrame(run.current.raf);
      run.current = null;
      synth.stopScheduled();
      micGate.until = performance.now() + 250;
    };
  }, [intro]);

  // Segments of the run, in beats from the start.
  const segments = useMemo(() => {
    const L = Math.ceil(pattern.length);
    // Count in for one bar (two short bars in waltz time).
    const count = beatsPerBar < 4 ? beatsPerBar * 2 : beatsPerBar;
    const list: { phase: RhythmPhase; start: number; len: number }[] = [];
    let t = 0;
    if (game === 'copy') {
      list.push({ phase: 'count-a', start: t, len: count });
      t += count;
      list.push({ phase: 'listen', start: t, len: L });
      t += L;
    }
    list.push({ phase: 'count-b', start: t, len: count });
    t += count;
    list.push({ phase: 'tap', start: t, len: L });
    return list;
  }, [game, pattern.length, beatsPerBar]);

  const go = useCallback(() => {
    stopSpeaking();
    synth.unlock();
    setResult(null);
    setTaps([]);
    const lead = 0.25;
    const audioStart = synth.now() + lead;
    const perfStart = performance.now() / 1000 + lead;
    const total = segments.reduce((m, s) => Math.max(m, s.start + s.len), 0);
    const tapSeg = segments.find((s) => s.phase === 'tap')!;
    // Clicks all the way through; the bar's first beat is accented.
    for (let b = 0; b < total; b++) synth.click(b % beatsPerBar === 0, audioStart + b * spb);
    const listen = segments.find((s) => s.phase === 'listen');
    if (listen) {
      for (const n of pattern.notes) {
        if (n.rest) continue;
        synth.playChord([72], Math.min(0.45, n.dur * spb * 0.85), audioStart + (listen.start + n.start) * spb, 95);
      }
      markAppSounding(72, (listen.start + listen.len) * spb);
    }
    // The microphone shouldn't hear the clicks as taps.
    micGate.until = performance.now() + total * spb * 1000 + 500;
    run.current = { perfStart, tapStart: perfStart + tapSeg.start * spb, taps: [], raf: 0 };

    const tick = () => {
      const r = run.current;
      if (!r) return;
      const beat = (performance.now() / 1000 - r.perfStart) / spb;
      if (beat >= total + 0.4) {
        const res = judgeRhythm(expected, r.taps, bpm);
        setResult(res);
        setTaps([...r.taps]);
        setPhase('result');
        speak(res.passed ? say.rhythmPass : say.rhythmFail);
        run.current = null;
        return;
      }
      const seg = [...segments].reverse().find((s) => beat >= s.start) ?? segments[0]!;
      setPhase(beat < 0 ? segments[0]!.phase : seg.phase);
      setPos(Math.max(0, beat - seg.start));
      r.raf = requestAnimationFrame(tick);
    };
    setPhase(segments[0]!.phase);
    run.current.raf = requestAnimationFrame(tick);
  }, [segments, pattern, expected, bpm, spb, beatsPerBar]);

  const tap = useCallback(() => {
    const r = run.current;
    if (!r) return;
    const t = performance.now() / 1000 - r.tapStart;
    // Only taps in (or just around) the tap window count.
    if (t > -0.3) {
      r.taps.push(t);
      setTaps([...r.taps]);
    }
  }, []);

  useEffect(() => {
    const off = bus.on((e) => e.type === 'on' && tap());
    const onKey = (e: KeyboardEvent) => {
      // Only during a run: before and after it, Space presses the button that has the focus.
      if (e.code === 'Space' && run.current) {
        e.preventDefault();
        if (!e.repeat) tap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      off();
      window.removeEventListener('keydown', onKey);
    };
  }, [tap]);

  const nextPattern = () => {
    if (index + 1 < patterns.length) {
      setIndex(index + 1);
      setPhase('ready');
      setResult(null);
      setTaps([]);
    } else setComplete(true);
  };
  // Any key starts, moves on after a pass, or tries again after a miss.
  useMidiPress(
    complete ? null : phase === 'ready' ? go : phase === 'result' && result ? (result.passed ? nextPattern : go) : null,
    `${phase}-${index}`,
    phase === 'result' ? 1200 : 700,
  );

  if (complete) return <DoneCard {...say.done.rhythm} onDone={onDone} />;

  const counting = phase === 'count-a' || phase === 'count-b';
  const moving = phase === 'listen' || phase === 'tap';
  const title =
    phase === 'ready'
      ? game === 'beat'
        ? 'Keep the beat'
        : 'Copy the rhythm'
      : phase === 'count-a'
        ? 'Listen…'
        : phase === 'listen'
          ? 'Listen…'
          : phase === 'count-b'
            ? 'Get ready…'
            : phase === 'tap'
              ? 'Your turn!'
              : result?.passed
                ? 'Great rhythm!'
                : 'Nearly!';

  return (
    <div className="rhythm">
      <div className="find-top">
        <h2 className="prompt">{title}</h2>
        {phase === 'ready' && <p className="game-intro">{intro}</p>}
        <div className="count">
          {Array.from({ length: beatsPerBar }, (_, i) => i + 1).map((n) => (
            <span key={n} className={(counting || moving) && Math.floor(pos % beatsPerBar) + 1 === n ? 'on' : ''}>
              {n}
            </span>
          ))}
        </div>
        <div className="blocks" style={{ '--len': pattern.length } as React.CSSProperties}>
          {pattern.notes.map((n, i) => {
            const k = expected.indexOf(n.start);
            const lit = moving && !n.rest && pos >= n.start && pos < n.start + n.dur;
            const res = result && !n.rest ? (result.offsets[k] !== null ? 'hit' : 'miss') : '';
            return (
              <span
                key={i}
                className={`block${n.rest ? ' rest' : ''}${lit ? ' lit' : ''} ${res}`}
                style={{ flexGrow: n.dur }}
              >
                {n.rest ? 'rest' : (SYLLABLE[n.dur] ?? 'ta')}
              </span>
            );
          })}
          {phase === 'result' &&
            taps.map((t, i) => (
              <i key={i} className="tap-dot" style={{ left: `${(t / spb / pattern.length) * 100}%` }} />
            ))}
          {moving && <b className="cursor" style={{ left: `${(pos / pattern.length) * 100}%` }} />}
        </div>
        <p className="progress-text">
          {index + 1} of {patterns.length}
        </p>
      </div>
      <div className="rhythm-actions">
        {phase === 'ready' && (
          <div className="stack">
            <button className="btn primary big" onClick={go} autoFocus>
              <Icon name="play" size={18} /> Start
            </button>
            <MidiHint />
          </div>
        )}
        {(counting || moving) && (
          <button
            className="tap-pad"
            onPointerDown={(e) => {
              e.preventDefault();
              tap();
            }}
          >
            <Icon name="drum" size={36} />
            Tap here or any key
          </button>
        )}
        {phase === 'result' && result && (
          <div className="row center">
            <button className="btn ghost big" onClick={go}>
              <Icon name="restart" size={18} /> Try again
            </button>
            {result.passed && (
              <button className="btn primary big" onClick={nextPattern} autoFocus>
                Next <Icon name="next" size={18} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- Listening ---------------- */

interface EarProps {
  game: 'higher' | 'copy';
  rounds: number;
  pool: number[];
  length?: number;
  minGap?: number;
  onDone: () => void;
}

export function EarStep(props: EarProps) {
  return props.game === 'higher' ? <HigherLower {...props} /> : <CopyMe {...props} />;
}

function HigherLower({ rounds, pool, minGap = 5, onDone }: EarProps) {
  const [round, setRound] = useState(0);
  const [pair, setPair] = useState<[number, number]>(() => higherLowerRound(Math.random, pool, minGap));
  const [playing, setPlaying] = useState<0 | 1 | 2>(0);
  const [answer, setAnswer] = useState<'right' | 'wrong' | null>(null);
  /** The two notes have been played at least once, so there's something to answer. */
  const [heard, setHeard] = useState(false);
  const [complete, setComplete] = useState(false);
  const timers = useRef<number[]>([]);

  const play = useCallback((p: [number, number]) => {
    synth.unlock();
    timers.current.forEach(clearTimeout);
    setHeard(true);
    const t0 = synth.now() + 0.15;
    synth.playChord([p[0]], 0.8, t0, 90);
    synth.playChord([p[1]], 0.8, t0 + 1, 90);
    setPlaying(1);
    timers.current = [window.setTimeout(() => setPlaying(2), 1150), window.setTimeout(() => setPlaying(0), 2000)];
  }, []);

  useEffect(() => {
    speak(say.higherIntro);
    timers.current = [window.setTimeout(() => play(pair), 3200)];
    return () => {
      timers.current.forEach(clearTimeout);
      stopSpeaking();
      synth.stopScheduled();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (higher: boolean) => {
    if (answer || playing || !heard) return;
    const correct = pair[1] > pair[0] === higher;
    setAnswer(correct ? 'right' : 'wrong');
    const dir = pair[1] > pair[0] ? 'higher' : 'lower';
    speak(say.higherAnswer(correct, dir === 'higher'));
    timers.current.push(
      window.setTimeout(() => {
        setAnswer(null);
        if (!correct) {
          play(pair); // hear it again, then try again
          return;
        }
        if (round + 1 >= rounds) {
          setComplete(true);
          return;
        }
        const next = higherLowerRound(Math.random, pool, minGap);
        setRound(round + 1);
        setPair(next);
        play(next);
      }, 1700),
    );
  };

  if (complete) return <DoneCard {...say.done.higher} onDone={onDone} />;

  return (
    <div className="ear">
      <div className="find-top">
        <h2 className="prompt">Is the second note higher or lower?</h2>
        <div className="two-notes">
          <span className={playing === 1 ? 'on' : ''}>1</span>
          <span className={playing === 2 ? 'on' : ''}>2</span>
        </div>
        <p className={`msg ${answer === 'right' ? 'good' : answer === 'wrong' ? 'bad' : ''}`}>
          {answer === 'right' ? 'Yes!' : answer === 'wrong' ? 'Not quite. Listen again!' : ' '}
        </p>
        <div className="row center">
          <button className="btn big answer up" onClick={() => choose(true)} disabled={!!playing || !!answer || !heard}>
            <Icon name="up" size={22} /> Higher
          </button>
          <button
            className="btn big answer down"
            onClick={() => choose(false)}
            disabled={!!playing || !!answer || !heard}
          >
            <Icon name="down" size={22} /> Lower
          </button>
        </div>
        <button className="link" onClick={() => play(pair)} disabled={!!playing || !!answer}>
          <Icon name="ear" size={16} /> Hear it again
        </button>
        <div className="dots">
          {Array.from({ length: rounds }, (_, i) => (
            <span key={i} className={i <= round ? 'on' : ''} />
          ))}
        </div>
      </div>
    </div>
  );
}

function CopyMe({ rounds, pool, length = 3, onDone }: EarProps) {
  const { held } = useApp();
  const range = useMemo(() => songRange({ low: Math.min(...pool), high: Math.max(...pool) }), [pool]);
  const [round, setRound] = useState(0);
  const [tune, setTune] = useState(() => copyRound(Math.random, pool, length));
  const [played, setPlayedState] = useState<number[]>([]);
  // Kept outside React too, so two quick notes in a row both count.
  const playedRef = useRef<number[]>([]);
  const setPlayed = useCallback((notes: number[]) => {
    playedRef.current = notes;
    setPlayedState(notes);
  }, []);
  /** Between a finished try and the next one: keys don't count. */
  const answered = useRef(false);
  const [listening, setListening] = useState(true); // app is playing the tune (or about to, at the start)
  const [showKeys, setShowKeys] = useState(false); // light keys while playing (after a mistake)
  const [lit, setLit] = useState<number | null>(null);
  const [status, setStatus] = useState<'right' | 'wrong' | null>(null);
  const [wrongKey, setWrongKey] = useState<number | null>(null);
  const [complete, setComplete] = useState(false);
  const timers = useRef<number[]>([]);

  const play = useCallback(
    (t: number[], reveal: boolean) => {
      synth.unlock();
      timers.current.forEach(clearTimeout);
      timers.current = [];
      answered.current = false;
      setPlayed([]);
      setListening(true);
      setShowKeys(reveal);
      const gap = 0.65;
      const t0 = synth.now() + 0.2;
      t.forEach((m, i) => {
        synth.playChord([m], 0.55, t0 + i * gap, 90);
        timers.current.push(window.setTimeout(() => setLit(m), 200 + i * gap * 1000));
        timers.current.push(window.setTimeout(() => setLit(null), 200 + i * gap * 1000 + 450));
        markAppSounding(m, 0.2 + i * gap + 0.6);
      });
      micGate.until = performance.now() + (t.length * gap + 0.4) * 1000;
      timers.current.push(window.setTimeout(() => setListening(false), 250 + t.length * gap * 1000));
    },
    [setPlayed],
  );

  useEffect(() => {
    speak(say.copyIntro);
    timers.current = [window.setTimeout(() => play(tune, false), 2600)];
    return () => {
      timers.current.forEach(clearTimeout);
      stopSpeaking();
      synth.stopScheduled();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () =>
      bus.on((e) => {
        if (e.type !== 'on' || listening || answered.current) return;
        const next = [...playedRef.current, e.midi];
        const check = checkCopy(tune, next);
        setPlayed(next);
        answered.current = check === 'wrong' || check === 'correct';
        if (check === 'wrong') {
          setStatus('wrong');
          setWrongKey(e.midi);
          speak(say.copyWrong);
          timers.current.push(
            window.setTimeout(() => {
              setStatus(null);
              setWrongKey(null);
              play(tune, true);
            }, 1500),
          );
        } else if (check === 'correct') {
          setStatus('right');
          speak(say.copyRight[round % 3]!);
          timers.current.push(
            window.setTimeout(() => {
              setStatus(null);
              if (round + 1 >= rounds) {
                setComplete(true);
                return;
              }
              const t = copyRound(Math.random, pool, length);
              setRound(round + 1);
              setTune(t);
              play(t, false);
            }, 1500),
          );
        }
      }),
    [listening, setPlayed, tune, round, rounds, pool, length, play],
  );

  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    pool.forEach((k) => m.set(k, { ring: '#B9C3DA' }));
    if (lit !== null && showKeys) m.set(lit, { fill: '#3E8EF7' });
    held.forEach((k) => m.set(k, { fill: k === wrongKey ? BAD : status === 'right' ? GOOD : NEUTRAL }));
    return m;
  }, [pool, lit, showKeys, held, wrongKey, status]);

  if (complete) return <DoneCard {...say.done.copy} onDone={onDone} />;

  return (
    <div className="find">
      <div className="find-top">
        <h2 className="prompt">{listening ? 'Listen…' : 'Now you play it!'}</h2>
        <div className="dots big">
          {tune.map((_, i) => (
            <span key={i} className={i < played.length && status !== 'wrong' ? 'on' : ''} />
          ))}
        </div>
        <p className={`msg ${status === 'right' ? 'good' : status === 'wrong' ? 'bad' : ''}`}>
          {status === 'right' ? 'Yes! Perfect copy!' : status === 'wrong' ? 'Not quite. Listen again!' : ' '}
        </p>
        <button className="link" onClick={() => play(tune, false)} disabled={listening || !!status}>
          <Icon name="ear" size={16} /> Hear it again
        </button>
        <p className="progress-text">
          Round {round + 1} of {rounds} · The notes are on the grey keys
        </p>
      </div>
      <Keyboard low={range.low} high={range.high} marks={marks} className="find-kb" />
    </div>
  );
}
