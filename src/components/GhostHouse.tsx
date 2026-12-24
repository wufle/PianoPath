/** Ghost House: sneak past what's asleep with soft notes, and blow away what isn't with loud ones. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import { say } from '../audio/phrases';
import { speak, stopSpeaking } from '../audio/speech';
import { Spooky, type SpookyMood } from '../audio/spooky';
import { synth } from '../audio/synth';
import { VOICES } from '../audio/voices';
import { bus, markAppSounding, micGate } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import { useMidiPress } from '../input/useMidiPress';
import {
  BATTERIES,
  GHOST_LEVELS,
  GhostGame,
  SIGNS,
  example,
  isGhostRecords,
  withGhostBest,
  type Ask,
  type Encounter,
  type GhostLevel,
  type GhostRecords,
  type GhostResult,
} from '../music/ghosthouse';
import { dialStrength, type TouchSource } from '../music/touch';
import { usePlayerState } from '../usePlayerState';
import { avatarLook } from './Avatar';
import { GhostPic } from './ghosthouse/GhostPic';
import { Battery, TouchGraph, TouchMeter, TouchSign, TuneStrip } from './ghosthouse/Sign';
import { Stage, touchColour } from './ghosthouse/stage';
import { TouchCheck } from './ghosthouse/TouchCheck';
import { useTouch, type Touch } from './ghosthouse/useTouch';
import './ghosthouse/ghosthouse.css';
import { Stars } from './Home';
import { Icon } from './Icon';
import { Keyboard, type KeyMark } from './Keyboard';
import { MidiHint } from './MidiHint';

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const NEXT_KEY = '#A98BFF';
const WRONG_KEY = '#8A8FA8';
/** A long stone hall: soft notes hang in the air, loud ones boom. */
const HOUSE_ECHO = { tail: 3.4, wet: 0.3, predelay: 0.02, tone: 5200 };

interface Props {
  avatar: string;
  onBack: () => void;
}

