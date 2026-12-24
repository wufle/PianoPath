/** Echo Parrot: the parrot sings, the player copies by ear, and the tune grows each round. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import { say } from '../audio/phrases';
import { speak, speakLines, stopSpeaking } from '../audio/speech';
import { synth } from '../audio/synth';
import { VOICES, type VoiceDef } from '../audio/voices';
import { bus, markAppSounding, micGate } from '../input/bus';
import {
  PARROT_LEVELS,
  START_FEATHERS,
  isParrotBest,
  noteGap,
  parrotHear,
  parrotLevel,
  parrotNextRound,
  parrotRetry,
  parrotSang,
  startParrot,
  type ParrotBest,
  type ParrotGame,
  type ParrotLevelId,
} from '../music/parrot';
import { songRange } from '../music/song';
import { usePlayerState } from '../usePlayerState';
import { Confetti } from './Confetti';
import { Icon } from './Icon';
import { Keyboard, type KeyMark } from './Keyboard';
import { Feather, Parrot, type ParrotMood } from './Parrot';

const GOOD = '#22B573';
const BAD = '#F2545B';
const NEUTRAL = '#B9C3DA';
const LIT = '#3E8EF7';

/** The parrot's singing voice: a soft whistle. */
const WHISTLE: VoiceDef = {
  ...VOICES.bells,
  label: 'Parrot',
  partials: [
    { type: 'sine', mult: 1, gain: 1 },
    { type: 'triangle', mult: 2, gain: 0.12 },
    { type: 'sine', mult: 1, gain: 0.3, detune: 12 },
  ],
  attack: 0.025,
  decay: 0.15,
  sustain: 0.75,
  fade: null,
  release: 0.12,
  filter: { base: 6000, vel: 0, end: 1, time: 1, q: 0.3 },
  level: 0.22,
};

