/** Frog Leap: pick a pond, then hop across it by playing steps, skips and jumps. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../AppContext';
import { STREAKS, praiseFor, say } from '../../audio/phrases';
import { pondSounds, startPondAmbience } from '../../audio/pond';
import { prepare, speak, stopSpeaking } from '../../audio/speech';
import { synth } from '../../audio/synth';
import { VOICES } from '../../audio/voices';
import { bus, markAppSounding, micGate } from '../../input/bus';
import { computerKeyLabels } from '../../input/useComputerKeys';
import { useMidiPress } from '../../input/useMidiPress';
import {
  FROG_LEVELS,
  FrogGame,
  hopRule,
  hopWords,
  hopsOnSign,
  isFrogRecords,
  withFrogBest,
  type FrogLevel,
  type FrogRecords,
  type Hop,
} from '../../music/frog';
import { noteName } from '../../music/notes';
import { usePlayerState } from '../../usePlayerState';
import { Confetti } from '../Confetti';
import { Stars } from '../Home';
import { Icon } from '../Icon';
import { Keyboard, type KeyMark } from '../Keyboard';
import { MidiHint } from '../MidiHint';
import { FrogArt } from './FrogArt';
import { FrogSign } from './FrogSign';
import { PondScene } from './pondScene';
import './frog.css';

const GOOD = '#22B573';
const BAD = '#F2545B';
const NEUTRAL = '#B9C3DA';
const HERE = '#7CCB3C';
const NEXT = '#FFC23D';
/** Seconds per note when the crossing is played back at the end. */
const REPLAY_NOTE = 0.27;

