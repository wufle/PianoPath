import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import { STREAKS, praiseFor, say } from '../audio/phrases';
import { speak, stopSpeaking } from '../audio/speech';
import { synth } from '../audio/synth';
import { TrainSound } from '../audio/trainSound';
import { bus } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import { useMidiPress } from '../input/useMidiPress';
import {
  HABIT_TIPS,
  MAX_SPEAKERS,
  STOP_BEATS,
  TRAIN_LEVELS,
  TrainGame,
  countIn,
  habitOf,
  isTrainRecords,
  trackPosition,
  withBestRide,
  type Rating,
  type TrainEvent,
  type TrainLevel,
  type TrainRecords,
} from '../music/train';
import { TRAIN_TUNES, ringNote } from '../music/trainTunes';
import { usePlayerState } from '../usePlayerState';
import { Confetti } from './Confetti';
import { Stars } from './Home';
import { Icon } from './Icon';
import { Keyboard, type KeyMark } from './Keyboard';
import { MidiHint } from './MidiHint';
import { EARLY_COLOUR, LATE_COLOUR, TrainFx, drawTrainScene } from './trainDraw';
import { LOOKS } from './trainScenery';
import './trainDriver.css';

const LOW = 60;
const HIGH = 72;
const NEUTRAL = '#B9C3DA';
const KEY_COLOUR: Record<Rating | 'extra', string> = {
  perfect: '#22B573',
  good: '#22B573',
  early: EARLY_COLOUR,
  late: LATE_COLOUR,
  extra: EARLY_COLOUR,
};
/** Seconds for the roar and the horn before the click starts counting in. */
const HORN_TIME = 0.95;

/** How late presses arrive on this device, learnt on the last ride (the microphone is slower). */
const learntLag = { keys: 0, mic: 0.06 };

const calmMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Runaway Train: pick a journey, then outrun what is behind you with a steady beat. */
export default function TrainDriver({ onBack }: { onBack: () => void }) {
  const { theme } = useApp();
  const [records, setRecords] = usePlayerState<TrainRecords>('train', {}, isTrainRecords);
  const [levelIndex, setLevelIndex] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const colourOf = (i: number) => theme.units[i % theme.units.length]!;
  const inMenu = levelIndex === null;
  const isNew = Object.keys(records).length === 0;

  // Newcomers get the idea read out, for children who can't read it yet.
  useEffect(() => {
    if (!inMenu || !isNew) return;
    speak(say.trainIntro);
    return stopSpeaking;
  }, [inMenu, isNew]);

  if (levelIndex === null) {
    return (
      <div className="train">
        <header className="lesson-head">
          <button className="icon-btn" onClick={onBack}>
            <Icon name="back" size={20} />
            <span>Home</span>
          </button>
          <h1>Runaway Train</h1>
        </header>
        <main className="train-menu">
          <p className="train-how">
            Something is chasing your train, and only a steady beat keeps you ahead of it. Press any key each time the
            chimney reaches a ring. In the tunnels the click stops. You don’t. White keys fit the tune.
          </p>
          <div className="tiles">
            {TRAIN_LEVELS.map((level, i) => {
              const best = records[level.id];
              return (
                <button
                  key={level.id}
                  className="tile train-tile"
                  style={{ '--unit': colourOf(i) } as React.CSSProperties}
                  onClick={() => {
                    setLevelIndex(i);
                    setRound((r) => r + 1);
                  }}
                >
                  <span className="art train-thumb">
                    <Thumb level={level} colour={colourOf(i)} />
                    <span className="level-num">{i + 1}</span>
                  </span>
                  <span className="title">{level.title}</span>
                  <span className="blurb">{level.blurb}</span>
                  <span className="meta">
                    <Stars n={best?.stars ?? 0} size={14} />
                    {best && best.steady > 0 && <span className="tag">{best.steady}% steady</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </main>
      </div>
    );
  }

  const level = TRAIN_LEVELS[levelIndex]!;
  const go = (i: number) => {
    setLevelIndex(i);
    setRound((r) => r + 1);
  };
  return (
    <Ride
      key={round}
      level={level}
      colour={colourOf(levelIndex)}
      best={records[level.id]?.steady ?? 0}
      onFinish={(stars, steady) => setRecords((r) => withBestRide(r, level.id, stars, steady))}
      onAgain={() => setRound((r) => r + 1)}
      onNext={TRAIN_LEVELS[levelIndex + 1] ? () => go(levelIndex + 1) : undefined}
      onLevels={() => setLevelIndex(null)}
    />
  );
}

/** A still picture of the journey, drawn by the game itself. */
function Thumb({ level, colour }: { level: TrainLevel; colour: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const game = new TrainGame(level);
      const fx = new TrainFx(true);
      fx.gap = 0;
      fx.blast(4);
      fx.time = 5;
      drawTrainScene(
        canvas,
        { level, game, pos: 5.3, speed: 1, colour, lead: countIn(level), beat: 0.4, bare: true },
        fx,
      );
    };
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [level, colour]);
  return <canvas ref={ref} aria-hidden />;
}

/** Note values for the signs: how far apart the hits are. */
function NoteSign({ every }: { every: number }) {
  const head = (x: number, open: boolean) => (
    <ellipse
      cx={x}
      cy={24}
      rx={5.4}
      ry={3.9}
      transform={`rotate(-20 ${x} 24)`}
      fill={open ? 'none' : 'currentColor'}
      stroke="currentColor"
      strokeWidth={2}
    />
  );
  const stem = (x: number) => <rect x={x + 4} y={4} width={2} height={19} fill="currentColor" />;
  return (
    <svg viewBox={every === 0.5 ? '0 0 38 32' : '0 0 26 32'} height={34} aria-hidden>
      {head(9, every >= 2)}
      {stem(9)}
      {every === 3 && <circle cx={20.5} cy={23} r={2} fill="currentColor" />}
      {every === 0.5 && (
        <>
          {head(26, false)}
          {stem(26)}
          <rect x={13} y={3} width={19} height={4.4} fill="currentColor" />
        </>
      )}
    </svg>
  );
}

const EVERY_TEXT: Record<number, string> = {
  0.5: 'Two fast hits in every beat',
  1: 'One hit on every beat',
  2: 'One hit, then hold for 2',
  3: 'One hit, then hold for 3',
};

const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);

interface Board {
  text: string;
  tone: 'sign' | 'dark' | 'good' | 'bad';
  every?: number;
  /** Beat when it goes away. */
  until: number;
}

function boardFor(e: TrainEvent, beat: number): Board | null {
  if (e.type !== 'tunnelOut') return null;
  const until = beat + 5;
  switch (e.result) {
    case 'onTime':
      return { text: 'Dead on the beat. In the dark. Nice.', tone: 'good', until };
    case 'early':
      return { text: 'Too early! The dark made you rush.', tone: 'bad', until };
    case 'late':
      return { text: 'Too late! The dark slowed you down.', tone: 'bad', until };
    case 'lost':
      return { text: 'Too quiet in there. Keep hitting, even blind!', tone: 'bad', until };
  }
}

interface RideProps {
  level: TrainLevel;
  colour: string;
  best: number;
  onFinish: (stars: number, steady: number) => void;
  onAgain: () => void;
  onNext?: () => void;
  onLevels: () => void;
}

type Phase = 'ready' | 'play' | 'paused' | 'done';

function Ride({ level, colour, best, onFinish, onAgain, onNext, onLevels }: RideProps) {
  const { held, setKeysBase, touch, midi, mic, settings } = useApp();
  const listening = mic.status === 'on';
  const lagKind = listening ? 'mic' : 'keys';
  const [bestBefore] = useState(best);
  const game = useMemo(() => new TrainGame(level, learntLag[lagKind]), [level]); // eslint-disable-line react-hooks/exhaustive-deps
  const sound = useMemo(() => new TrainSound(level), [level]);
  const fx = useMemo(() => new TrainFx(calmMotion()), []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lead = countIn(level);
  const [phase, setPhase] = useState<Phase>('ready');
  const phaseRef = useRef<Phase>('ready');
  phaseRef.current = phase;
  const [board, setBoard] = useState<Board | null>(null);
  const boardRef = useRef<Board | null>(null);
  const show = useCallback((b: Board | null) => {
    boardRef.current = b;
    setBoard(b);
  }, []);
  /** The number being counted in, or null. */
  const [count, setCount] = useState<number | null>(null);
  const [flash, setFlash] = useState<{ midi: number; colour: string } | null>(null);
  const [, setTick] = useState(0);

  /** The ride's clock: when beat 0 is (performance.now()), and the beat playing starts from. */
  const clock = useRef({ zero: 0, from: 0 });
  /** Where the train is drawn, which glides when the clock jumps back after a pause. */
  const place = useRef({ pos: -lead / 2, speed: 0, glideFrom: 0, glideAt: -Infinity });
  const caughtAt = useRef<number | null>(null);
  /** The beat the band comes crashing back in on, after a tunnel. */
  const dropAt = useRef(Infinity);
  const announced = useRef(new Set<number>());
  const lastCount = useRef<number | null>(null);
  // The screen above draws again with every key, so keep its callback out of the loop's effect.
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const timeNow = () => (performance.now() - clock.current.zero) / 1000;

  useEffect(() => setKeysBase(LOW), [setKeysBase]);
  useEffect(() => {
    speak(say.trainTips[level.id]!);
    return stopSpeaking;
  }, [level.id]);
  useEffect(() => {
    sound.prepare();
    const off = synth.onStateChange(() => sound.prepare());
    return () => {
      off();
      sound.dispose();
    };
  }, [sound]);
  useEffect(() => {
    sound.drumsOnly = listening;
  }, [sound, listening]);

  const draw = useCallback(
    (dt: number, beat: number | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const { pos, speed } = place.current;
      fx.step(dt, pos, game.gap, speed);
      drawTrainScene(canvas, { level, game, pos, speed, colour, lead, beat }, fx);
    },
    [fx, game, level, colour, lead],
  );

  const depart = useCallback(() => {
    if (phaseRef.current !== 'ready') return;
    stopSpeaking();
    synth.unlock();
    clock.current = { zero: performance.now() + (HORN_TIME + lead * game.spb) * 1000, from: 0 };
    sound.drumsOnly = listening;
    sound.start(clock.current.zero, 0);
    sound.depart();
    setPhase('play');
  }, [fx, game, lead, listening, sound]);

  const pause = useCallback(() => {
    if (phaseRef.current !== 'play' || game.over) return;
    sound.hush();
    place.current.speed = 0;
    show(null);
    setCount((lastCount.current = null));
    setPhase('paused');
  }, [game, show, sound]);

  const resume = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    // Back a little, counted in, to the first beat that hasn't been played yet.
    const next = game.targets.find((t) => t.state === 'waiting');
    const from = Math.floor(next?.beat ?? 0);
    clock.current = { zero: performance.now() + (0.4 + (lead - from) * game.spb) * 1000, from };
    place.current.glideFrom = place.current.pos;
    place.current.glideAt = performance.now();
    synth.unlock();
    sound.start(clock.current.zero, from);
    setPhase('play');
  }, [game, lead, sound]);

  // Leaving the page pauses the ride.
  useEffect(() => {
    const onHide = () => document.hidden && pause();
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [pause]);

  // The ride: move, listen for what happened, and draw.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const finish = () => {
      learntLag[lagKind] = game.lag;
      setPhase('done');
      show(null);
      finishRef.current(game.stars, game.won ? game.steadiness : 0);
      const options = praiseFor(game.stars);
      speak(game.won ? options[Math.floor(Math.random() * options.length)]! : say.trainOut);
    };

    const announce = (beat: number) => {
      for (const [i, s] of game.stretches.entries()) {
        const before = game.stretches[i - 1];
        if (!before || announced.current.has(i) || beat < s.from - 4 || beat >= s.from) continue;
        announced.current.add(i);
        const until = s.from + 1;
        if (s.kind === 'tunnel')
          show({ text: 'Lights out. Hold the beat.', tone: 'dark', until: s.from - 0.2, every: s.every });
        else if (s.kind === 'mist') show({ text: 'Mist. You only get beat 1. Count the rest.', tone: 'sign', until });
        else if (s.every !== before.every && before.kind !== 'tunnel')
          show({ text: EVERY_TEXT[s.every]!, tone: 'sign', until: until + 1, every: s.every });
      }
      if (boardRef.current && beat > boardRef.current.until) show(null);
    };

    const frame = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const p = place.current;
      const t = timeNow();
      const beat = t / game.spb;
      let bobbing: number | null = null;

      if (phase === 'play') {
        const { from } = clock.current;
        // Counting in: 1, 2, 3, 4 (in waltz time, 1, 2, 3 twice).
        const n = beat < from ? Math.floor(beat - from + lead + 0.02) : -1;
        const counting = n >= 0 ? (n % level.beatsPerBar) + 1 : null;
        if (counting !== lastCount.current) setCount((lastCount.current = counting));

        if (caughtAt.current !== null) {
          // Caught: the train is dragged to a stop.
          p.speed = Math.max(0, p.speed - dt * 1.2);
          p.pos += (p.speed * dt) / game.spb;
          if (now - caughtAt.current > 1500) finish();
        } else {
          for (const e of game.update(t)) {
            if (e.type === 'tunnelIn') sound.setTunnel(true);
            else if (e.type === 'tunnelOut') {
              sound.setTunnel(false);
              dropAt.current = Math.ceil(beat);
            } else if (e.type === 'miss') {
              fx.miss(e.target, p.pos);
              sound.roar(0.7, false);
              setTick((x) => x + 1);
            } else if (e.type === 'caught') {
              caughtAt.current = now;
              sound.setTunnel(false);
              sound.caught();
              fx.caught();
              show(null);
            } else if (e.type === 'arrive') {
              sound.arrive();
              fx.beaten(game.speakers);
            }
            const b = boardFor(e, beat);
            if (b) show(b);
          }
          if (beat >= dropAt.current) {
            dropAt.current = Infinity;
            fx.drop();
          }
          announce(beat);
          const target = trackPosition(beat, game.length, lead);
          const glide = Math.min(1, (now - p.glideAt) / 700);
          const pos = glide < 1 ? p.glideFrom + (target - p.glideFrom) * glide * glide * (3 - 2 * glide) : target;
          const speed = dt > 0 ? Math.max(0, Math.min(1, ((pos - p.pos) * game.spb) / dt)) : p.speed;
          p.speed += (speed - p.speed) * Math.min(1, dt * 12);
          p.pos = pos;
          sound.setSpeed(p.speed);
          bobbing = beat;
          if (game.won && beat > game.length + STOP_BEATS + 0.6) finish();
        }
      } else p.speed = 0;
      draw(phase === 'paused' ? 0 : dt, bobbing);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, game, level, lead, sound, fx, draw, show, lagKind]); // eslint-disable-line react-hooks/exhaustive-deps

  // Any key from any input: the first one sets off, then each one is a hit.
  useEffect(
    () =>
      bus.on((ev) => {
        if (ev.type !== 'on') return;
        if (phaseRef.current === 'ready') return depart();
        if (phaseRef.current !== 'play' || caughtAt.current !== null) return;
        const t = timeNow();
        if (t / game.spb < clock.current.from - 0.5) return;
        const result = game.press(t);
        if (result.type === 'free') return;
        const dark = result.type === 'hit' ? result.target.kind === 'tunnel' : game.inTunnel;
        const rating = result.type === 'hit' ? result.rating : 'extra';
        const target = result.type === 'hit' ? result.target : null;
        sound.shot(dark && rating !== 'extra' ? 'good' : rating);
        fx.hit(rating, target, result.type === 'hit' ? result.off : -0.2, 0.2, place.current.pos, dark);
        if (target?.ring && (rating === 'perfect' || rating === 'good'))
          sound.ping(ringNote(TRAIN_TUNES[level.id]!, target.beat, game.run), rating === 'perfect');
        if (result.type === 'hit' && result.blast) {
          fx.blast(game.speakers);
          sound.blast();
        } else if (rating === 'extra') sound.roar(0.6, false);
        setFlash({ midi: ev.midi, colour: dark ? '#FFC23D' : KEY_COLOUR[rating] });
        const shout = STREAKS[game.run];
        if (shout && settings.fun && !dark && !boardRef.current)
          show({ text: shout, tone: 'good', until: t / game.spb + 3 });
        setTick((x) => x + 1);
      }),
    [game, level.id, depart, sound, fx, settings.fun, show],
  );

  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    held.forEach((k) => m.set(k, { fill: flash?.midi === k ? flash.colour : NEUTRAL }));
    return m;
  }, [held, flash]);

  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(LOW) : undefined;
  // A longer wait than usual: hands are still going with the beat when the train stops.
  const passed = game.won && !!onNext;
  useMidiPress(phase === 'done' ? (passed ? onNext! : onAgain) : phase === 'paused' ? resume : null, phase, 2500);

  return (
    <div className="train">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onLevels}>
          <Icon name="back" size={20} />
          <span>Journeys</span>
        </button>
        <h1>{level.title}</h1>
        <span className="spacer" />
        <div className="train-hud">
          <span title="Speakers on" aria-label={`${game.speakers} of ${MAX_SPEAKERS} speakers on`}>
            <Icon name="sound" size={18} /> {game.speakers}/{MAX_SPEAKERS}
          </span>
          <span title="Hits in a row" aria-label={`${game.run} hits in a row`}>
            <Icon name="flame" size={18} /> {game.run}
          </span>
        </div>
        {(phase === 'play' || phase === 'paused') && !game.over && (
          <button
            className="icon-btn"
            onClick={phase === 'play' ? pause : resume}
            title={phase === 'play' ? 'Pause' : 'Go on'}
          >
            <Icon name={phase === 'play' ? 'pause' : 'play'} size={18} />
          </button>
        )}
      </header>
      <div className="train-stage" style={{ '--neon': LOOKS[level.scene].neon } as React.CSSProperties}>
        <canvas ref={canvasRef} className="train-canvas" />
        {phase === 'play' && count !== null && (
          <div className="train-count" key={count} aria-live="polite">
            {count}
          </div>
        )}
        {phase === 'play' && board && (
          <div className={`train-board ${board.tone}`} key={board.text} role="status">
            {board.every !== undefined && <NoteSign every={board.every} />}
            <span>{board.text}</span>
          </div>
        )}
        {phase === 'ready' && (
          <div className="train-overlay">
            <div className="train-card">
              <h2>Run. It’s {level.chaser}.</h2>
              <p>{say.trainTips[level.id]}</p>
              <button className="btn primary big" onClick={depart} autoFocus>
                Start the engine <Icon name="play" size={18} />
              </button>
              <small>or press any piano key</small>
              {listening && <small>The band only plays drums, so the microphone can hear you.</small>}
            </div>
          </div>
        )}
        {phase === 'paused' && (
          <div className="train-overlay">
            <div className="train-card">
              <h2>Paused</h2>
              <p>{capital(level.chaser)} agreed to wait. You’ll be counted in again.</p>
              <button className="btn primary big" onClick={resume} autoFocus>
                Go on <Icon name="play" size={18} />
              </button>
            </div>
          </div>
        )}
        {phase === 'done' && (
          <div className="train-overlay">
            {game.stars === 3 && <Confetti count={70} />}
            <div className="train-card done">
              <h2>{game.won ? `Made it to ${level.to}!` : level.caught.title}</h2>
              {game.won && <Stars n={game.stars} size={34} />}
              {game.won && (
                <p className="train-score">
                  <strong>{game.steadiness}% steady</strong>
                  {game.steadiness > bestBefore && bestBefore > 0 && <em> New best!</em>}
                  <span>best run {game.bestRun}</span>
                </p>
              )}
              <p className="train-joke">{game.won ? level.escaped : level.caught.line}</p>
              <RideChart game={game} />
              <p>{HABIT_TIPS[habitOf(game)]}</p>
              <div className="row center">
                <button className={`btn big ${passed ? 'ghost' : 'primary'}`} onClick={onAgain} autoFocus={!passed}>
                  <Icon name="restart" size={18} /> {game.won ? 'Run it again' : 'Get revenge'}
                </button>
                {passed && (
                  <button className="btn primary big" onClick={onNext} autoFocus>
                    Next journey <Icon name="next" size={18} />
                  </button>
                )}
              </div>
              <MidiHint />
            </div>
          </div>
        )}
      </div>
      <Keyboard low={LOW} high={HIGH} marks={marks} hints={hints} names={settings.showNames} className="find-kb" />
    </div>
  );
}