export function EchoParrot({ onBack }: { onBack: () => void }) {
  const { held } = useApp();
  const [best, setBest] = usePlayerState<ParrotBest>('parrotBest', {}, isParrotBest);
  const [game, setGame] = useState<ParrotGame | null>(null);
  /** Which note of the tune the parrot is singing now. */
  const [singing, setSinging] = useState<number | null>(null);
  /** Best score on this level when the game started, to spot a new record. */
  const [bestBefore, setBestBefore] = useState(0);
  const round = useRef(0);
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => {
    speak(say.parrotIntro);
    return () => {
      clearTimers();
      stopSpeaking();
    };
  }, []);

  const start = (level: ParrotLevelId) => {
    stopSpeaking();
    synth.unlock();
    clearTimers();
    round.current = 0;
    setBestBefore(best[level] ?? 0);
    setGame(startParrot(level, Math.random));
  };

  // The parrot sings whenever a round starts (or starts again after a mistake).
  const phase = game?.phase;
  const tune = game?.tune;
  const showKeys = game?.showKeys;
  useEffect(() => {
    if (phase !== 'listen' || !tune) return;
    const gap = noteGap(tune.length);
    const lead = 0.6;
    const t0 = synth.now() + lead;
    const ms = (s: number) => s * 1000;
    const cuts = tune.map((m, i) => {
      const at = lead + i * gap;
      timers.current.push(window.setTimeout(() => setSinging(i), ms(at)));
      timers.current.push(window.setTimeout(() => setSinging(null), ms(at + gap * 0.75)));
      return synth.tone(WHISTLE, m, t0 + i * gap, gap * 0.8, 95);
    });
    const end = lead + tune.length * gap;
    tune.forEach((m) => markAppSounding(m, end + 0.3));
    micGate.until = performance.now() + ms(end + 0.3);
    timers.current.push(window.setTimeout(() => setGame((g) => g && parrotSang(g)), ms(end)));
    return () => {
      // Leaving part-way: the rest of the tune is already booked.
      cuts.forEach((cut) => cut(synth.now()));
      clearTimers();
      setSinging(null);
    };
  }, [phase, tune, showKeys]);

  // Cheer, oops and game over.
  useEffect(() => {
    if (!game) return;
    if (game.phase === 'right') {
      const lines = say.parrotRight;
      speak(lines[round.current % lines.length]!);
      round.current++;
      const t = window.setTimeout(() => setGame((g) => g && parrotNextRound(g, Math.random)), 1500);
      return () => clearTimeout(t);
    }
    if (game.phase === 'wrong') {
      speak(say.parrotWrong);
      const t = window.setTimeout(() => setGame((g) => g && parrotRetry(g)), 1900);
      return () => clearTimeout(t);
    }
    if (game.phase === 'over') {
      const isRecord = game.score > bestBefore;
      if (game.score > (best[game.level] ?? 0)) setBest({ ...best, [game.level]: game.score });
      if (isRecord && bestBefore > 0) speakLines([say.parrotOver, say.parrotRecord], 500);
      else speak(say.parrotOver);
    }
  }, [game?.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every input (MIDI, mic, on-screen and computer keys) comes through the bus.
  useEffect(
    () =>
      bus.on((e) => {
        if (e.type === 'on') setGame((g) => g && parrotHear(g, e.midi));
      }),
    [],
  );

  const hearAgain = useCallback(() => {
    // Same tune, same help; just sing it again.
    setGame((g) => (g && g.phase === 'copy' ? { ...g, phase: 'listen', played: [], tune: [...g.tune] } : g));
  }, []);

  const level = game ? parrotLevel(game.level) : null;
  const range = useMemo(
    () => songRange({ low: Math.min(...(level?.pool ?? [60])), high: Math.max(...(level?.pool ?? [72])) }),
    [level],
  );
  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    if (!level || !game) return m;
    level.pool.forEach((k) => m.set(k, { ring: NEUTRAL }));
    const sung = singing === null ? undefined : game.tune[singing];
    if (sung !== undefined && game.showKeys) m.set(sung, { fill: LIT });
    held.forEach((k) =>
      m.set(k, {
        fill:
          game.wrongNote !== null && k === game.wrongNote
            ? BAD
            : game.phase === 'copy' || game.phase === 'right'
              ? GOOD
              : NEUTRAL,
      }),
    );
    return m;
  }, [level, game, singing, held]);

  const mood: ParrotMood =
    singing !== null
      ? 'sing'
      : game?.phase === 'right'
        ? 'happy'
        : game?.phase === 'wrong' || game?.phase === 'over'
          ? 'sad'
          : 'idle';

  const header = (
    <header className="lesson-head">
      <button className="icon-btn" onClick={game ? () => (clearTimers(), stopSpeaking(), setGame(null)) : onBack}>
        <Icon name="back" size={20} />
        <span>{game ? 'Levels' : 'Home'}</span>
      </button>
      <h1>Echo Parrot</h1>
      <span className="spacer" />
      {game && (
        <div className="feathers" aria-label={`${game.feathers} feathers left`}>
          {Array.from({ length: START_FEATHERS }, (_, i) => (
            <Feather key={i} on={i < game.feathers} />
          ))}
        </div>
      )}
    </header>
  );

  if (!game || !level) {
    return (
      <div className="lesson parrot-game">
        {header}
        <main className="parrot-start">
          <Parrot size={170} />
          <p className="game-intro">{say.parrotIntro}</p>
          <div className="parrot-levels">
            {PARROT_LEVELS.map((l) => (
              <button key={l.id} className="parrot-level" onClick={() => start(l.id)}>
                <strong>{l.name}</strong>
                <span>{l.blurb}</span>
                <small>{best[l.id] ? `Best: ${best[l.id]} notes` : 'Not played yet'}</small>
              </button>
            ))}
          </div>
        </main>
      </div>
    );
  }

  if (game.phase === 'over') {
    const record = game.score > bestBefore;
    return (
      <div className="lesson parrot-game">
        {header}
        {record && <Confetti count={60} />}
        <main className="parrot-start">
          <Parrot mood="sad" size={140} />
          <h2 className="prompt">Out of feathers!</h2>
          <p className="parrot-score">
            You copied a tune <strong>{game.score}</strong> note{game.score === 1 ? '' : 's'} long.
          </p>
          <p className="msg good">
            {record ? 'New record!' : `Your best on ${level.name}: ${best[game.level] ?? 0} notes`}
          </p>
          <div className="row center">
            <button className="btn ghost big" onClick={() => setGame(null)}>
              Change level
            </button>
            <button className="btn primary big" onClick={() => start(game.level)} autoFocus>
              <Icon name="restart" size={18} /> Play again
            </button>
          </div>
        </main>
      </div>
    );
  }

  const listening = game.phase === 'listen';
  const prompt = listening
    ? 'Listen…'
    : game.phase === 'copy'
      ? 'Your turn!'
      : game.phase === 'right'
        ? 'Yes!'
        : 'Oops!';
  const message =
    game.phase === 'right'
      ? say.parrotRight[(round.current - 1 + say.parrotRight.length) % say.parrotRight.length]
      : game.phase === 'wrong'
        ? 'You lost a feather. Watch the keys!'
        : listening && game.showKeys
          ? 'Watch the keys light up.'
          : ' ';

  return (
    <div className="lesson parrot-game">
      {header}
      <div className="find">
        <div className="find-top">
          <div className="parrot-stage">
            <Parrot mood={mood} size={130} />
            <div className={`parrot-bubble${listening ? ' on' : ''}`}>
              <div className="dots big">
                {game.tune.map((_, i) => (
                  <span
                    key={i}
                    className={
                      game.phase === 'copy' || game.phase === 'right'
                        ? i < game.played.length
                          ? 'on'
                          : ''
                        : listening && i === singing
                          ? 'sung'
                          : ''
                    }
                  />
                ))}
              </div>
            </div>
          </div>
          <h2 className="prompt" key={prompt}>
            {prompt}
          </h2>
          <p className={`msg ${game.phase === 'right' ? 'good' : game.phase === 'wrong' ? 'bad' : ''}`}>{message}</p>
          <button className="link" onClick={hearAgain} disabled={game.phase !== 'copy'}>
            <Icon name="ear" size={16} /> Hear it again
          </button>
          <p className="progress-text">
            {game.tune.length} notes · Best {Math.max(best[game.level] ?? 0, game.score)}
          </p>
        </div>
        <Keyboard low={range.low} high={range.high} marks={marks} className="find-kb" />
      </div>
    </div>
  );
}