export function FrogLeap({ onBack }: { onBack: () => void }) {
  const { theme } = useApp();
  const [records, setRecords] = usePlayerState<FrogRecords>('frog', {}, isFrogRecords);
  const [levelIndex, setLevelIndex] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    speak(say.frogIntro);
    return stopSpeaking;
  }, []);

  const open = (i: number) => {
    synth.unlock();
    setLevelIndex(i);
    setRound((r) => r + 1);
  };

  if (levelIndex === null) {
    return (
      <div className="frog">
        <header className="lesson-head">
          <button className="icon-btn" onClick={onBack}>
            <Icon name="back" size={20} />
            <span>Home</span>
          </button>
          <h1>Frog Leap</h1>
        </header>
        <main className="frog-menu">
          <p className="frog-how">
            Help Pip across the pond! Each hop is a step, a skip or a bigger jump from the last note. Play the note
            where Pip should land. Clean hops catch fireflies.
          </p>
          <div className="tiles">
            {FROG_LEVELS.map((level, i) => {
              const best = records[level.id];
              return (
                <button
                  key={level.id}
                  className="tile frog-tile"
                  style={{ '--unit': theme.units[i % theme.units.length] } as React.CSSProperties}
                  onClick={() => open(i)}
                >
                  <FrogArt level={level} />
                  <span className="title">
                    {i + 1}. {level.title}
                  </span>
                  <span className="blurb">{level.blurb}</span>
                  <span className="meta">
                    <Stars n={best?.stars ?? 0} size={14} />
                    {!!best?.flies && (
                      <span className="tag">
                        {best.flies} {best.flies === 1 ? 'firefly' : 'fireflies'}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </main>
      </div>
    );
  }

  const level = FROG_LEVELS[levelIndex]!;
  return (
    <Crossing
      key={round}
      level={level}
      best={records[level.id]?.flies ?? 0}
      onFinish={(stars, flies) => setRecords((r) => withFrogBest(r, level.id, stars, flies))}
      onAgain={() => open(levelIndex)}
      onNext={levelIndex + 1 < FROG_LEVELS.length ? () => open(levelIndex + 1) : undefined}
      onLevels={() => setLevelIndex(null)}
    />
  );
}

interface CrossingProps {
  level: FrogLevel;
  best: number;
  onFinish: (stars: number, flies: number) => void;
  onAgain: () => void;
  onNext?: () => void;
  onLevels: () => void;
}

/** ready: the explanation. play. show: the crossing played back. done: stars. */
type Phase = 'ready' | 'play' | 'paused' | 'show' | 'done';
interface Message {
  text: string;
  tone: 'good' | 'bad' | '';
}

function Crossing({ level, best, onFinish, onAgain, onNext, onLevels }: CrossingProps) {
  const { held, setKeysBase, touch, midi, mic, settings } = useApp();
  const [sounds, setSounds] = usePlayerState('frogSounds', true, (v): v is boolean => typeof v === 'boolean');
  const soundsRef = useRef(sounds);
  soundsRef.current = sounds;
  const game = useMemo(() => new FrogGame(level), [level]);
  const [scene] = useState(() => new PondScene(game, settings.showNames));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhaseState] = useState<Phase>('ready');
  const phaseRef = useRef<Phase>('ready');
  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);
  const [, setTick] = useState(0);
  const redraw = () => setTick((t) => t + 1);
  const [message, setMessage] = useState<Message>({ text: '', tone: '' });
  const [flash, setFlash] = useState<{ midi: number; good: boolean } | null>(null);
  const timers = useRef<number[]>([]);
  const skipFrom = useRef(Infinity);
  const cutEar = useRef<((at: number) => void)[]>([]);
  const [bestBefore] = useState(best);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const later = (ms: number, fn: () => void) => void timers.current.push(window.setTimeout(fn, ms));
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => setKeysBase(level.low), [level.low, setKeysBase]);
  useEffect(() => {
    speak(say.frogTeach(level.teach));
    prepare(level.sizes.flatMap((size) => [true, false].map((up) => say.frogCue(hopWords({ size, up }, level.unit)))));
    return () => {
      clearTimers();
      stopSpeaking();
    };
  }, [level]);

  // The pond in the background, unless the microphone is listening.
  useEffect(() => {
    if (!sounds || mic.status === 'on') return;
    return startPondAmbience(level.sky);
  }, [sounds, mic.status, level.sky]);

  /** Play the hop on the piano: the frog's note, then where to land. */
  const playHop = useCallback(
    (hop: Hop) => {
      cutEar.current.forEach((cut) => cut(synth.now()));
      const t = synth.now() + 0.08;
      cutEar.current = [hop.from + game.shift, hop.to + game.shift].map((m, i) => {
        markAppSounding(m, 1.5);
        return synth.tone(VOICES.piano, m, t + i * 0.55, i ? 0.9 : 0.5, 88);
      });
      micGate.until = Math.max(micGate.until, performance.now() + 1500);
    },
    [game],
  );

  /** Ask for the next hop, once the frog has landed. */
  const ask = useCallback(() => {
    const hop = game.hop;
    if (!hop || phaseRef.current !== 'play') return;
    if (hop.golden && !game.path[game.done - 1]?.golden) {
      const line = say.frogRun;
      speak(line);
      setMessage({ text: line, tone: 'good' });
    } else if (hop.cue === 'words' && !hop.golden) speak(say.frogCue(hopWords(hop, level.unit)));
    else if (hop.cue === 'ear') playHop(hop);
  }, [game, level.unit, playHop]);

  const showStars = useCallback(() => {
    if (phaseRef.current === 'done') return;
    // The replay can be skipped once Pip has reached the bank.
    if (performance.now() < skipFrom.current) return;
    clearTimers();
    scene.endReplay();
    setPhase('done');
    const options = praiseFor(game.stars);
    speak(options[Math.floor(Math.random() * options.length)]!);
  }, [game, scene, setPhase]);

  /** The whole crossing was a tune: the frogs sing it back. */
  const singCrossing = useCallback(() => {
    game.tune.forEach((m, i) =>
      later(700 + i * REPLAY_NOTE * 1000, () => {
        scene.ring(i);
        pondSounds.sing(m, REPLAY_NOTE * 0.85);
      }),
    );
    later(700 + game.tune.length * REPLAY_NOTE * 1000 + 120, () => {
      scene.endReplay();
      pondSounds.chord(level.start < 60 ? level.start + 12 : level.start);
    });
    later(700 + game.tune.length * REPLAY_NOTE * 1000 + 1700, showStars);
  }, [game, scene, level.start, showStars]);

  // The loop: move the game and the picture, and make the sounds that go with it.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.max(0, (now - last) / 1000);
      last = now;
      const playing = phaseRef.current === 'play';
      for (const e of playing ? game.update(dt) : []) {
        if (e.type === 'sunk') {
          scene.sink();
          setMessage({ text: say.frogSunk, tone: 'bad' });
          speak(say.frogSunk);
        } else setMessage({ text: 'Take your time. Count along the pads.', tone: '' });
        redraw();
      }
      const canvas = canvasRef.current;
      if (canvas) {
        for (const e of scene.frame(canvas, phaseRef.current === 'paused' ? 0 : dt)) {
          const on = soundsRef.current;
          if (e === 'splash' && on) pondSounds.splash();
          else if (e === 'fly' && on) pondSounds.fly(game.path[game.done - 1]?.golden ?? false);
          else if (e === 'land' || e === 'climb') {
            if (on) pondSounds.land();
            if (game.finished) later(250, () => scene.finish());
            else if (e === 'land' || game.hop?.cue === 'ear') ask();
          } else if (e === 'bank') {
            if (on) pondSounds.croak();
            skipFrom.current = performance.now() + 500;
            singCrossing();
          }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [game, scene, ask, singCrossing]);

  // Keys from every input.
  useEffect(
    () =>
      bus.on((ev) => {
        if (ev.type !== 'on') return;
        const p = phaseRef.current;
        if (p === 'show') {
          showStars(); // any key skips the replay
          return;
        }
        if (p !== 'ready' && p !== 'play') return;
        const first = p === 'ready';
        const result = game.press(ev.midi, { anyOctave: ev.source === 'mic', mayShift: ev.source === 'midi' });
        if (first) {
          stopSpeaking();
          setPhase('play');
          // Any key closes the explanation; only the right one starts the crossing.
          if (result?.type !== 'start') {
            setMessage({ text: `Play ${noteName(level.start)} to hop onto the first pad.`, tone: '' });
            return;
          }
        }
        if (!result) return;
        stopSpeaking();
        cutEar.current.forEach((cut) => cut(synth.now()));
        cutEar.current = [];
        switch (result.type) {
          case 'start':
            scene.hop(false, false);
            setFlash({ midi: ev.midi, good: true });
            setMessage({ text: '', tone: '' });
            break;
          case 'hop': {
            scene.hop(result.clean, result.hop.golden);
            setFlash({ midi: ev.midi, good: true });
            const shout = settings.fun ? STREAKS[result.combo] : undefined;
            setMessage({ text: shout ?? '', tone: 'good' });
            if (result.finished) {
              setPhase('show');
              setMessage({ text: 'You made it across! Listen to the tune you hopped.', tone: 'good' });
              finishRef.current(game.stars, game.flies);
            }
            break;
          }
          case 'wrong':
            scene.miss(result.midi);
            setFlash({ midi: ev.midi, good: false });
            if (!result.hop) {
              setMessage({
                text: `Not yet! Pip starts on ${noteName(level.start)}. Look for the glowing key.`,
                tone: '',
              });
            } else {
              const rule = say.frogRule(hopRule(result.hop.size, level.unit));
              const was = result.played
                ? `That was a ${result.played.toLowerCase()}.`.replace('a octave', 'an octave')
                : 'Splash!';
              const want = hopWords(result.hop, level.unit).toLowerCase();
              setMessage({
                text: `${was} Look for a ${want}.`.replace('a octave', 'an octave') + ` ${rule}`,
                tone: 'bad',
              });
              // By ear, the hop is about to play again: don't talk over it.
              if (result.hop.cue !== 'ear') speak(rule);
            }
            break;
          case 'far':
            setMessage({ text: 'That’s the right letter, but not the right one. Count the pads!', tone: '' });
            break;
          case 'croak':
            scene.croak();
            if (soundsRef.current) pondSounds.croak(1, 0.7);
            setMessage({ text: 'That’s where Pip is now. Which way is the next hop?', tone: '' });
            break;
        }
        redraw();
      }),
    [game, scene, level, settings.fun, setPhase, showStars],
  );

  const sign = hopsOnSign(game);
  const playing = phase === 'play' && game.started && !game.finished;

  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    if (phase === 'play') {
      if (game.started) m.set(game.at, { glow: HERE, glowStrong: true });
      // Light the key up at the very start, while learning, and when someone is stuck.
      const learning = !!level.show && game.done < 4;
      const stuck = game.help && game.tries !== 1;
      if (!game.started || learning || stuck) m.set(game.target, { ring: NEXT, hint: stuck });
    }
    held.forEach((k) => {
      const key = k - game.shift;
      m.set(key, { ...m.get(key), fill: flash?.midi === k ? (flash.good ? GOOD : BAD) : NEUTRAL });
    });
    return m;
    // The game changes in place; the values below say when.
  }, [held, flash, phase, game, level.show, game.started, game.done, game.help, game.tries]);

  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(level.low) : undefined;
  useMidiPress(phase === 'done' ? (onNext && game.stars >= 2 ? onNext : onAgain) : null, phase);

  const start = () => {
    synth.unlock();
    stopSpeaking();
    setPhase('play');
    setMessage({ text: `Play ${noteName(level.start)} to hop onto the first pad.`, tone: '' });
  };

  return (
    <div className="frog">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onLevels}>
          <Icon name="back" size={20} />
          <span>Ponds</span>
        </button>
        <h1>{level.title}</h1>
        <span className="spacer" />
        <span className="frog-progress" aria-label={`${game.done} of ${game.total} hops`}>
          <span className="frog-bar">
            <span style={{ width: `${(game.done / game.total) * 100}%` }} />
          </span>
          {game.done}/{game.total}
        </span>
        <button
          className={`icon-btn${sounds ? '' : ' off'}`}
          onClick={() => setSounds(!sounds)}
          title={sounds ? 'Pond sounds are on (tap to turn them off)' : 'Pond sounds are off (tap to turn them on)'}
          aria-pressed={sounds}
        >
          <Icon name="sound" size={18} />
        </button>
        {!!level.sink && (phase === 'play' || phase === 'paused') && (
          <button
            className="icon-btn"
            onClick={() => setPhase(phase === 'play' ? 'paused' : 'play')}
            title={phase === 'play' ? 'Pause' : 'Go on'}
          >
            <Icon name={phase === 'play' ? 'pause' : 'play'} size={18} />
          </button>
        )}
      </header>
      <div className={`frog-stage ${level.sky}`} onClick={phase === 'show' ? showStars : undefined}>
        <canvas ref={canvasRef} className="frog-canvas" />
        {playing && (
          <FrogSign
            hops={sign.hops}
            index={sign.index}
            unit={level.unit}
            clef={level.clef}
            help={game.help}
            onListen={() => game.hop && playHop(game.hop)}
          />
        )}
        {phase === 'ready' && (
          <div className="frog-overlay">
            <div className="frog-card">
              <FrogArt level={level} />
              <h2>{level.title}</h2>
              <p>{level.teach}</p>
              <button className="btn primary big" onClick={start} autoFocus>
                Start <Icon name="play" size={18} />
              </button>
            </div>
          </div>
        )}
        {phase === 'paused' && (
          <div className="frog-overlay">
            <div className="frog-card">
              <h2>Paused</h2>
              <button className="btn primary big" onClick={() => setPhase('play')} autoFocus>
                Go on <Icon name="play" size={18} />
              </button>
            </div>
          </div>
        )}
        {phase === 'done' && (
          <div className="frog-overlay low">
            {game.stars === 3 && <Confetti />}
            <div className="frog-card">
              <h2>{game.stars === 3 ? 'What a crossing!' : 'You crossed the pond!'}</h2>
              <Stars n={game.stars} size={36} />
              <p>
                {game.clean} of {game.total} clean hops. {game.flies} of {game.maxFlies} fireflies in the jar.
                {game.flies > bestBefore && bestBefore > 0 && <strong> New best!</strong>}
              </p>
              {game.bestCombo >= 4 && <p>Best run: {game.bestCombo} clean hops in a row.</p>}
              <div className="row center">
                <button className={`btn big${onNext && game.stars >= 2 ? '' : ' primary'}`} onClick={onAgain}>
                  <Icon name="restart" size={18} /> Play again
                </button>
                {onNext && (
                  <button className={`btn big${game.stars >= 2 ? ' primary' : ''}`} onClick={onNext}>
                    Next pond <Icon name="next" size={18} />
                  </button>
                )}
              </div>
              <MidiHint />
            </div>
          </div>
        )}
      </div>
      <p className={`msg frog-msg ${message.tone}`} key={message.text}>
        {message.text || '\u00a0'}
      </p>
      <Keyboard
        low={level.low}
        high={level.high}
        marks={marks}
        hints={hints}
        names={settings.showNames}
        className="find-kb"
      />
    </div>
  );
}