/** Every hit of the ride: on the green line is on the beat, above is early, below is late. */
function RideChart({ game }: { game: TrainGame }) {
  const W = 420;
  const H = 96;
  const mid = H / 2;
  const left = 34;
  const x = (beat: number) => left + ((beat + 0.5) / game.length) * (W - left - 6);
  // The top and bottom of the chart are a quarter of a second early and late.
  const y = (off: number) => mid + Math.max(-1, Math.min(1, off / 0.25)) * (mid - 7);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="train-chart"
      role="img"
      aria-label="Your hits: on the green line is on the beat, above it is early, below it is late"
    >
      <rect x={left} y={0} width={W - left} height={H} rx={8} className="bg" />
      {game.stretches.map((s) =>
        s.kind === 'open' ? null : (
          <rect
            key={s.from}
            x={x(s.from - 0.5)}
            y={0}
            width={x(s.to) - x(s.from)}
            height={H}
            className={s.kind === 'tunnel' ? 'tunnel' : 'mist'}
          />
        ),
      )}
      <rect x={left} y={mid - 9} width={W - left} height={18} className="green" />
      <text x={left - 5} y={14} textAnchor="end">
        early
      </text>
      <text x={left - 5} y={H - 7} textAnchor="end">
        late
      </text>
      {game.targets.map((t) => {
        if (t.state === 'waiting') return null;
        if (t.off === undefined)
          return <path key={t.beat} d={`M${x(t.beat) - 2.5} ${mid - 2.5}l5 5m0 -5l-5 5`} className="missed" />;
        const steady = t.rating === 'perfect' || t.rating === 'good';
        return (
          <circle
            key={t.beat}
            cx={x(t.beat)}
            cy={y(t.off)}
            r={3.4}
            fill={steady ? '#22B573' : t.off < 0 ? EARLY_COLOUR : LATE_COLOUR}
          />
        );
      })}
    </svg>
  );
}
