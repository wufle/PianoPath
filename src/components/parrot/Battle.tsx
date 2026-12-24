/** One battle in Echo Parrot: the stage, the talk, the tune on its track, and the keyboard. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../AppContext';
import { BattleSound, LEAD_VOICES } from '../../audio/birdBattle';
import { synth } from '../../audio/synth';
import { bus } from '../../input/bus';
import { computerKeyLabels } from '../../input/useComputerKeys';
import { useMidiPress } from '../../input/useMidiPress';
import { noteName } from '../../music/notes';
import {
  BattleGame,
  LEAD_MAX,
  LEAD_MIN,
  OUTFITS,
  newLoot,
  sameNote,
  type BattleEvent,
  type BattleResult,
  type BattleStash,
  type BirdId,
  type LeadSoundId,
  type Rival,
  type RivalBest,
} from '../../music/parrot';
import { lineFor, type Moment } from '../../music/parrotTalk';
import { usePlayerState } from '../../usePlayerState';
import { Confetti } from '../Confetti';
import { Icon } from '../Icon';
import { Keyboard, type KeyMark } from '../Keyboard';
import { MidiHint } from '../MidiHint';
import { BattleScene } from './battleScene';
import { BirdPortrait, Feather, RivalArt } from './BirdArt';

const GOOD = '#22B573';
const BAD = '#F2545B';
const NEUTRAL = '#B9C3DA';
const LIT = '#3E8EF7';
const NEXT = '#FFC23D';
const LEAD = '#B26BFF';
/** Microphone notes arrive about this late, in seconds, until the game has learned better. */
const MIC_LAG = 0.09;

interface Props {
  rival: Rival;
  stash: BattleStash;
  best?: RivalBest;
  longestBefore: number;
  /** Beating this one adds it to the player's birds. */
  newBird: boolean;
  onDress: (change: Partial<BattleStash>) => void;
  onFinish: (run: BattleResult) => void;
  onAgain: () => void;
  onNext?: () => void;
  onLevels: () => void;
}

type Screen = 'ready' | 'play' | 'paused' | 'done';

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

