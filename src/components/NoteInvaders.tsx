import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import { STREAKS, praiseFor } from '../audio/phrases';
import { speak } from '../audio/speech';
import { synth } from '../audio/synth';
import { VOICES, type VoiceDef } from '../audio/voices';
import { bus, markAppSounding, micGate } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import { useMidiPress } from '../input/useMidiPress';
import {
  INVADER_LEVELS,
  InvaderGame,
  SHIELDS,
  STRIKES,
  invaderName,
  isInvaderRecords,
  withBest,
  type InvaderLevel,
  type InvaderRecords,
} from '../music/invaders';
import { usePlayerState } from '../usePlayerState';
import { Stars } from './Home';
import { Icon } from './Icon';
import { InvaderArt } from './InvaderArt';
import { drawInvaders, type InvaderFx } from './invadersDraw';
import { Keyboard, type KeyMark } from './Keyboard';
import { MidiHint } from './MidiHint';

const GOOD = '#22B573';
const BAD = '#F2545B';
const NEUTRAL = '#B9C3DA';

/** The invaders' singing voice: a wobbly little "ooo". */
const INVADER_VOICE: VoiceDef = {
  ...VOICES.bells,
  label: 'Invader',
  partials: [
    { type: 'sine', mult: 1, gain: 1 },
    { type: 'triangle', mult: 1, gain: 0.35, detune: 18 },
    { type: 'sine', mult: 2, gain: 0.12 },
  ],
  attack: 0.03,
  decay: 0.12,
  sustain: 0.7,
  fade: null,
  release: 0.12,
  filter: { base: 2400, vel: 1800, end: 1, time: 1, q: 0.6 },
  level: 0.24,
};

/** An invader sings `midi`; loudness 0–1. Marked so the microphone doesn't take it for the player. */
function sing(midi: number, loudness: number, when = synth.now(), dur = 0.26) {
  synth.tone(INVADER_VOICE, midi, when, dur, Math.round(25 + 100 * loudness));
  markAppSounding(midi, when - synth.now() + dur + 0.15);
}

