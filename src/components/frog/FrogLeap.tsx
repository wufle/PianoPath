/** Frog Leap: pick a swamp, then outrun the gator by playing steps, skips and jumps. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../AppContext';
import { REMIX_NOTE, SwampBeat, pondSounds, startPondAmbience } from '../../audio/pond';
import { stopSpeaking } from '../../audio/speech';
import { synth } from '../../audio/synth';
import { VOICES } from '../../audio/voices';
import { bus, markAppSounding, micGate } from '../../input/bus';
import { computerKeyLabels } from '../../input/useComputerKeys';
import { useMidiPress } from '../../input/useMidiPress';
import {
  EMPTY_STASH,
  FROG_LEVELS,
  FROG_SKINS,
  FrogGame,
  TOO_CLOSE,
  hopRule,
  hopWords,
  hopsOnSign,
  isFrogRecords,
  isFrogStash,
  newSkins,
  withFrogBest,
  type FrogBest,
  type FrogLevel,
  type FrogRank,
  type FrogRecords,
  type FrogSkinId,
  type FrogStash,
  type Hop,
} from '../../music/frog';
import { noteName } from '../../music/notes';
import { usePlayerState } from '../../usePlayerState';
import { Confetti } from '../Confetti';
import { Icon } from '../Icon';
import { Keyboard, type KeyMark } from '../Keyboard';
import { MidiHint } from '../MidiHint';
import { FrogArt, FrogPortrait } from './FrogArt';
import { FrogSign } from './FrogSign';
import { PondScene } from './pondScene';
import './frog.css';

const GOOD = '#22B573';
const BAD = '#F2545B';
const NEUTRAL = '#B9C3DA';
const HERE = '#4FB4FF';
const NEXT = '#FFC23D';

const pick = (lines: readonly string[]) => lines[Math.floor(Math.random() * lines.length)]!;

/** What the game says. Dry, never mean about the player: the gator is the joke. */
const LINES = {
  close: ['It can smell you.', 'Behind you. Seriously.', 'That’s not a log.', 'Move. Now.'],
  help: ['Taking the scenic route? Count the pads.', 'The gator says take your time.', 'Count it out. Quickly.'],
  dunk: ['Wrong pad.', 'Splash.', 'That pad was not it.', 'Swimming wasn’t the plan.'],
  up: ['', '', 'x2. Now we’re moving.', 'x3. Showing off.', 'x4. Unreal.'],
  eaten: [
    'You were delicious.',
    'Five stars, says the gator.',
    'The gator didn’t even chew.',
    'Circle of life. Bad half of it.',
    'Technically, you did cross the swamp. Inside something.',
  ],
  end: {
    S: [
      'Flawless. The gator has filed a complaint.',
      'Not one mistake. Suspicious.',
      'The gator is rethinking its career.',
    ],
    A: ['So close to perfect it’s annoying.', 'Clean. Nearly criminal.', 'The gator went home hungry.'],
    B: ['Solid. Slightly damp.', 'You lived. With some style.', 'A few swims, no funerals.'],
    C: ['You made it. The frog has questions.', 'Alive is alive.', 'More swimming than hopping, but fine.'],
    D: ['The gator thanks you for your visit.'],
  } satisfies Record<FrogRank, string[]>,
};