export function Battle(props: Props) {
  const { rival, stash, best, longestBefore, newBird, onDress, onFinish, onAgain, onNext, onLevels } = props;
  const { held, setKeysBase, touch, midi, mic, settings } = useApp();
  const [sounds, setSounds] = usePlayerState('parrotSounds', true, isBool);
  const [game] = useState(() => new BattleGame(rival, Math.random));
  const [scene] = useState(() => new BattleScene(game, stash.bird, [stash.neck, stash.face, stash.hat]));
  const [sound] = useState(() => new BattleSound(rival));
  const [screen, setScreenState] = useState<Screen>('ready');
  const screenRef = useRef<Screen>('ready');
  const setScreen = useCallback((s: Screen) => {
    screenRef.current = s;
    setScreenState(s);
  }, []);
  const [, setTick] = useState(0);
  const [talk, setTalk] = useState<{ text: string; id: number } | null>(null);
  const [tip, setTip] = useState('');
  /** Which note the rival is singing. */
  const [singing, setSinging] = useState<number | null>(null);
  const [before] = useState(() => ({
    feathers: stash.feathers,
    score: best?.score ?? 0,
    longest: longestBefore,
    newBird,
  }));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const headRef = useRef<HTMLSpanElement>(null);
  const timers = useRef<number[]>([]);
  const said = useRef<Partial<Record<Moment, number>>>({});
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const micOn = mic.status === 'on';
  sound.drumsOnly = micOn;
  sound.on = sounds;

  const later = (ms: number, fn: () => void) => void timers.current.push(window.setTimeout(fn, ms));

  useEffect(() => setKeysBase(rival.low), [rival.low, setKeysBase]);
  useEffect(() => {
    sound.prepare();
    return () => {
      timers.current.forEach(clearTimeout);
      sound.dispose();
    };
  }, [sound]);
  // The player's keys sing with the sound they've picked, while they're here.
  useEffect(() => {
    synth.setCostume(LEAD_VOICES[stash.sound]);
    return () => synth.setCostume(null);
  }, [stash.sound]);

  const say = useCallback(
    (moment: Moment) => {
      const n = said.current[moment] ?? Math.floor(Math.random() * 3);
      said.current[moment] = n + 1;
      setTalk({ text: lineFor(rival.id, moment, n), id: performance.now() });
    },
    [rival.id],
  );

  const handle = useCallback(
    (events: readonly BattleEvent[]) => {
      if (!events.length) return;
      for (const e of events) {
        switch (e.type) {
          case 'sing':
            sound.sing(e.notes, e.from, e.slip);
            break;
          case 'turn':
            setTip('');
            if (e.phase === 'lead') say('dare');
            break;
          case 'note':
            scene.pop(`+${e.points}`);
            if (e.levelUp) {
              scene.pop(`x${game.multiplier}`, 'you', true);
              sound.levelUp(game.multiplier);
            }
            break;
          case 'wrong':
            sound.scratch();
            if (game.now !== 'prove' && !events.some((x) => x.type === 'fluke')) {
              scene.pluck('you', game.you === 0);
              sound.pluck();
              if (game.you > 0) say('wrong');
              setTip(`That was ${noteName(e.midi)}. Listen again, and watch the keys.`);
            }
            scene.laugh('them');
            break;
          case 'copied':
            scene.cheer('you');
            say('copied');
            setTip(
              e.clean
                ? rival.endless
                  ? 'All in time.'
                  : `All in time. ${rival.name} is getting nervous.`
                : 'Right notes. Match the rhythm too and your streak grows.',
            );
            if (e.clean) sound.ooh(false);
            break;
          case 'regrow':
            scene.pop('Feather back', 'you', true);
            break;
          case 'short':
            setTip(`At least ${LEAD_MIN} notes. It’s a battle, not a doorbell.`);
            break;
          case 'sent':
            setTip(
              e.trick.known
                ? 'You’ve used that one before.'
                : e.trick.total >= e.line
                  ? 'Oh, that’s nasty. Watch this.'
                  : 'Hmm. That might be too easy.',
            );
            break;
          case 'slip':
            scene.pluck('them', game.won || e.burn);
            sound.pluck(2);
            sound.ooh(true);
            say('slip');
            setTip(`Tripped on the way from ${noteName(e.from)} to ${noteName(e.to)}.`);
            if (e.burn) {
              scene.pop('BURN', 'them', true);
              sound.horn();
              later(1500, () => say('fluke'));
            }
            break;
          case 'survived':
            say(e.known ? 'known' : 'survived');
            scene.laugh('them');
            setTip(
              e.known
                ? 'It remembers your old tunes. Change more of the notes.'
                : 'Too easy to copy. Try a bigger jump, a sudden turn or a change of speed.',
            );
            break;
          case 'proved':
            scene.pluck('them', true);
            sound.pluck(3);
            sound.horn();
            if (!game.won) say('proved');
            setTip('Not a fluke. Second feather.');
            break;
          case 'fluke':
            say('survived');
            setTip('It was a fluke. You keep the first feather, though.');
            break;
          case 'over': {
            finishRef.current(game.result);
            sound.end(0.9);
            later(e.won ? 700 : 500, () => say(e.won ? 'lost' : 'won'));
            if (e.won) later(350, () => sound.horn());
            later(2600, () => setScreen('done'));
            break;
          }
        }
      }
      sound.layer = game.multiplier;
      setTick((t) => t + 1);
    },
    [game, scene, sound, say, rival, setScreen],
  );

  // The loop: the beat drives the game, the game drives the picture.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const beat = sound.beatAt(now);
      const { now: turn, singsAt, tune } = game;
      if (screenRef.current === 'play' && game.phase !== 'over') handle(game.update(beat));
      const canvas = canvasRef.current;
      if (canvas) scene.frame(canvas, screenRef.current === 'paused' ? 0 : dt, sound.running ? beat : now / 700);
      const at = beat - singsAt;
      const listening = (turn === 'listen' || turn === 'answer') && game.phase !== 'over';
      let i = -1;
      if (listening) tune.forEach((n, k) => (at >= n.at && at < n.at + n.gap * 0.85 ? (i = k) : 0));
      if (game.phase === 'copy') i = -1;
      setSinging(i < 0 || i === game.slip ? null : i);
      if (headRef.current) {
        const on = listening && screenRef.current !== 'ready' && at > -1 && at < trackBeats(game) + 0.2;
        headRef.current.style.opacity = on ? '1' : '0';
        headRef.current.style.left = `${(Math.max(0, at) / trackBeats(game)) * 100}%`;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [game, scene, sound, handle]);

  // Notes from every input.
  useEffect(
    () =>
      bus.on((e) => {
        if (e.type !== 'on' || screenRef.current !== 'play') return;
        const events = game.press(e.midi, sound.beatAt(performance.now()));
        if (events.some((x) => x.type === 'note' || x.type === 'leadNote')) scene.sing(e.midi);
        handle(events);
      }),
    [game, scene, sound, handle],
  );

  const start = () => {
    synth.unlock();
    if (micOn) game.lag = MIC_LAG;
    setScreen('play');
    sound.start();
    say('hello');
    handle(game.begin(0));
  };
  const pause = useCallback(() => {
    if (screenRef.current !== 'play' || game.phase === 'over') return;
    sound.pause();
    setScreen('paused');
  }, [game, sound, setScreen]);
  const resume = () => {
    synth.unlock();
    sound.start();
    setScreen('play');
  };
  // Nobody loses a battle because a message popped up.
  useEffect(() => {
    const hide = () => document.hidden && pause();
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [pause]);

  const turn = game.now;
  const wait = game.phase === 'break';
  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    if (screen !== 'play') return m;
    if (turn === 'listen' || turn === 'copy') rival.pool.forEach((k) => m.set(k, { ring: NEUTRAL }));
    const sung = singing === null ? undefined : game.tune[singing];
    if (sung && game.showKeys && turn === 'listen') m.set(sung.midi, { fill: LIT });
    // Twice wrong on the same tune: show the way.
    const want = game.phase === 'copy' ? game.tune[game.copied.length] : undefined;
    if (want && game.tries > 1) m.set(want.midi, { ring: NEXT, hint: true });
    held.forEach((k) => {
      const bad = game.wrongNote !== null && sameNote(k, game.wrongNote);
      const mine = turn === 'lead' || turn === 'answer' || turn === 'prove' ? LEAD : GOOD;
      m.set(k, { fill: bad ? BAD : wait && turn === 'listen' && game.copied.length === 0 ? NEUTRAL : mine });
    });
    return m;
    // The game changes in place; the values below say when.
  }, [screen, turn, wait, singing, held, rival, game, game.showKeys, game.tries, game.copied.length, game.wrongNote]);

  const won = game.phase === 'over' && game.won;
  const goOn = won && !!onNext;
  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(rival.low) : undefined;
  useMidiPress(screen === 'done' ? (goOn ? onNext! : onAgain) : screen === 'ready' ? start : null, screen, 900);

  const label = {
    listen: 'Listen',
    copy: 'Copy it',
    lead: 'Your lead',
    answer: `${rival.name}’s turn`,
    prove: 'Do it again',
    over: won ? 'Plucked' : 'Bald',
  }[turn];
  const hint =
    tip ||
    {
      listen: 'Don’t play yet.',
      copy: 'Start when you’re ready. Stay in time for a streak.',
      lead: `Make up ${LEAD_MIN} to ${LEAD_MAX} notes. Jumps, turns and odd rhythms are hard to copy.`,
      answer: '',
      prove: 'Play your own tune once more for a second feather.',
      over: '',
    }[turn];
  const leading = turn === 'lead' || turn === 'answer';

  return (
    <div className="eb run">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onLevels}>
          <Icon name="back" size={20} />
          <span>Rivals</span>
        </button>
        <h1>{rival.place}</h1>
        <span className="spacer" />
        <span className={`eb-mult m${game.multiplier}`} aria-label={`Multiplier ${game.multiplier}`}>
          x{game.multiplier}
        </span>
        <span className="eb-score">{game.score}</span>
        <button
          className={`icon-btn${sounds ? '' : ' off'}`}
          onClick={() => setSounds(!sounds)}
          title={sounds ? 'The beat is on (tap to turn it off)' : 'The beat is off (tap to turn it on)'}
          aria-pressed={sounds}
        >
          <Icon name="sound" size={18} />
        </button>
        {(screen === 'play' || screen === 'paused') && (
          <button
            className="icon-btn"
            onClick={screen === 'play' ? pause : resume}
            title={screen === 'play' ? 'Pause' : 'Go on'}
          >
            <Icon name={screen === 'play' ? 'pause' : 'play'} size={18} />
          </button>
        )}
      </header>

      <div className="eb-stage">
        <canvas ref={canvasRef} className="eb-canvas" />
        <div className="eb-lives you" aria-label={`You have ${game.you} feathers`}>
          <strong>You</strong>
          <Lives left={game.you} of={game.most} />
        </div>
        <div
          className="eb-lives them"
          aria-label={rival.endless ? rival.name : `${rival.name} has ${game.them} feathers`}
        >
          <strong>{rival.name}</strong>
          {rival.endless ? <span>{game.tune.length} notes</span> : <Lives left={game.them} of={rival.feathers} />}
        </div>
        {talk && screen !== 'done' && (
          <p className="eb-bubble" key={talk.id}>
            {talk.text}
          </p>
        )}

        {screen === 'ready' && (
          <div className="eb-overlay">
            <div className="eb-card">
              <RivalArt rival={rival.id} you={stash.bird} />
              <h2>{rival.name}</h2>
              <p>{rival.teach}</p>
              <button className="btn primary big" onClick={start} autoFocus>
                Battle <Icon name="play" size={18} />
              </button>
              <MidiHint />
            </div>
          </div>
        )}
        {screen === 'paused' && (
          <div className="eb-overlay">
            <div className="eb-card">
              <h2>Paused</h2>
              <p>
                {rival.endless ? 'It paused too. At exactly the same time.' : `${rival.name} is calling this a win.`}
              </p>
              <button className="btn primary big" onClick={resume} autoFocus>
                Go on <Icon name="play" size={18} />
              </button>
            </div>
          </div>
        )}
        {screen === 'done' && (
          <EndCard
            game={game}
            stash={stash}
            quote={talk?.text ?? ''}
            record={rival.endless ? game.longest > before.longest : before.score > 0 && game.score > before.score}
            feathersBefore={before.feathers}
            newBird={before.newBird}
            onDress={onDress}
            onAgain={onAgain}
            onNext={goOn ? onNext : undefined}
          />
        )}
      </div>

      <div className={`eb-panel ${turn}${wait ? ' wait' : ''}`}>
        <div className="eb-turn">
          <strong key={label}>{label}</strong>
          <span>{screen === 'play' ? hint : ''}</span>
        </div>
        <div className="eb-middle">
          {leading && <Meter game={game} />}
          <div className="eb-track">
            {Array.from({ length: Math.ceil(trackBeats(game)) }, (_, i) => (
              <span key={`b${i}`} className="eb-beat" style={{ left: `${(i / trackBeats(game)) * 100}%` }} />
            ))}
            <span ref={headRef} className="eb-playhead" />
            {screen !== 'ready' &&
              game.tune.map((n, i) => <Pip key={i} game={game} index={i} on={singing === i} at={n.at} />)}
          </div>
        </div>
        {turn === 'lead' ? (
          <button
            className="btn eb-do"
            disabled={game.phase !== 'lead' || game.tune.length < LEAD_MIN}
            onClick={() => handle(game.send(sound.beatAt(performance.now())))}
          >
            Send it
          </button>
        ) : (
          <button
            className="btn eb-do"
            disabled={game.phase !== 'copy' || screen !== 'play'}
            onClick={() => handle(game.again(sound.beatAt(performance.now())))}
            title="Hear it again (your streak starts over)"
          >
            <Icon name="ear" size={16} /> Again
          </button>
        )}
      </div>
      <Keyboard
        low={rival.low}
        high={rival.high}
        marks={marks}
        hints={hints}
        names={settings.showNames}
        className="find-kb"
      />
    </div>
  );
}