/** Note Invaders: pick a level, then zap the notes marching along the staff. */
export function NoteInvaders({ onBack }: { onBack: () => void }) {
  const { theme } = useApp();
  const [records, setRecords] = usePlayerState<InvaderRecords>('invaders', {}, isInvaderRecords);
  const [levelIndex, setLevelIndex] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const colourOf = (i: number) => theme.units[i % theme.units.length]!;

  if (levelIndex === null) {
    return (
      <div className="invaders">
        <header className="lesson-head">
          <button className="icon-btn" onClick={onBack}>
            <Icon name="back" size={20} />
            <span>Home</span>
          </button>
          <h1>Note Invaders</h1>
        </header>
        <main className="invaders-menu">
          <p className="invaders-how">
            Notes are marching towards your base. Read each one and play it on the piano to zap it before it gets there.
            Any C zaps a C, high or low. Three shields protect your base.
          </p>
          <div className="tiles">
            {INVADER_LEVELS.map((level, i) => {
              const best = records[level.id];
              return (
                <button
                  key={level.id}
                  className="tile invader-tile"
                  style={{ '--unit': colourOf(i) } as React.CSSProperties}
                  onClick={() => {
                    setLevelIndex(i);
                    setRound((r) => r + 1);
                  }}
                >
                  <span className="art invader-art">
                    <InvaderArt level={level} />
                    <span className="level-num">{i + 1}</span>
                  </span>
                  <span className="title">{level.title}</span>
                  <span className="blurb">{level.blurb}</span>
                  <span className="meta">
                    <Stars n={best?.stars ?? 0} size={14} />
                    {best && best.score > 0 && <span className="tag">Best {best.score}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </main>
      </div>
    );
  }

  const level = INVADER_LEVELS[levelIndex]!;
  const nextLevel = INVADER_LEVELS[levelIndex + 1];
  return (
    <InvaderRound
      key={round}
      level={level}
      colour={colourOf(levelIndex)}
      best={records[level.id]?.score ?? 0}
      onFinish={(stars, score) => setRecords((r) => withBest(r, level.id, stars, score))}
      onAgain={() => setRound((r) => r + 1)}
      onNext={
        nextLevel
          ? () => {
              setLevelIndex(levelIndex + 1);
              setRound((r) => r + 1);
            }
          : undefined
      }
      onLevels={() => setLevelIndex(null)}
    />
  );
}

interface RoundProps {
  level: InvaderLevel;
  colour: string;
  best: number;
  onFinish: (stars: number, score: number) => void;
  onAgain: () => void;
  onNext?: () => void;
  onLevels: () => void;
}

type Phase = 'ready' | 'play' | 'paused' | 'done';

function InvaderRound({ level, colour, best, onFinish, onAgain, onNext, onLevels }: RoundProps) {
  const { held, setKeysBase, touch, midi, settings } = useApp();
  const [singing, setSinging] = usePlayerState('invadersSing', true, (v): v is boolean => typeof v === 'boolean');
  const singingRef = useRef(singing);
  singingRef.current = singing;
  const game = useMemo(() => new InvaderGame(level), [level]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fx = useRef<InvaderFx>({ cannonY: null, hurtAt: -10, spacing: 0 });
  /** The best before this round: `best` itself moves up as soon as the round is saved. */
  const [bestBefore] = useState(best);
  const [phase, setPhase] = useState<Phase>('ready');
  const phaseRef = useRef<Phase>('ready');
  phaseRef.current = phase;
  const [, setTick] = useState(0);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);
  const [flash, setFlash] = useState<{ midi: number; good: boolean } | null>(null);
  const finished = useRef(false);

  useEffect(() => setKeysBase(level.keys.low), [level.keys.low, setKeysBase]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawInvaders(
      canvas,
      {
        clef: level.clef,
        invaders: game.invaders,
        time: game.time,
        shields: game.shields,
        maxShields: SHIELDS,
        colour,
        names: false,
        jammed: game.jammed,
      },
      fx.current,
    );
  }, [game, level.clef, colour]);

  const end = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    setPhase('done');
    onFinish(game.stars, game.won ? game.score : 0);
    const options = praiseFor(game.stars);
    speak(options[Math.floor(Math.random() * options.length)]!);
  }, [game, onFinish]);

  // The game loop: move, draw, and react to what happened.
  useEffect(() => {
    if (phase !== 'play') {
      draw();
      return;
    }
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      game.minSpacing = fx.current.spacing;
      const events = game.update((now - last) / 1000);
      last = now;
      for (const e of events) {
        if (e.type === 'land') {
          fx.current.hurtAt = game.time;
          // Keep the microphone from hearing the crash as a note.
          micGate.until = performance.now() + 350;
          synth.drum('snare', 70);
          setMessage({
            text: `That one was ${invaderName(e.invader.midi, e.invader.flat)}. Shield down!`,
            good: false,
          });
          setTick((t) => t + 1);
        } else if (e.type === 'sing') {
          if (singingRef.current) sing(e.invader.midi, e.loudness);
        } else if (e.type === 'boss') {
          // The boss sings its whole tune once as it arrives.
          if (singingRef.current) e.tune.forEach((inv, k) => sing(inv.midi, 0.7, synth.now() + 0.15 + k * 0.3));
          setMessage({ text: 'Boss tune! Zap its notes in order, from the crown along.', good: true });
        } else if (e.type === 'end') {
          end();
        }
      }
      draw();
      if (!game.over) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, game, draw, end]);

  // Redraw when the canvas changes size (it fills the space between the bar and the keys).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [draw]);

  // Keys from every input: the first one starts the wave, then each one fires.
  useEffect(
    () =>
      bus.on((ev) => {
        if (ev.type !== 'on') return;
        if (phaseRef.current === 'ready') {
          setPhase('play');
          return;
        }
        if (phaseRef.current !== 'play') return;
        const result = game.press(ev.midi);
        if (!result) return;
        if (result.type === 'hit') {
          setFlash({ midi: ev.midi, good: true });
          const shout = settings.fun ? STREAKS[result.combo] : undefined;
          setMessage(shout ? { text: shout, good: true } : null);
        } else if (result.type === 'wrong') {
          setFlash({ midi: ev.midi, good: false });
          fx.current.hurtAt = result.shieldLost ? game.time : fx.current.hurtAt;
          micGate.until = performance.now() + 250;
          synth.drum(result.shieldLost ? 'snare' : 'kick', 60);
          const name = result.hint ? invaderName(result.hint.midi, result.hint.flat) : '';
          setMessage({
            text: result.shieldLost
              ? 'Three strikes! Shield down. Look first, then play.'
              : `Strike ${result.strikes}! ${name ? `That one is ${name}.` : ''} Look before you press.`,
            good: false,
          });
        } else if (result.type === 'jammed') {
          setMessage({ text: 'Cannon cooling down. Take a breath and look.', good: false });
        }
        setTick((t) => t + 1);
      }),
    [game, settings.fun],
  );

  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    held.forEach((k) => m.set(k, { fill: flash?.midi === k ? (flash.good ? GOOD : BAD) : NEUTRAL }));
    return m;
  }, [held, flash]);

  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(level.keys.low) : undefined;
  useMidiPress(phase === 'done' ? (game.won && onNext ? onNext : onAgain) : null, phase);

  const togglePause = () => setPhase((p) => (p === 'play' ? 'paused' : p === 'paused' ? 'play' : p));

  return (
    <div className="invaders">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onLevels}>
          <Icon name="back" size={20} />
          <span>Levels</span>
        </button>
        <h1>{level.title}</h1>
        <span className="spacer" />
        <div className="invaders-hud">
          <span className="shields" aria-label={`${game.shields} shields left`}>
            {Array.from({ length: SHIELDS }, (_, i) => (
              <Icon key={i} name="shield" size={20} className={i < game.shields ? 'on' : ''} />
            ))}
          </span>
          <span
            className="strikes"
            aria-label={`${game.strikes} of ${STRIKES} strikes`}
            title="Wrong keys: three break a shield"
          >
            {Array.from({ length: STRIKES }, (_, i) => (
              <Icon key={i} name="close" size={16} className={i < game.strikes ? 'on' : ''} />
            ))}
          </span>
          <span className="hud-score">{game.score}</span>
          <span className="hud-left">
            {game.hits}/{game.total}
          </span>
        </div>
        <button
          className={`icon-btn${singing ? '' : ' off'}`}
          onClick={() => setSinging(!singing)}
          title={
            singing ? 'Invaders sing their notes (tap to make them quiet)' : 'Invaders are quiet (tap to let them sing)'
          }
          aria-pressed={singing}
        >
          <Icon name="sound" size={18} />
        </button>
        {(phase === 'play' || phase === 'paused') && (
          <button className="icon-btn" onClick={togglePause} title={phase === 'play' ? 'Pause' : 'Go on'}>
            <Icon name={phase === 'play' ? 'pause' : 'play'} size={18} />
          </button>
        )}
      </header>
      <div className="invaders-stage">
        <canvas ref={canvasRef} className="invaders-canvas" />
        {phase === 'ready' && (
          <div className="invaders-overlay">
            <h2>Ready?</h2>
            <p>Each invader sings its note, louder as it comes closer.</p>
            <p>Look before you play: a wrong key is a strike, and three strikes break a shield.</p>
            <p>Play any key to start, or press Start.</p>
            <button className="btn primary big" onClick={() => setPhase('play')} autoFocus>
              Start <Icon name="play" size={18} />
            </button>
          </div>
        )}
        {phase === 'paused' && (
          <div className="invaders-overlay">
            <h2>Paused</h2>
            <button className="btn primary big" onClick={togglePause} autoFocus>
              Go on <Icon name="play" size={18} />
            </button>
          </div>
        )}
        {phase === 'done' && (
          <div className="invaders-overlay">
            <h2>{game.won ? 'Wave cleared!' : 'The invaders got through'}</h2>
            {game.won && <Stars n={game.stars} size={34} />}
            <p>
              You zapped {game.hits} of {game.total}.{game.bestCombo >= 3 && ` Best run: ${game.bestCombo} in a row.`}
            </p>
            {game.won && (
              <p className="invaders-score">
                Score {game.score}
                {game.score > bestBefore && bestBefore > 0 && <strong> New best!</strong>}
              </p>
            )}
            {!game.won && <p>Look at where each note sits on the staff. You can do it!</p>}
            <div className="row center">
              <button className={`btn big${game.won && onNext ? '' : ' primary'}`} onClick={onAgain}>
                <Icon name="restart" size={18} /> Play again
              </button>
              {game.won && onNext && (
                <button className="btn primary big" onClick={onNext} autoFocus>
                  Next level <Icon name="next" size={18} />
                </button>
              )}
            </div>
            <MidiHint />
          </div>
        )}
      </div>
      <p className={`msg invaders-msg ${message ? (message.good ? 'good' : 'bad') : ''}`} key={message?.text}>
        {message?.text ?? ' '}
      </p>
      <Keyboard
        low={level.keys.low}
        high={level.keys.high}
        marks={marks}
        hints={hints}
        names={settings.showNames}
        className="find-kb"
      />
    </div>
  );
}