export default function GhostHouse({ avatar, onBack }: Props) {
  const { theme, midi, mic } = useApp();
  const [records, setRecords] = usePlayerState<GhostRecords>('ghostHouse', {}, isGhostRecords);
  const touch = useTouch();
  const [levelIndex, setLevelIndex] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const [checking, setChecking] = useState(false);
  const [scares, setScares] = usePlayerState('ghostScares', true, isBool);

  useEffect(() => {
    synth.setRoom(HOUSE_ECHO);
    speak(say.ghost.intro);
    return () => {
      synth.setRoom(null);
      stopSpeaking();
    };
  }, []);

  const open = (i: number) => {
    setLevelIndex(i);
    setRound((r) => r + 1);
  };
  const feels = touch.source === 'midi' || touch.source === 'mic' ? touch.source : null;

  if (feels && (checking || (levelIndex !== null && touch.needsCheck)))
    return (
      <TouchCheck
        kind={feels}
        onDone={(p) => {
          touch.saveProfile(feels, p);
          setChecking(false);
        }}
        onBack={() => {
          setChecking(false);
          setLevelIndex(null);
        }}
      />
    );

  if (levelIndex !== null) {
    const level = GHOST_LEVELS[levelIndex]!;
    return (
      <GhostRound
        key={round}
        level={level}
        avatar={avatar}
        touch={touch}
        firstTime={!records[level.id]?.stars}
        scares={scares}
        best={records[level.id]?.score ?? 0}
        onFinish={(stars, percent, score) => setRecords((r) => withGhostBest(r, level.id, stars, percent, score))}
        onAgain={() => setRound((r) => r + 1)}
        onNext={GHOST_LEVELS[levelIndex + 1] ? () => open(levelIndex + 1) : undefined}
        onLevels={() => setLevelIndex(null)}
      />
    );
  }

  const files = GHOST_LEVELS.filter((l) => records[l.id]?.stars).length;
  const howto: Record<TouchSource, string> = {
    midi: touch.flat
      ? 'Your keyboard plays every note at the same volume, so set soft or loud with the slider.'
      : 'Your keyboard feels how hard you hit it. So do they.',
    mic: 'The microphone is listening to how loud you play. Kick everyone else out of the room.',
    screen: 'Tap high on a key for soft, low for loud. A real keyboard is scarier.',
    keys: 'Up and down arrows set how loud, then play. A real keyboard is scarier.',
  };

  return (
    <div className="ghosthouse">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onBack}>
          <Icon name="back" size={20} />
          <span>Home</span>
        </button>
        <h1>Ghost House</h1>
      </header>
      <main className="ghost-menu">
        <section className="ghost-hero">
          <div className="ghost-hero-words">
            <p className="ghost-rules">
              <span>
                <b className="soft">Soft</b> gets you past the ones asleep.
              </span>
              <span>
                <b className="loud">LOUD</b> gets rid of the ones that aren’t.
              </span>
              <span>
                <b>Nothing at all</b> when the eye is open.
              </span>
            </p>
            <p className="ghost-input">
              <Icon name={touch.source === 'mic' ? 'mic' : 'keyboard'} size={18} />
              <span>
                {howto[touch.source]}
                {feels && !touch.needsCheck && (
                  <button className="link" onClick={() => setChecking(true)}>
                    {touch.flat ? 'Check my keyboard again' : 'Check my touch again'}
                  </button>
                )}
                {!feels && midi.devices.length === 0 && mic.status !== 'on' && ' Plug one in whenever.'}
              </span>
            </p>
          </div>
          <div className="ghost-hero-pics">
            <GhostPic size={112} mood="sleep" tint="#6FD6B8" alive />
            <GhostPic size={150} mood="grump" tint="#D9566B" eyes={3} horns alive />
          </div>
        </section>
        <div className="ghost-files">
          <h2>
            {files === 0
              ? 'Pick a room. No refunds.'
              : files === GHOST_LEVELS.length
                ? 'Every file closed. They’re scared of you now.'
                : `Case files: ${files} of ${GHOST_LEVELS.length}`}
          </h2>
          <button className="btn small ghost" onClick={() => setScares(!scares)} aria-pressed={scares}>
            Jump scares: {scares ? 'on' : 'off'}
          </button>
        </div>
        <div className="tiles">
          {GHOST_LEVELS.map((level, i) => {
            const best = records[level.id];
            return (
              <button
                key={level.id}
                className="tile ghost-tile"
                style={{ '--unit': theme.units[i % theme.units.length] } as React.CSSProperties}
                onClick={() => open(i)}
              >
                <span className={`art ghost-art room-${level.room}`}>
                  <span className="level-num">{i + 1}</span>
                  <GhostPic
                    size={92}
                    hat={level.resident.hat}
                    tint={level.resident.tint}
                    hidden={!best?.stars}
                    mood="happy"
                  />
                  <TouchSign ask={level.teach} size={26} />
                </span>
                <span className="title">{level.title}</span>
                {best?.stars ? (
                  <span className="blurb file">
                    <b>{level.resident.name}</b> ({level.resident.died}). {level.resident.file}
                  </span>
                ) : (
                  <span className="blurb">{level.blurb}</span>
                )}
                <span className="meta">
                  <Stars n={best?.stars ?? 0} size={14} />
                  {best?.score ? <span className="tag">{best.score.toLocaleString('en')}</span> : null}
                </span>
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
}

// ---------------------------------------------------------------- one round

type Phase = 'ready' | 'play' | 'paused' | 'done';
interface Message {
  text: string;
  good: boolean;
}

const DO: Record<Ask, string> = {
  soft: 'Shh. Play softly',
  medium: 'Knock. Medium. Don’t overdo it',
  loud: 'IN YOUR WAY. Play LOUD',
  grow: 'Each note louder',
  fade: 'Each note softer',
  still: 'Don’t. Play. Anything.',
};
const PASSED: Record<Ask, string[]> = {
  soft: ['Never even knew you were there.', 'Like a ninja. A nervous one.', 'Still snoring. Keep moving.'],
  medium: ['The door hates you, but it’s open.', 'Fine. Come in.'],
  loud: ['Splat. That’s going to stain.', 'And don’t come back.', 'It’s on the ceiling now.'],
  grow: ['Lights on. It left. Rude.', 'Too bright for it. Good.'],
  fade: ['Finally. Some peace.', 'Out cold. Back away slowly.'],
  still: ['It looked right at you. Nice nerve.', 'Eye closed. You can breathe.'],
};
const CAUGHT = {
  front: 'You just stood there! Hit it LOUD next time.',
  behind: 'Something got you from behind. Don’t hang about.',
};

/** How to do it differently, for the way they're playing. */
function tip(fix: 'softer' | 'louder', touch: Touch): string {
  if (touch.usesDial) return fix === 'softer' ? 'Move the slider down.' : 'Move the slider up.';
  if (touch.source === 'screen')
    return fix === 'softer' ? 'Tap nearer the top of the key.' : 'Tap nearer the bottom of the key.';
  return fix === 'softer'
    ? 'Press the key down slowly instead of hitting it.'
    : 'Use the weight of your whole arm, and drop it in.';
}

function problem(r: Extract<GhostResult, { type: 'played' }>): string {
  switch (r.ask) {
    case 'soft':
      return r.batteryLost ? 'Well, everyone’s awake now.' : 'Too loud. One of them moved.';
    case 'medium':
      return r.fix === 'louder' ? 'The door didn’t hear that. Bit louder.' : 'Whoa. Knock, don’t demolish.';
    case 'loud':
      return r.verdict === 'miss' ? 'It’s laughing at you. MUCH louder.' : 'It flinched. Louder!';
    case 'grow':
      if (r.index === 0) return 'Start quieter, or there’s nowhere left to go.';
      return r.restarted ? 'That was quieter. Lights out. Start again, soft.' : 'Needs to be louder than the last one.';
    case 'fade':
      if (r.index === 0) return 'It can’t hear you over the screaming. Start loud.';
      return r.restarted
        ? 'That was louder. It’s furious. Start again, loud.'
        : 'Needs to be softer than the last one.';
    case 'still':
      return 'It HEARD that. Hands off the keys until the eye shuts.';
  }
}

interface RoundProps {
  level: GhostLevel;
  avatar: string;
  touch: Touch;
  firstTime: boolean;
  /** The score to beat. */
  best: number;
  scares: boolean;
  onFinish: (stars: number, percent: number, score: number) => void;
  onAgain: () => void;
  onNext?: () => void;
  onLevels: () => void;
}

function GhostRound({
  level,
  avatar,
  touch,
  firstTime,
  best,
  scares,
  onFinish,
  onAgain,
  onNext,
  onLevels,
}: RoundProps) {
  const { held, setKeysBase, touch: touchScreen, settings, mic } = useApp();
  const [music, setMusic] = usePlayerState('ghostMusic', true, isBool);
  const game = useMemo(() => new GhostGame(level), [level]);
  const calm = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, []);
  const stage = useMemo(() => new Stage(level, avatarLook(avatar), calm, scares), [level, avatar, calm, scares]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const phaseRef = useRef<Phase>('ready');
  phaseRef.current = phase;
  const [, setTick] = useState(0);
  const redraw = () => setTick((t) => t + 1);
  const [message, setMessage] = useState<Message | null>(null);
  const [flash, setFlash] = useState<{ midi: number; colour: string } | null>(null);
  const spooky = useRef<Spooky | null>(null);
  const finished = useRef(false);
  const wasNew = useRef(firstTime);
  const toBeat = useRef(best);
  const [demo, setDemo] = useState<{ midi: number; level: number } | null>(null);
  const timers = useRef<number[]>([]);
  const sounding = useRef<((at: number) => void)[]>([]);
  // The microphone would hear the music, so a real piano plays in a quiet house.
  const listening = touch.source === 'mic' || mic.status === 'on';
  const musicOn = music && !listening;
  const musicRef = useRef(musicOn);
  musicRef.current = musicOn;

  useEffect(() => setKeysBase(level.keys.low <= 60 ? (level.keys.low < 60 ? 48 : 60) : 60), [level, setKeysBase]);

  useEffect(() => {
    speak(say.ghost.level[level.id]!);
    return () => {
      stopSpeaking();
      timers.current.forEach(clearTimeout);
      sounding.current.forEach((stop) => stop(0));
      spooky.current?.stop();
      spooky.current = null;
    };
  }, [level]);

  /** Sound can only start after a tap or a key, so it's made when first needed. */
  const sound = useCallback((): Spooky | null => {
    if (!spooky.current) {
      const g = synth.graph();
      if (!g) return null;
      spooky.current = new Spooky(g.ctx, g.master);
      spooky.current.start();
      spooky.current.setMusic(musicRef.current);
    }
    return spooky.current;
  }, []);
  useEffect(() => spooky.current?.setMusic(musicOn), [musicOn]);

  /** The music follows what's in front of you. A tune room leaves the music to the player. */
  const setMood = useCallback(() => {
    const s = sound();
    const e = game.encounter;
    if (!s) return;
    if (level.tune || phaseRef.current !== 'play' || !e) return s.setMood('silent');
    const moods: Record<Ask, SpookyMood> = {
      soft: 'sneak',
      medium: 'knock',
      loud: 'danger',
      grow: 'lamps',
      fade: 'scream',
      still: 'still',
    };
    const tension = { loud: game.near, still: game.held, soft: game.behind, medium: game.behind }[e.ask as string];
    s.setMood(moods[e.ask], tension ?? game.done / e.count);
  }, [sound, game, level]);

  const stopDemo = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    sounding.current.forEach((stop) => stop(synth.now()));
    sounding.current = [];
    setDemo(null);
  }, []);

  const start = useCallback(() => {
    stopSpeaking();
    stopDemo();
    micGate.until = performance.now() + 250;
    setPhase('play');
  }, [stopDemo]);

  const listen = () => {
    stopSpeaking();
    stopDemo();
    const notes = example(level);
    const t0 = synth.now() + 0.15;
    const total = Math.max(...notes.map((n) => n.at + n.length));
    micGate.until = performance.now() + (total + 0.6) * 1000;
    for (const n of notes) {
      sounding.current.push(synth.tone(VOICES.piano, n.midi, t0 + n.at, n.length, dialStrength(n.level)));
      markAppSounding(n.midi, total + 0.5);
      timers.current.push(window.setTimeout(() => setDemo(n), (0.15 + n.at) * 1000));
    }
    timers.current.push(window.setTimeout(() => setDemo(null), (0.15 + total) * 1000));
  };

  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const end = useCallback(
    (won: boolean) => {
      if (finished.current) return;
      finished.current = true;
      stage.finish(won);
      const s = sound();
      s?.setMood('silent');
      if (won) s?.win();
      else s?.lose();
      micGate.until = performance.now() + 2500;
      if (won) finishRef.current(game.stars, Math.round(game.touch * 100), game.score);
      // Let the ending play out before the score covers it.
      timers.current.push(
        window.setTimeout(
          () => {
            setPhase('done');
            speak(won ? say.ghost.won[game.stars]! : say.ghost.lost);
          },
          won ? 3000 : 2200,
        ),
      );
    },
    [game, stage, sound],
  );

  // The loop: move, light, draw. It keeps going behind the overlays so the house stays alive.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      // A frame's time can be a little before the loop started.
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      if (phaseRef.current === 'play') {
        const wasWaiting = game.waiting;
        for (const e of game.update(dt)) {
          if (e.type === 'caught') {
            micGate.until = performance.now() + 700;
            stage.caught(e.from, game.at);
            sound()?.wake();
            setMessage({ text: CAUGHT[e.from], good: false });
            redraw();
          } else if (e.type === 'survived') {
            stage.survived(e.at);
            sound()?.eyeShuts();
            setMessage({ text: PASSED.still[e.at % 2]!, good: true });
            redraw();
          } else end(e.won);
        }
        if (wasWaiting !== game.waiting) redraw();
        setMood();
      }
      if (phaseRef.current !== 'paused') stage.update(dt, game);
      if (canvasRef.current) stage.draw(canvasRef.current, game);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [game, stage, end, sound, setMood]);

  /** Sounds for what a note did. */
  const react = useCallback(
    (r: Extract<GhostResult, { type: 'played' }>, encounter: Encounter) => {
      const s = sound();
      if (!s) return;
      if (r.verdict !== 'good' || r.passed) micGate.until = performance.now() + 220;
      if (r.verdict === 'good') {
        const low = encounter.bass?.[r.index];
        if (low && !listening) {
          s.answer(low, r.level);
          markAppSounding(low, 0.5);
        }
        if (r.ask === 'soft' && !level.tune) s.tiptoe();
        if (r.ask === 'loud') {
          if (r.passed) s.flee(!!encounter.boss);
          else if (!level.tune) s.hit();
        }
        if (r.ask === 'medium') {
          s.knock(r.level);
          if (r.passed) s.doorOpens();
        }
        if (r.ask === 'grow' && !level.tune) s.lamp(r.index, r.level);
        if (r.ask === 'grow' && r.passed && !level.tune) s.lampsBright();
        if (r.ask === 'fade') {
          if (r.passed) s.asleep();
          else s.soothe(r.index);
        }
        return;
      }
      if (r.batteryLost) {
        micGate.until = performance.now() + 800;
        return s.wake();
      }
      if (r.ask === 'soft') s.stir();
      if (r.ask === 'medium') s.knock(r.level);
      if (r.ask === 'loud') s.giggle();
      if (r.ask === 'grow') r.restarted ? s.lampsOut() : s.blow();
      if (r.ask === 'fade') s.sob();
    },
    [sound, level, listening],
  );

  const touchRef = useRef(touch);
  touchRef.current = touch;
  useEffect(
    () =>
      bus.on((ev) => {
        if (ev.type !== 'on') return;
        if (phaseRef.current === 'ready') return start();
        if (phaseRef.current !== 'play') return;
        const at = game.at;
        const encounter = game.encounter;
        const v = touchRef.current.levelOf(ev);
        const r = game.play(v, ev.midi);
        if (!r || !encounter) return;
        if (r.type === 'wrongKey') {
          stage.wrongKey();
          sound()?.creak(0.03);
          setFlash({ midi: ev.midi, colour: WRONG_KEY });
          setMessage({
            text: `Creak. Wrong key. Look for ${encounter.names?.[game.done] ?? 'the lit key'}.`
              .replace('#', '♯')
              .replace(/([A-G])b\b/, '$1♭'),
            good: false,
          });
        } else {
          stage.played(r, at, !!level.tune);
          react(r, encounter);
          setFlash({ midi: ev.midi, colour: touchColour(r.level) });
          if (r.verdict === 'good') {
            const cheers = PASSED[r.ask];
            if (r.passed) setMessage({ text: cheers[at % cheers.length]!, good: true });
            else setMessage((m) => (m && !m.good ? null : m));
          } else {
            const help = game.struggling >= 2 && r.fix ? ` ${tip(r.fix, touchRef.current)}` : '';
            setMessage({ text: problem(r) + help, good: false });
          }
        }
        redraw();
      }),
    [game, stage, level, start, react, sound],
  );

  const encounter = game.encounter;
  const want = phase === 'play' ? game.want : null;
  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    if (want !== null) m.set(want, { ring: NEXT_KEY });
    if (demo) m.set(demo.midi, { fill: touchColour(demo.level) });
    held.forEach((k) => m.set(k, { fill: flash?.midi === k ? flash.colour : WRONG_KEY }));
    return m;
  }, [held, flash, want, demo]);

  const hints = !touchScreen && touch.source === 'keys' ? computerKeyLabels(level.keys.low < 60 ? 48 : 60) : undefined;
  useMidiPress(phase === 'done' ? (game.won && onNext ? onNext : onAgain) : null, phase, 1500);
  const togglePause = () => {
    setPhase((p) => (p === 'play' ? 'paused' : p === 'paused' ? 'play' : p));
    spooky.current?.setMood('silent');
  };
  const record = game.won && game.score > toBeat.current && toBeat.current > 0;
  const percent = Math.round(game.touch * 100);

  return (
    <div className="ghosthouse">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onLevels} aria-label="Rooms">
          <Icon name="back" size={20} />
          <span>Rooms</span>
        </button>
        <h1>{level.title}</h1>
        <span className="spacer" />
        <span className="ghost-score" aria-label={`Score ${game.score}, times ${game.multiplier}`}>
          <b>{game.score.toLocaleString('en')}</b>
          {game.multiplier > 1 && (
            <i key={game.multiplier} className={`x${game.multiplier}`}>
              ×{game.multiplier}
            </i>
          )}
        </span>
        <span className="batteries" role="img" aria-label={`${game.batteries} of ${BATTERIES} batteries left`}>
          {Array.from({ length: BATTERIES }, (_, i) => (
            <Battery key={i} lit={i < game.batteries} />
          ))}
        </span>
        <span className="house-progress" role="img" aria-label={`${game.progress} of ${game.total} notes`}>
          <i style={{ width: `${(game.progress / game.total) * 100}%` }} />
        </span>
        <button
          className={`icon-btn${musicOn ? '' : ' off'}`}
          onClick={() => setMusic(!music)}
          disabled={listening}
          title={
            listening
              ? 'No music, so the microphone only hears you'
              : music
                ? 'Music is on (tap to turn it off)'
                : 'Music is off (tap to turn it on)'
          }
          aria-pressed={musicOn}
        >
          <Icon name="sound" size={18} />
        </button>
        {(phase === 'play' || phase === 'paused') && (
          <button className="icon-btn" onClick={togglePause} title={phase === 'play' ? 'Pause' : 'Go on'}>
            <Icon name={phase === 'play' ? 'pause' : 'play'} size={18} />
          </button>
        )}
      </header>

      <div className={`ghost-sign${level.tune ? ' with-tune' : ''}`}>
        {encounter ? (
          <>
            <div className="ghost-ask" key={game.at}>
              <TouchSign ask={encounter.ask} />
              <span>
                <strong>{DO[encounter.ask]}</strong>
                <small>
                  {SIGNS[encounter.ask].word} = {SIGNS[encounter.ask].means}
                </small>
              </span>
            </div>
            {encounter.notes && <TuneStrip encounter={encounter} done={game.done} />}
          </>
        ) : (
          <div className="ghost-ask">
            <span>
              <strong>{game.won ? 'You’re out.' : ' '}</strong>
            </span>
          </div>
        )}
        <TouchMeter encounter={encounter} game={game} />
      </div>

      <div className="ghost-stage">
        <canvas ref={canvasRef} className="ghost-canvas" />
        {touch.usesDial && phase !== 'done' && (
          <label className="touch-dial" title="Up and down arrows">
            <span>loud</span>
            <input
              type="range"
              min={0}
              max={1}
              step={1 / 6}
              value={touch.dial}
              onChange={(e) => touch.setDial(Number(e.target.value))}
              onPointerUp={(e) => e.currentTarget.blur()}
              tabIndex={-1}
              aria-label="How loudly to play"
              style={{ accentColor: touchColour(touch.dial) }}
            />
            <span>soft</span>
          </label>
        )}
        {phase === 'ready' && (
          <div className="ghost-overlay">
            <div className="ghost-card">
              <TouchSign ask={level.teach} size={58} />
              <h2>{level.title}</h2>
              {level.tune && <p className="ghost-tune">{level.tune}</p>}
              <p>{say.ghost.level[level.id]}</p>
              <div className="row center">
                <button className="btn ghost big" onClick={listen}>
                  <Icon name="ear" size={18} /> Listen
                </button>
                <button className="btn primary big" onClick={start} autoFocus>
                  Go in <Icon name="play" size={18} />
                </button>
              </div>
              <MidiHint />
            </div>
          </div>
        )}
        {phase === 'paused' && (
          <div className="ghost-overlay">
            <div className="ghost-card">
              <h2>Paused. They’ll wait.</h2>
              <button className="btn primary big" onClick={togglePause} autoFocus>
                Keep going <Icon name="play" size={18} />
              </button>
            </div>
          </div>
        )}
        {phase === 'done' && (
          <div className="ghost-overlay">
            <div className="ghost-card result">
              <div className="result-who">
                {game.won ? (
                  <>
                    <GhostPic size={96} hat={level.resident.hat} tint={level.resident.tint} mood="happy" alive />
                    <h2>{wasNew.current ? 'Case file unlocked' : 'You got out. Again.'}</h2>
                    <p className="case-file">
                      <b>{level.resident.name}</b> ({level.resident.died}). {level.resident.file}
                    </p>
                    <Stars n={game.stars} size={34} />
                  </>
                ) : (
                  <>
                    <GhostPic size={96} mood="happy" hat="beanie" tint={avatarLook(avatar).colour} alive />
                    <h2>You live here now.</h2>
                    <p className="case-file">Your torch died. The house kept you.</p>
                  </>
                )}
              </div>
              {game.notes.length > 1 && (
                <div className="result-touch">
                  {game.won && (
                    <p className="final-score">
                      <b>{game.score.toLocaleString('en')}</b>
                      <span>
                        {record
                          ? 'New high score!'
                          : toBeat.current
                            ? `Best: ${Math.max(toBeat.current, game.score).toLocaleString('en')}`
                            : 'points'}
                        {' · '}best streak {game.bestStreak}
                      </span>
                    </p>
                  )}
                  <TouchGraph notes={game.notes} />
                  <p>
                    {game.won
                      ? `${percent}% of your notes were on target.`
                      : 'This is how loud each note was. Read the sign first, then play.'}
                  </p>
                </div>
              )}
              <div className="row center">
                <button className={`btn big ${game.won && onNext ? 'ghost' : 'primary'}`} onClick={onAgain}>
                  <Icon name="restart" size={18} /> {game.won ? 'Go again' : 'Crawl back out'}
                </button>
                {game.won && onNext && (
                  <button className="btn primary big" onClick={onNext} autoFocus>
                    Next room <Icon name="next" size={18} />
                  </button>
                )}
              </div>
              <MidiHint />
            </div>
          </div>
        )}
      </div>
      <p className={`msg ghost-msg ${message ? (message.good ? 'good' : 'bad') : ''}`} key={message?.text}>
        {message?.text ?? ' '}
      </p>
      <Keyboard
        low={level.keys.low}
        high={level.keys.high}
        marks={marks}
        hints={hints}
        names={settings.showNames}
        className="find-kb"
        touchDepth={touch.source === 'screen' || (touch.usesDial && touch.source === 'keys')}
      />
    </div>
  );
}