/** How many beats the track shows. */
function trackBeats(game: BattleGame): number {
  const last = game.tune[game.tune.length - 1];
  return Math.max(4, Math.ceil(last ? last.at + 1 : 0));
}

/** One note on the track. Its height gives the tune away, so it only shows once it has been played. */
function Pip({ game, index, on, at }: { game: BattleGame; index: number; on: boolean; at: number }) {
  const mine = game.now === 'lead' || game.now === 'answer' || game.now === 'prove';
  const rating = game.copied[index];
  const known = rating || mine;
  const { low, high } = game.rival;
  const midi = game.tune[index]!.midi;
  const up = known ? Math.max(0, Math.min(1, (midi - low) / (high - low))) : 0.5;
  const trip = game.now === 'answer' && index === game.slip && game.phase === 'answer';
  const last = index === game.tune.length - 1;
  const cls = `eb-pip${on ? ' on' : ''}${mine ? ' mine' : ''}${rating ? ` ${rating}` : ''}${trip ? ' trip' : ''}${last && mine ? ' last' : ''}`;
  return <span className={cls} style={{ left: `${(at / trackBeats(game)) * 100}%`, top: `${78 - up * 56}%` }} />;
}

function Lives({ left, of }: { left: number; of: number }) {
  return (
    <span className="eb-feathers">
      {Array.from({ length: of }, (_, i) => (
        <Feather key={i} on={i < left} />
      ))}
    </span>
  );
}

