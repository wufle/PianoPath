import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import { InvaderSound } from '../audio/invaderSound';
import { bus } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import { useMidiPress } from '../input/useMidiPress';
import {
  INVADER_LEVELS,
  InvaderGame,
  SHIELDS,
  STREAK_STEP,
  STRIKES,
  MAX_MULTIPLIER,
  invaderName,
  isEndless,
  isInvaderRecords,
  whereOnStaff,
  withBest,
  type InvaderEvent,
  type InvaderLevel,
  type InvaderRecords,
} from '../music/invaders';
import { usePlayerState } from '../usePlayerState';
import { Stars } from './Home';
import { Icon } from './Icon';
import { InvaderArt } from './InvaderArt';
import { drawInvaders, newInvaderFx } from './invadersDraw';
import { Keyboard, type KeyMark } from './Keyboard';
import { MidiHint } from './MidiHint';
import './invaders.css';

const GOOD = '#22B573';
const BAD = '#F2545B';
const NEUTRAL = '#B9C3DA';

const calmMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Note Invaders: pick a level, then zap the notes marching along the staff. */
export function NoteInvaders({ onBack }: { onBack: () => void }) {
  const { theme } = useApp();
  const [records, setRecords] = usePlayerState<InvaderRecords>('invaders', {}, isInvaderRecords);
  const [levelIndex, setLevelIndex] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const colourOf = (i: number) => theme.units[i % theme.units.length]!;

  if (levelIndex === null) {
    const stars = INVADER_LEVELS.reduce((n, l) => n + (isEndless(l) ? 0 : (records[l.id]?.stars ?? 0)), 0);
    const starsMax = INVADER_LEVELS.filter((l) => !isEndless(l)).length * 3;
    const score = INVADER_LEVELS.reduce((n, l) => n + (records[l.id]?.score ?? 0), 0);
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
            Notes are marching on your base. Read each one off the staff and play it to blast it. Any octave counts. Three
            waves per level, a formation at the end of each, and they get faster.
          </p>
          {score > 0 && (
            <p className="invaders-total">
              <span>
                <strong>
                  {stars}/{starsMax}
                </strong>{' '}
                stars
              </span>
              <span>
                <strong>{score.toLocaleString()}</strong> points in all
              </span>
            </p>
          )}
          <div className="tiles">
            {INVADER_LEVELS.map((level, i) => {
              const best = records[level.id];
              const endless = isEndless(level);
              return (
                <button
                  key={level.id}
                  className={`tile invader-tile${endless ? ' endless' : ''}`}
                  style={{ '--unit': colourOf(i) } as React.CSSProperties}
                  onClick={() => {
                    setLevelIndex(i);
                    setRound((r) => r + 1);
                  }}
                >
                  <span className="art invader-art">
                    <InvaderArt level={level} />
                    <span className="level-num">{endless ? '∞' : i + 1}</span>
                  </span>
                  <span className="title">{level.title}</span>
                  <span className="blurb">{level.blurb}</span>
                  <span className="meta">
                    <Stars n={best?.stars ?? 0} size={14} />
                    {endless && best?.waves ? <span className="tag">Wave {best.waves}</span> : null}
                    {best && best.score > 0 && <span className="tag">Best {best.score.toLocaleString()}</span>}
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
      onFinish={(stars, score, waves) =>
        setRecords((r) => withBest(r, level.id, stars, score, isEndless(level) ? waves : undefined))
      }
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
  onFinish: (stars: number, score: number, waves: number) => void;
  onAgain: () => void;
  onNext?: () => void;
  onLevels: () => void;
}

type Phase = 'ready' | 'play' | 'paused' | 'done';

/** The big words between waves. */
interface Banner {
  big: string;
  small?: string;
  id: number;
}

const LEVEL_UP: Record<number, string> = { 2: 'Streak x2.', 3: 'Streak x3.', 4: 'Streak x4. Max.' };

function InvaderRound({ level, colour, best, onFinish, onAgain, onNext, onLevels }: RoundProps) {
  const { held, setKeysBase, touch, midi, settings, mic } = useApp();
  const [soundOn, setSoundOn] = usePlayerState('invadersSing', true, (v): v is boolean => typeof v === 'boolean');
  const game = useMemo(() => new InvaderGame(level), [level]);
  const sound = useMemo(() => new InvaderSound(), []);
  sound.on = soundOn;
  sound.mic = mic.status === 'on';
  const calm = useMemo(calmMotion, []);
  const endless = isEndless(level);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fx = useRef(newInvaderFx());
  /** The best before this round: `best` itself moves up as soon as the round is saved. */
  const [bestBefore] = useState(best);
  const [phase, setPhase] = useState<Phase>('ready');
  const phaseRef = useRef<Phase>('ready');
  phaseRef.current = phase;
  const [, setTick] = useState(0);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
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
        iced: game.iced,
        calm,
      },
      fx.current,
    );
  }, [game, level.clef, colour, calm]);

  const shake = useCallback(
    (amount: number) => {
      fx.current.shakeAt = game.time;
      fx.current.shake = amount;
    },
    [game],
  );

  const end = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    setPhase('done');
    setBanner(null);
    if (!game.won) sound.lost();
    // Endless runs always end with the base down, but the score and waves still count.
    onFinish(game.stars, game.won || endless ? game.score : 0, game.cleared);
  }, [game, sound, onFinish, endless]);

  /** What the screen does about each thing the game says happened. */
  const react = useCallback(
    (e: InvaderEvent) => {
      switch (e.type) {
        case 'march':
          sound.march(e.beat, e.loudness);
          if (e.singer) sound.sing(e.singer.midi, e.loudness);
          break;
        case 'boss':
          sound.singTune(e.tune.map((i) => i.midi));
          setMessage({ text: 'Formation. Left to right, starting at the crown.', good: true });
          break;
        case 'wave':
          if (e.wave > 1) setBanner({ big: `Wave ${e.wave}`, small: 'Faster.', id: e.wave });
          break;
        case 'cleared':
          sound.cleared(e.perfect);
          setBanner({
            big: e.perfect ? 'Perfect wave' : `Wave ${e.wave} cleared`,
            small: e.perfect ? `+${e.bonus.toLocaleString()}` : undefined,
            id: e.wave + 0.5,
          });
          setMessage(null);
          break;
        case 'hit': {
          fx.current.firedAt = game.time;
          sound.zap(e.invader.kind, e.invader.boss);
          if (e.levelUp) sound.levelUp(e.multiplier);
          const special =
            e.invader.kind === 'gold'
              ? 'Gold. Triple points.'
              : e.invader.kind === 'repair'
                ? 'Shield back.'
                : e.invader.kind === 'ice'
                  ? 'Frozen. Four seconds.'
                  : null;
          if (special) setMessage({ text: special, good: true });
          else if (e.levelUp) setMessage({ text: LEVEL_UP[e.multiplier] ?? `x${e.multiplier}`, good: true });
          break;
        }
        case 'wrong': {
          sound.jam();
          shake(e.shieldLost ? 1 : 0.4);
          if (e.shieldLost) {
            fx.current.hurtAt = game.time;
            sound.shield();
          }
          const name = e.hint ? invaderName(e.hint.midi, e.hint.flat) : '';
          setMessage({
            text: e.shieldLost
              ? 'Three strikes. Shield down.'
              : `Strike ${e.strikes}.${name ? ` That's ${name}.` : ''}`,
            good: false,
          });
          break;
        }
        case 'jammed':
          setMessage({ text: 'Jammed. Look first.', good: false });
          break;
        case 'land':
          fx.current.hurtAt = game.time;
          shake(1);
          sound.shield();
          setMessage({ text: `${invaderName(e.invader.midi, e.invader.flat)} got through. Shield down.`, good: false });
          break;
        case 'end':
          end();
          break;
        default:
          break;
      }
    },
    [game, sound, shake, end],
  );

  // The game loop: move, draw, and react to what happened.
  useEffect(() => {
    if (phase !== 'play') {
      draw();
      return;
    }
    let raf = 0;
    let last = performance.now();
    let shown = '';
    const frame = (now: number) => {
      game.minSpacing = fx.current.spacing;
      // A long gap (a stalled tab) shouldn't throw everything at the base at once.
      const events = game.update(Math.min(0.1, (now - last) / 1000));
      last = now;
      for (const e of events) react(e);
      draw();
      // The bar over the round only changes when one of these does.
      const hud = `${game.shields}${game.strikes}${game.score}${game.combo}${game.wave}${game.iced}`;
      if (hud !== shown) {
        shown = hud;
        setTick((t) => t + 1);
      }
      if (!game.over) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, game, draw, react]);

  // Pause when the page is hidden (another tab, the phone locked).
  useEffect(() => {
    const onHide = () => {
      if (document.hidden && phaseRef.current === 'play') setPhase('paused');
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  // Redraw when the canvas changes size (it fills the space between the bar and the keys).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [draw]);

  // Keys from every input: the first one starts the round, then each one fires.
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
        if (result.type === 'hit') setFlash({ midi: ev.midi, good: true });
        else if (result.type === 'wrong') setFlash({ midi: ev.midi, good: false });
        react(result);
        setTick((t) => t + 1);
      }),
    [game, react],
  );

  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    held.forEach((k) => m.set(k, { fill: flash?.midi === k ? (flash.good ? GOOD : BAD) : NEUTRAL }));
    return m;
  }, [held, flash]);

  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(level.keys.low) : undefined;
  const won = game.won;
  useMidiPress(phase === 'done' ? (won && onNext ? onNext : onAgain) : null, phase);

  const togglePause = () => setPhase((p) => (p === 'play' ? 'paused' : p === 'paused' ? 'play' : p));

  const mult = game.multiplier;
  const streakFill = mult >= MAX_MULTIPLIER ? 1 : (game.combo % STREAK_STEP) / STREAK_STEP;
  const mixups = phase === 'done' ? game.topMixups(3) : [];
  const tip = mixups[0] ? whereOnStaff(level, mixups[0].want) : null;
  const newBest = game.score > bestBefore && bestBefore > 0 && (won || endless);

  return (
    <div className="invaders round">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onLevels}>
          <Icon name="back" size={20} />
          <span>Levels</span>
        </button>
        <h1>{level.title}</h1>
        <span className="spacer" />
        <div className="invaders-hud">
          <span className="hud-wave">
            Wave {game.wave}
            {endless ? '' : `/${level.waves}`}
          </span>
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
          <span className="streak" title={`${STREAK_STEP} in a row for each step, up to x${MAX_MULTIPLIER}`}>
            <span className={`mult${mult > 1 ? ' hot' : ''}`} key={mult}>
              x{mult}
            </span>
            <span className="streak-bar" aria-hidden>
              <span style={{ width: `${streakFill * 100}%` }} />
            </span>
          </span>
          <span className="hud-score">{game.score.toLocaleString()}</span>
        </div>
        <button
          className={`icon-btn${soundOn ? '' : ' off'}`}
          onClick={() => setSoundOn(!soundOn)}
          title={soundOn ? 'Sound on (tap for quiet)' : 'Sound off (tap to turn it on)'}
          aria-pressed={soundOn}
        >
          <Icon name="sound" size={18} />
        </button>
        {(phase === 'play' || phase === 'paused') && (
          <button className="icon-btn" onClick={togglePause} title={phase === 'play' ? 'Pause' : 'Go on'}>
            <Icon name={phase === 'play' ? 'pause' : 'play'} size={18} />
          </button>
        )}
      </header>
      <div className={`invaders-stage${game.iced ? ' iced' : ''}`}>
        <canvas ref={canvasRef} className="invaders-canvas" />
        {banner && phase === 'play' && (
          <div className="invaders-banner" key={banner.id} onAnimationEnd={() => setBanner(null)}>
            <strong>{banner.big}</strong>
            {banner.small && <span>{banner.small}</span>}
          </div>
        )}
        {phase === 'ready' && (
          <div className="invaders-overlay">
            <h2>{level.title}</h2>
            <ul className="invaders-rules">
              <li>
                <Icon name="note" size={18} />
                <span>
                  Read the note, play it, it's gone. <b>Any octave counts.</b>
                </span>
              </li>
              <li>
                <Icon name="close" size={18} />
                <span>
                  Wrong key: a strike and a jammed cannon. <b>Three strikes break a shield.</b>
                </span>
              </li>
              <li>
                <Icon name="flame" size={18} />
                <span>
                  {STREAK_STEP} in a row raises the multiplier, up to x{MAX_MULTIPLIER}. One miss resets it.
                </span>
              </li>
              <li>
                <Icon name="star" size={18} />
                <span>Gold is triple points. Green brings a shield back. Blue freezes them.</span>
              </li>
            </ul>
            <button className="btn primary big" onClick={() => setPhase('play')} autoFocus>
              Start <Icon name="play" size={18} />
            </button>
            <p className="muted">or play any key</p>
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
            <h2>{endless ? `Lasted ${game.cleared} ${game.cleared === 1 ? 'wave' : 'waves'}` : won ? 'Base held' : 'Base down'}</h2>
            {(won || endless) && <Stars n={game.stars} size={34} />}
            {(won || endless) && (
              <p className="invaders-score">
                {game.score.toLocaleString()}
                {newBest && <strong> New best</strong>}
              </p>
            )}
            <div className="invaders-stats">
              <span>
                <b>{Math.round(game.accuracy * 100)}%</b> accuracy
              </span>
              <span>
                <b>{game.bestCombo}</b> best streak
              </span>
              <span>
                <b>{game.hits}</b> blasted
              </span>
              {!endless && !won && (
                <span>
                  <b>
                    {game.cleared}/{level.waves}
                  </b>{' '}
                  waves
                </span>
              )}
            </div>
            {mixups.length > 0 && (
              <ul className="invaders-mixups">
                {mixups.map((m) => (
                  <li key={`${m.want}>${m.played ?? ''}`}>
                    {m.played ? (
                      <>
                        Played <b>{m.played}</b> for <b>{m.want}</b>
                      </>
                    ) : (
                      <>
                        <b>{m.want}</b> got through
                      </>
                    )}
                    {m.times > 1 && ` ×${m.times}`}
                  </li>
                ))}
                {tip && <li className="tip">{tip}</li>}
              </ul>
            )}
            {mixups.length === 0 && won && <p>Not one wrong key.</p>}
            <div className="row center">
              <button className={`btn big${won && onNext ? '' : ' primary'}`} onClick={onAgain}>
                <Icon name="restart" size={18} /> Again
              </button>
              {won && onNext && (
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