export function FrogLeap({ onBack }: { onBack: () => void }) {
  const { theme } = useApp();
  const [records, setRecords] = usePlayerState<FrogRecords>('frog', {}, isFrogRecords);
  const [stash, setStash] = usePlayerState<FrogStash>('frogStash', EMPTY_STASH, isFrogStash);
  const [levelIndex, setLevelIndex] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => stopSpeaking(), []);

  const open = (i: number) => {
    synth.unlock();
    setLevelIndex(i);
    setRound((r) => r + 1);
  };

  if (levelIndex === null) {
    const next = FROG_SKINS.find((k) => k.flies > stash.flies);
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
            You’re a frog. There’s a gator. Play the right hop to land on the next pad: steps, skips and bigger jumps.
            Miss, and it gains on you.
          </p>
          <section className="frog-skins" aria-label="Pick your frog">
            {FROG_SKINS.map((k) => {
              const locked = k.flies > stash.flies;
              return (
                <button
                  key={k.id}
                  className={`frog-skin${stash.skin === k.id ? ' on' : ''}`}
                  disabled={locked}
                  aria-pressed={stash.skin === k.id}
                  onClick={() => {
                    synth.unlock();
                    setStash({ ...stash, skin: k.id });
                    pondSounds.croak(1, 0.7);
                  }}
                >
                  <FrogPortrait skin={k.id} locked={locked} />
                  <strong>{locked ? '???' : k.name}</strong>
                  {locked && (
                    <small>
                      <Icon name="lock" size={12} /> {k.flies} flies
                    </small>
                  )}
                </button>
              );
            })}
            <p className="frog-stash">
              <strong>{stash.flies}</strong> fireflies caught.
              {next ? ` ${next.flies - stash.flies} more for the next frog.` : ' Every frog unlocked. Respect.'}
            </p>
          </section>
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
                  <FrogArt level={level} skin={stash.skin} />
                  {best && <span className={`frog-rank small rank-${best.rank}`}>{best.rank}</span>}
                  <span className="title">
                    {i + 1}. {level.title}
                  </span>
                  <span className="blurb">{level.blurb}</span>
                  <span className="meta">
                    <span className="tag">
                      {!best ? 'Not played' : level.endless ? `Best: ${best.hops} hops` : `Best: ${best.score}`}
                    </span>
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
      skin={stash.skin}
      best={records[level.id]}
      stashed={stash.flies}
      onFinish={(run, flies) => {
        setRecords((r) => withFrogBest(r, level.id, run));
        setStash((st) => ({ ...st, flies: st.flies + flies }));
      }}
      onAgain={() => open(levelIndex)}
      onNext={levelIndex + 1 < FROG_LEVELS.length ? () => open(levelIndex + 1) : undefined}
      onLevels={() => setLevelIndex(null)}
    />
  );
}

interface CrossingProps {
  level: FrogLevel;
  skin: FrogSkinId;
  best?: FrogBest;
  /** Fireflies caught before this run. */
  stashed: number;
  onFinish: (run: FrogBest, flies: number) => void;
  onAgain: () => void;
  onNext?: () => void;
  onLevels: () => void;
}

/** ready: the explanation. play. show: the remix, or the jaws. done: the result. */
type Phase = 'ready' | 'play' | 'paused' | 'show' | 'done';
interface Message {
  text: string;
  tone: 'good' | 'bad' | '';
}