/** How tricky the player's tune is, against what the rival can take. */
function Meter({ game }: { game: BattleGame }) {
  const { line, trick, rival } = game;
  const past = trick.total >= line;
  return (
    <div
      className={`eb-meter${past ? ' past' : ''}`}
      aria-label={`Trickiness ${trick.total}, needs ${Math.round(line)}`}
    >
      <span className="eb-fill" style={{ width: `${trick.total}%` }} />
      <span className="eb-line" style={{ left: `${line}%` }} />
      <span className="eb-meter-words">
        {trick.known ? 'Heard it before' : past ? `${rival.name} can’t copy that` : 'Trickier…'}
      </span>
    </div>
  );
}

function EndCard({
  game,
  stash,
  quote,
  record,
  feathersBefore,
  newBird,
  onDress,
  onAgain,
  onNext,
}: {
  game: BattleGame;
  stash: BattleStash;
  quote: string;
  record: boolean;
  feathersBefore: number;
  newBird: boolean;
  onDress: Props['onDress'];
  onAgain: () => void;
  onNext?: () => void;
}) {
  const { rival } = game;
  const run = game.result;
  const loot = newLoot(feathersBefore, feathersBefore + run.loot);
  const bird = rival.id as BirdId;
  return (
    <div className="eb-overlay low">
      {(run.won || (rival.endless && record)) && <Confetti count={60} />}
      <div className="eb-card">
        <h2 className={run.won ? 'won' : 'lost'}>
          {run.won
            ? run.flawless
              ? 'NOT A FEATHER LOST'
              : `${rival.name.toUpperCase()} GOT PLUCKED`
            : rival.endless
              ? 'CRACKED'
              : 'YOU GOT PLUCKED'}
        </h2>
        {quote && <p className="eb-quote">“{quote}”</p>}
        <div className="eb-stats">
          <span>
            <strong>{run.score}</strong> points
          </span>
          <span>
            <strong>{run.longest}</strong> longest tune
          </span>
          <span>
            <strong>{game.bestCombo}</strong> best streak
          </span>
          <span>
            <strong>+{run.loot}</strong> feathers
          </span>
        </div>
        {record && <p className="eb-new">New personal best.</p>}
        {(loot.length > 0 || (run.won && newBird)) && (
          <div className="eb-unlocks">
            {run.won && newBird && (
              <button className="eb-unlock" disabled={stash.bird === bird} onClick={() => onDress({ bird })}>
                <BirdPortrait bird={bird} />
                <span>
                  <strong>{rival.name}</strong> {stash.bird === bird ? 'is your bird now' : 'joins you. Play as them'}
                </span>
              </button>
            )}
            {loot.map((x) => {
              const outfit = OUTFITS.find((o) => o.id === x.id && x.kind === 'outfit');
              const on = outfit ? stash[outfit.slot] === x.id : stash.sound === x.id;
              return (
                <button
                  key={x.id}
                  className="eb-unlock"
                  disabled={on}
                  onClick={() => onDress(outfit ? { [outfit.slot]: outfit.id } : { sound: x.id as LeadSoundId })}
                >
                  <span>
                    <strong>{x.name}</strong>{' '}
                    {on ? (outfit ? 'on' : 'in use') : outfit ? 'unlocked. Put it on' : 'unlocked. Use it'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <div className="row center">
          <button className={`btn big${onNext ? '' : ' primary'}`} onClick={onAgain}>
            <Icon name="restart" size={18} /> {run.won || rival.endless ? 'Again' : 'Rematch'}
          </button>
          {onNext && (
            <button className="btn big primary" onClick={onNext}>
              Next rival <Icon name="next" size={18} />
            </button>
          )}
        </div>
        <MidiHint />
      </div>
    </div>
  );
}