function Crossing({ level, skin, best, stashed, onFinish, onAgain, onNext, onLevels }: CrossingProps) {
  const { held, setKeysBase, touch, midi, mic, settings } = useApp();
  const [sounds, setSounds] = usePlayerState('frogSounds', true, (v): v is boolean => typeof v === 'boolean');
  const soundsRef = useRef(sounds);
  soundsRef.current = sounds;
  const game = useMemo(() => new FrogGame(level), [level]);
  const [scene] = useState(() => new PondScene(game, settings.showNames, skin));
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
  const chomped = useRef(false);
  const micRef = useRef(false);
  micRef.current = mic.status === 'on';
  const skipFrom = useRef(Infinity);
  const cutEar = useRef<((at: number) => void)[]>([]);
  const [bestBefore] = useState(best);
  const [stashBefore] = useState(stashed);
  const [verdict, setVerdict] = useState('');
  const beat = useRef<SwampBeat | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const later = (ms: number, fn: () => void) => void timers.current.push(window.setTimeout(fn, ms));
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => setKeysBase(level.low), [level.low, setKeysBase]);
  useEffect(
    () => () => {
      clearTimers();
      beat.current?.stop();
    },
    [],
  );

  const micOn = mic.status === 'on';
  // The swamp in the background, unless the microphone is listening.
  useEffect(() => {
    if (!sounds || micOn) return;
    return startPondAmbience();
  }, [sounds, micOn]);

  /** The drums start with the run. (Not into an open microphone: it would hear them as notes.) */
  const startBeat = useCallback(() => {
    if (beat.current || !soundsRef.current) return;
    beat.current = new SwampBeat();
    beat.current.start();
  }, []);
  const stopBeat = (fade?: number) => {
    beat.current?.stop(fade);
    beat.current = null;
  };

  /** Play the hop on the piano: the frog's note, then where to land. */
  const playHop = useCallback(
    (hop: Hop) => {
      cutEar.current.forEach((cut) => cut(synth.now()));
      const t = synth.now() + 0.08;
      cutEar.current = [hop.from + game.shift, hop.to + game.shift].map((m, i) => {
        markAppSounding(m, 1.5);
        return synth.tone(VOICES.piano, m, t + i * 0.55, i ? 0.9 : 0.5, 88);
      });
      beat.current?.duck(1.4);
      micGate.until = Math.max(micGate.until, performance.now() + 1500);
    },
    [game],
  );

  /** By ear, the next hop plays once the frog has landed. */
  const ask = useCallback(() => {
    const hop = game.hop;
    if (!hop || phaseRef.current !== 'play') return;
    if (hop.golden && !game.path[game.done - 1]?.golden)
      setMessage({ text: 'Gold rush. Double points. Read ahead.', tone: 'good' });
    if (hop.cue === 'ear') playHop(hop);
  }, [game, playHop]);

  /** The run is over, one way or the other: save it and pick the last word. */
  const settle = useCallback(() => {
    setPhase('show');
    setVerdict(pick(game.caught ? LINES.eaten : LINES.end[game.rank]));
    finishRef.current({ score: game.score, rank: game.rank, hops: game.done }, game.flies);
  }, [game, setPhase]);

  const showResult = useCallback(() => {
    if (phaseRef.current === 'done') return;
    // The remix can be skipped once the frog has reached the bank.
    if (performance.now() < skipFrom.current) return;
    clearTimers();
    if (!game.caught) scene.endReplay();
    stopBeat(0.3);
    setMessage({ text: '', tone: '' });
    setPhase('done');
  }, [game, scene, setPhase]);

  /** Every run is a tune: drop it over the beat. */
  const remix = useCallback(() => {
    startBeat();
    beat.current ??= new SwampBeat(); // sounds off: just the tune
    const lead = beat.current.remix(game.tune) * 1000;
    const note = REMIX_NOTE * 1000;
    game.tune.forEach((_, i) => later(lead + i * note, () => scene.ring(i)));
    later(lead + game.tune.length * note, () => scene.endReplay());
    later(lead + game.tune.length * note + 1500, showResult);
  }, [game, scene, startBeat, showResult]);

  // The loop: move the game and the picture, and make the sounds that go with it.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.max(0, (now - last) / 1000);
      last = now;
      const playing = phaseRef.current === 'play';
      for (const e of playing ? game.update(dt) : []) {
        if (e.type === 'caught') {
          settle();
          setMessage({ text: '', tone: '' });
          scene.chomp();
        } else if (e.type === 'close') {
          setMessage({ text: pick(LINES.close), tone: 'bad' });
          if (soundsRef.current && !micRef.current) pondSounds.growl();
        } else setMessage({ text: pick(LINES.help), tone: '' });
        redraw();
      }
      if (beat.current) {
        beat.current.heat = game.multiplier - 1;
        beat.current.scare = playing ? Math.max(0, (game.danger - TOO_CLOSE) / (1 - TOO_CLOSE)) : 0;
      }
      const canvas = canvasRef.current;
      if (canvas) {
        for (const e of scene.frame(canvas, phaseRef.current === 'paused' ? 0 : dt)) {
          const on = soundsRef.current;
          if (e === 'splash') {
            if (on) pondSounds.splash();
            // The dunk that let the gator catch up.
            if (game.caught && !chomped.current) {
              chomped.current = true;
              scene.chomp();
            }
          } else if (e === 'fly' && on) pondSounds.fly(game.path[game.done - 1]?.golden ?? false);
          else if (e === 'chomp') {
            chomped.current = true;
            stopBeat(0.05);
            if (on) pondSounds.snap();
          } else if (e === 'eaten') {
            skipFrom.current = 0;
            showResult();
          } else if (e === 'land' || e === 'climb') {
            if (on) pondSounds.land();
            if (game.finished) later(200, () => scene.finish());
            else if (e === 'land' || game.hop?.cue === 'ear') ask();
          } else if (e === 'bank') {
            skipFrom.current = performance.now() + 500;
            remix();
          }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [game, scene, ask, settle, remix, showResult]);

  // Keys from every input.
  useEffect(
    () =>
      bus.on((ev) => {
        if (ev.type !== 'on') return;
        const p = phaseRef.current;
        if (p === 'show') {
          showResult(); // any key skips the remix
          return;
        }
        if (p !== 'ready' && p !== 'play') return;
        const first = p === 'ready';
        const result = game.press(ev.midi, { anyOctave: ev.source === 'mic', mayShift: ev.source === 'midi' });
        if (first) {
          setPhase('play');
          // Any key closes the explanation; only the right one starts the crossing.
          if (result?.type !== 'start') {
            setMessage({ text: `Play ${noteName(level.start)} to jump in.`, tone: '' });
            return;
          }
        }
        if (!result) return;
        cutEar.current.forEach((cut) => cut(synth.now()));
        cutEar.current = [];
        switch (result.type) {
          case 'start':
            scene.hop(false, false);
            if (!micRef.current) startBeat();
            setFlash({ midi: ev.midi, good: true });
            setMessage({ text: '', tone: '' });
            break;
          case 'hop': {
            scene.hop(result.clean, result.hop.golden);
            setFlash({ midi: ev.midi, good: true });
            scene.pop(`+${result.points}`);
            if (result.levelUp) {
              scene.pop(`x${result.multiplier}`, true);
              if (soundsRef.current) pondSounds.levelUp(result.multiplier);
            }
            setMessage({ text: result.levelUp ? LINES.up[result.multiplier]! : '', tone: 'good' });
            if (result.finished) {
              settle();
              setMessage({ text: 'You’re out. Now hear it remixed.', tone: 'good' });
            }
            break;
          }
          case 'wrong':
            scene.miss(result.midi);
            setFlash({ midi: ev.midi, good: false });
            if (!result.hop) {
              setMessage({
                text: `Start on ${noteName(level.start)}. It’s the one glowing at you.`,
                tone: '',
              });
            } else {
              const an = (t: string) => `${/^octave/i.test(t) ? 'an' : 'a'} ${t.toLowerCase()}`;
              const was = result.played ? `That was ${an(result.played)}.` : pick(LINES.dunk);
              const want = `You want ${an(hopWords(result.hop, level.unit))}.`;
              setMessage({ text: `${was} ${want} ${hopRule(result.hop.size, level.unit)}`, tone: 'bad' });
              if (result.caught) settle();
            }
            break;
          case 'far':
            setMessage({ text: 'Right letter, wrong one. Count the pads.', tone: '' });
            break;
          case 'croak':
            scene.croak();
            if (soundsRef.current) pondSounds.croak(1, 0.7);
            setMessage({ text: 'You’re already on that one. The gator loves it when you wait.', tone: '' });
            break;
        }
        redraw();
      }),
    [game, scene, level, setPhase, settle, showResult, startBeat],
  );

  const sign = hopsOnSign(game);
  const playing = phase === 'play' && game.started && !game.over;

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

  const canGoOn = !!onNext && !game.caught;
  const unlocked = newSkins(stashBefore, stashBefore + game.flies);
  const record = !bestBefore ? false : level.endless ? game.done > bestBefore.hops : game.score > bestBefore.score;
  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(level.low) : undefined;
  useMidiPress(phase === 'done' ? (canGoOn ? onNext! : onAgain) : null, phase);

  const start = () => {
    synth.unlock();
    setPhase('play');
    setMessage({ text: `Play ${noteName(level.start)} to jump in.`, tone: '' });
  };

  return (
    <div className="frog run">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onLevels}>
          <Icon name="back" size={20} />
          <span>Swamps</span>
        </button>
        <h1>{level.title}</h1>
        <span className="spacer" />
        <span className={`frog-mult m${game.multiplier}`} aria-label={`Multiplier ${game.multiplier}`}>
          x{game.multiplier}
        </span>
        <span className="frog-score">{game.score}</span>
        <span className="frog-progress" aria-label={`${game.done} hops`}>
          {!level.endless && (
            <span className="frog-bar">
              <span style={{ width: `${(game.done / game.total) * 100}%` }} />
            </span>
          )}
          {level.endless ? `${game.done} hops` : `${game.done}/${game.total}`}
        </span>
        <button
          className={`icon-btn${sounds ? '' : ' off'}`}
          onClick={() => {
            if (sounds) stopBeat();
            setSounds(!sounds);
          }}
          title={
            sounds
              ? 'Beat and swamp sounds are on (tap to turn them off)'
              : 'Beat and swamp sounds are off (tap to turn them on)'
          }
          aria-pressed={sounds}
        >
          <Icon name="sound" size={18} />
        </button>
        {(phase === 'play' || phase === 'paused') && (
          <button
            className="icon-btn"
            onClick={() => {
              if (phase === 'play') stopBeat();
              else if (game.started && !micOn) startBeat();
              setPhase(phase === 'play' ? 'paused' : 'play');
            }}
            title={phase === 'play' ? 'Pause' : 'Go on'}
          >
            <Icon name={phase === 'play' ? 'pause' : 'play'} size={18} />
          </button>
        )}
      </header>
      <div className={`frog-stage ${level.sky}`} onClick={phase === 'show' ? showResult : undefined}>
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
              <FrogArt level={level} skin={skin} />
              <h2>{level.title}</h2>
              <p>{level.teach}</p>
              <button className="btn primary big" onClick={start} autoFocus>
                {level.endless ? 'Run' : 'Go'} <Icon name="play" size={18} />
              </button>
            </div>
          </div>
        )}
        {phase === 'paused' && (
          <div className="frog-overlay">
            <div className="frog-card">
              <h2>Paused</h2>
              <p>The gator is on a break too.</p>
              <button
                className="btn primary big"
                onClick={() => {
                  if (game.started && !micOn) startBeat();
                  setPhase('play');
                }}
                autoFocus
              >
                Go on <Icon name="play" size={18} />
              </button>
            </div>
          </div>
        )}
        {phase === 'done' && (
          <div className="frog-overlay low">
            {game.rank === 'S' && !game.caught && <Confetti />}
            <div className="frog-card">
              <div className="frog-result">
                <span className={`frog-rank rank-${game.rank}`}>{game.rank}</span>
                <div>
                  <h2>{game.caught ? 'CHOMPED' : 'GOT AWAY'}</h2>
                  <p>{verdict}</p>
                </div>
              </div>
              <div className="frog-stats">
                <span>
                  <strong>{game.score}</strong> points
                </span>
                <span>
                  <strong>{level.endless ? game.done : `${game.clean}/${game.total}`}</strong>{' '}
                  {level.endless ? 'hops' : 'clean'}
                </span>
                <span>
                  <strong>{game.bestCombo}</strong> best streak
                </span>
                <span>
                  <strong>+{game.flies}</strong> flies
                </span>
              </div>
              {record && <p className="frog-new">New personal best.</p>}
              {unlocked.map((k) => (
                <div key={k.id} className="frog-unlock">
                  <FrogPortrait skin={k.id} />
                  <span>
                    <strong>{k.name}</strong> unlocked
                  </span>
                </div>
              ))}
              <div className="row center">
                <button className={`btn big${canGoOn ? '' : ' primary'}`} onClick={onAgain}>
                  <Icon name="restart" size={18} /> {game.caught ? 'Revenge' : 'Again'}
                </button>
                {onNext && (
                  <button className={`btn big${canGoOn ? ' primary' : ''}`} onClick={onNext}>
                    Next swamp <Icon name="next" size={18} />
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
