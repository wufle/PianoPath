/** Chord Chef: customers order chords, and you cook them by playing the notes together. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import { GUEST_VOICES, KitchenBeat, kitchen } from '../audio/kitchenSounds';
import { STREAKS } from '../audio/phrases';
import { stopSpeaking } from '../audio/speech';
import { synth } from '../audio/synth';
import { bus, markAppSounding, type NoteEvent } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import { useMidiPress } from '../input/useMidiPress';
import {
  CHEF_LEVELS,
  ChefGame,
  HEARTS,
  cooks,
  isChefRecords,
  orderOf,
  recipeKeys,
  withChefBest,
  type ChefEvent,
  type ChefLevel,
  type ChefRecords,
  type Customer,
  type Guest,
  type Order,
} from '../music/chef';
import { CHEF_CRITIC, CHEF_INTRO, GUEST_NAMES, rankOf, reviewsOf } from '../music/chefTalk';
import { layoutKeyboard } from '../music/keyboardLayout';
import { noteName, pitchClass } from '../music/notes';
import { usePlayerState } from '../usePlayerState';
import { Confetti } from './Confetti';
import { Stars } from './Home';
import { Icon } from './Icon';
import { Keyboard, type KeyMark } from './Keyboard';
import { MidiHint } from './MidiHint';
import { ChefPicture, Coin, Flame, GuestFace, Heart, RecipeKeys } from './chef/ChefArt';
import './chef/chef.css';
import { ROLE_COLOURS } from './chef/paint';
import { ChefScene, type SceneProps } from './chef/scene';

const GOOD = '#22B573';
const BAD = '#F2545B';
const NEUTRAL = '#B9C3DA';

/** Who is on each level's picture. */
const LEVEL_GUESTS: readonly Guest[] = [
  'zombie',
  'vampire',
  'alien',
  'skeleton',
  'cyclops',
  'slime',
  'witch',
  'werewolf',
];

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

/** "C, E and G". */
const list = (names: readonly string[]) => `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
const notesOf = (o: Order) => {
  const n = o.chord.notes;
  const start = o.bass ? n.indexOf(o.bass) : 0;
  return list(n.map((_, i) => n[(start + i) % n.length]!.name));
};

export function ChordChef({ onBack, avatar }: { onBack: () => void; avatar: string }) {
  const { theme } = useApp();
  const [records, setRecords] = usePlayerState<ChefRecords>('chef', {}, isChefRecords);
  const [levelIndex, setLevelIndex] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const colourOf = (i: number) => theme.units[i % theme.units.length]!;
  const open = (i: number) => {
    setLevelIndex(i);
    setRound((r) => r + 1);
  };

  useEffect(() => {
    // No voices in this game: whatever Home was saying stops here.
    stopSpeaking();
  }, []);

  const starsOf = (r: ChefRecords) => CHEF_LEVELS.reduce((sum, l) => sum + (r[l.id]?.stars ?? 0), 0);
  const rank = rankOf(starsOf(records));

  if (levelIndex === null) {
    return (
      <div className="chef">
        <header className="lesson-head">
          <button className="icon-btn" onClick={onBack}>
            <Icon name="back" size={20} />
            <span>Home</span>
          </button>
          <h1>Chord Chef</h1>
        </header>
        <main className="chef-menu">
          <p className="chef-how">{CHEF_INTRO}</p>
          <p className="chef-rank">
            <span className="chef-eyebrow">Your rank</span> <strong>{rank.name}</strong>
            {rank.next && (
              <span className="chef-next-rank">
                {rank.next.need} more {rank.next.need === 1 ? 'star' : 'stars'} to {rank.next.name}
              </span>
            )}
          </p>
          <div className="tiles">
            {CHEF_LEVELS.map((level, i) => {
              const best = records[level.id];
              return (
                <button
                  key={level.id}
                  className="tile chef-tile"
                  style={{ '--unit': colourOf(i) } as React.CSSProperties}
                  onClick={() => open(i)}
                >
                  <span className="art chef-art">
                    <ChefPicture
                      guest={LEVEL_GUESTS[i]!}
                      dish={level.dishes[level.dishes.length - 1]!}
                      order={level.example}
                    />
                    <span className="level-num">{i + 1}</span>
                  </span>
                  <span className="title">{level.title}</span>
                  <span className="blurb">{level.blurb}</span>
                  <span className="meta">
                    <Stars n={best?.stars ?? 0} size={14} />
                    {best && best.coins > 0 && (
                      <span className="tag chef-best">
                        <Coin size={14} /> {best.coins}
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

  const level = CHEF_LEVELS[levelIndex]!;
  return (
    <Shift
      key={round}
      level={level}
      number={levelIndex + 1}
      colour={colourOf(levelIndex)}
      avatar={avatar}
      best={records[level.id]?.coins ?? 0}
      rank={rank.name}
      onFinish={(stars, coins) => setRecords((r) => withChefBest(r, level.id, stars, coins))}
      onAgain={() => setRound((r) => r + 1)}
      onNext={levelIndex + 1 < CHEF_LEVELS.length ? () => open(levelIndex + 1) : undefined}
      onLevels={() => setLevelIndex(null)}
    />
  );
}

interface ShiftProps {
  level: ChefLevel;
  number: number;
  colour: string;
  avatar: string;
  best: number;
  rank: string;
  onFinish: (stars: number, coins: number) => void;
  onAgain: () => void;
  onNext?: () => void;
  onLevels: () => void;
}

type Phase = 'ready' | 'play' | 'paused' | 'done';

function Shift({ level, number, colour, avatar, best, rank, onFinish, onAgain, onNext, onLevels }: ShiftProps) {
  const { held, setKeysBase, touch, midi, mic, settings, theme } = useApp();
  const [sounds, setSounds] = usePlayerState('chefSounds', true, isBool);
  const game = useMemo(() => new ChefGame(level), [level]);
  const scene = useMemo(() => new ChefScene(), []);
  const beat = useMemo(() => new KitchenBeat(), []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** The best before this round: `best` itself moves up as soon as the round is saved. */
  const [bestBefore] = useState(best);
  const [phase, setPhase] = useState<Phase>('ready');
  const phaseRef = useRef<Phase>('ready');
  phaseRef.current = phase;
  const [, setTick] = useState(0);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);
  /** Example notes clicked or heard one at a time before the kitchen opens. */
  const [tried, setTried] = useState<ReadonlySet<number>>(new Set());
  /** The scene's own clock, in seconds: stops while paused. */
  const clock = useRef(0);
  const timers = useRef<number[]>([]);
  const feast = useRef<{ chords: number[][]; until: number }>({ chords: [], until: 0 });
  const finished = useRef(false);
  /** The rank before this shift, to notice a promotion. */
  const [oldRank] = useState(rank);
  const reviews = useMemo(() => (phase === 'done' ? reviewsOf(game.visits) : []), [phase, game]);
  const wasOnFire = useRef(false);
  const calm = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, []);

  const micOn = mic.status === 'on';
  // Everything the loop and the key handler need, always up to date.
  const live = useRef({ sounds, micOn, fun: settings.fun, onFinish });
  live.current = { sounds, micOn, fun: settings.fun, onFinish };

  useEffect(() => setKeysBase(level.keys.low), [level.keys.low, setKeysBase]);
  useEffect(() => {
    return () => {
      timers.current.forEach(clearTimeout);
      synth.stopScheduled();
    };
  }, [level]);

  const after = (seconds: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, seconds * 1000));
  };

  const keyX = useMemo(() => {
    const at = new Map(layoutKeyboard(level.keys.low, level.keys.high).map((k) => [k.midi, k.left + k.width / 2]));
    return (m: number) => {
      // Keys beyond the picture come in at the same note inside it.
      while (m < level.keys.low) m += 12;
      while (m > level.keys.high) m -= 12;
      return at.get(m) ?? 0.5;
    };
  }, [level]);

  const props: SceneProps = { game, colour, dark: theme.dark, avatar, names: settings.showNames, calm, keyX };
  const propsRef = useRef(props);
  propsRef.current = props;

  // ---------------------------------------------------------- customers' voices

  const hum = useCallback(
    (c: Customer, order: Order, slow: boolean) => {
      const length = kitchen.hum(recipeKeys(order, 60), c.guest, 0, slow);
      scene.hum(c.id, clock.current, length);
    },
    [scene],
  );

  /** Hum the order. */
  const announce = useCallback(
    (c: Customer, delay: number) => {
      const order = orderOf(c);
      const still = () => phaseRef.current === 'play' && c.state === 'waiting' && orderOf(c) === order;
      const secret = order.kind === 'ear';
      if (secret || (live.current.sounds && !live.current.micOn))
        after(delay + 0.2, () => still() && hum(c, order, secret));
    },
    [hum],
  );

  // ---------------------------------------------------------- what happens in the kitchen

  const handle = useCallback(
    (events: readonly ChefEvent[]) => {
      for (const e of events) {
        scene.on(e, clock.current, propsRef.current);
        const { sounds, micOn, fun } = live.current;
        // Small noises would confuse the microphone.
        const noisy = sounds && !micOn;
        switch (e.type) {
          case 'arrive':
            if (noisy) kitchen.door();
            if (e.customer.guest === 'critic') {
              setMessage({ text: CHEF_CRITIC, good: true });
              if (noisy) kitchen.dread();
              announce(e.customer, 1.4);
            } else announce(e.customer, 0.6);
            break;
          case 'add':
            if (noisy) kitchen.plop();
            break;
          case 'wrong': {
            if (noisy) kitchen.clonk();
            if (noisy && wasOnFire.current) kitchen.douse();
            const order = orderOf(e.customer);
            const note = noteName(e.midi);
            const third = order.chord.notes[1]!.name;
            const letGo = game.pan.some((n) => n.midi === e.midi && n.bad) ? ` Let go of ${note}.` : '';
            const text =
              order.kind === 'mood'
                ? `${note} doesn’t fit in that dish.${letGo} Try ${notesOf(order)}.`
                : e.reason === 'too-sad'
                  ? `That’s the sad flavour! ${order.kind === 'ear' ? 'This one is happy' : `${order.chord.name} is happy`}: move the middle note up to ${third}.`
                  : e.reason === 'too-happy'
                    ? `That’s the happy flavour! ${order.kind === 'ear' ? 'This one is sad' : `${order.chord.name} is sad`}: move the middle note down to ${third}.`
                    : order.kind === 'ear'
                      ? `Ew, ${note} isn’t in there!${letGo} Listen again.`
                      : `Ew, ${note} isn’t in ${order.chord.name}!${letGo} You need ${notesOf(order)}.`;
            setMessage({ text, good: false });
            break;
          }
          case 'flip':
            if (noisy) kitchen.flip();
            setMessage({
              text: `Right notes! Now put ${e.bass.name} at the bottom: ${notesOf(orderOf(e.customer))}.`,
              good: true,
            });
            break;
          case 'serve': {
            if (noisy) {
              kitchen.done(e.keys, e.together);
              kitchen.eat(e.keys, e.chord.notes.length);
            }
            // Played one at a time, the chord hasn't been heard yet: here it is all together.
            if (e.customer.got && !e.together && !micOn && game.pan.length === 0) {
              synth.playChord(e.keys, 0.9, synth.now() + 0.16, 72);
              e.keys.forEach((k) => markAppSounding(k, 1.2));
            }
            beat.follow(e.chord.notes[0]!.pc);
            if (noisy && e.ignited) kitchen.ignite();
            const what = `${e.chord.name}: ${list(e.chord.notes.map((n) => n.name))}.`;
            const shout = e.ignited
              ? `You’re on fire! Double tips until you slip. ${what}`
              : fun
                ? STREAKS[game.streak]
                : undefined;
            setMessage({
              text:
                shout ??
                (e.order.kind === 'mood'
                  ? `Nailed it. You cooked ${what}`
                  : e.order.kind === 'ear'
                    ? `Freaky good ears. It was ${e.chord.name}.`
                    : e.together
                      ? `Bang on. ${what}`
                      : `Order up. ${what}`),
              good: true,
            });
            if (e.customer.guest === 'critic') {
              const heard: Order = e.order.kind === 'mood' ? { kind: 'named', chord: e.chord } : e.order;
              feast.current.chords.push(recipeKeys(heard, 60));
              if (e.finished) {
                const delay = 1.3;
                const length = kitchen.feast(feast.current.chords, delay);
                feast.current.until = clock.current + delay + length;
                after(delay, () => setMessage({ text: 'Hold on. That menu was a song. Listen…', good: true }));
              } else announce(e.customer, 1);
            }
            break;
          }
          case 'lost':
            if (sounds && !micOn) kitchen.sigh(GUEST_VOICES[e.customer.guest].rate);
            setMessage({
              text: `${GUEST_NAMES[e.customer.guest]} stormed out. It was ${orderOf(e.customer).chord.name}: ${notesOf(orderOf(e.customer))}. Stuck? Press Show me.`,
              good: false,
            });
            break;
          case 'end':
            break;
        }
      }
      wasOnFire.current = game.onFire;
      if (events.length > 0) setTick((n) => n + 1);
    },
    [scene, game, announce, beat],
  );

  const end = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    setPhase('done');
    live.current.onFinish(game.stars, game.coins);
  }, [game]);

  // The loop: the picture always moves, the game only while playing.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let help = '';
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (phase !== 'paused') clock.current += dt;
      if (phase === 'play') {
        handle(game.update(dt));
        if (live.current.sounds && !live.current.micOn && !game.over) beat.tick(game.progress, game.heat);
        if (game.over && clock.current > feast.current.until) end();
        // Help can appear as patience runs out: light up the keys then.
        const f = game.focus;
        const h = f ? `${f.id}/${f.course}/${f.help}` : '';
        if (h !== help) {
          help = h;
          setTick((n) => n + 1);
        }
      }
      if (canvasRef.current) scene.draw(canvasRef.current, clock.current, propsRef.current);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, game, scene, beat, handle, end]);

  const start = useCallback(() => {
    if (phaseRef.current !== 'ready') return;
    phaseRef.current = 'play';
    synth.unlock();
    setPhase('play');
  }, []);

  // ---------------------------------------------------------- keys from every input

  useEffect(() => {
    const down = new Set<number>();
    let ones = new Set<number>();
    return bus.on((ev: NoteEvent) => {
      // The microphone and a mouse can only give one note at a time, so those stay in the pan.
      const sticky = ev.source === 'mic' || (ev.source === 'screen' && !touch);
      if (phaseRef.current === 'ready') {
        // Cooking the example opens the kitchen.
        if (ev.type === 'on') {
          if (sticky) {
            ones = new Set(ones);
            if (ones.has(ev.midi)) ones.delete(ev.midi);
            else {
              if (!level.example.chord.notes.some((n) => n.pc === pitchClass(ev.midi))) ones.clear();
              ones.add(ev.midi);
            }
            setTried(ones);
          } else down.add(ev.midi);
          if (cooks(level.example, [...down, ...ones])) {
            kitchen.done(recipeKeys(level.example, 60), true);
            // Open once the chord has been heard; the notes still held are not an order.
            after(0.7, start);
          }
        } else down.delete(ev.midi);
        return;
      }
      if (phaseRef.current !== 'play') {
        // Keys let go during a pause mustn't stay in the pan.
        if (ev.type === 'off') game.release(ev.midi);
        return;
      }
      const now = performance.now() / 1000;
      if (ev.type === 'on')
        handle(game.press(ev.midi, { sticky, toggle: ev.source === 'screen', mic: ev.source === 'mic', clock: now }));
      else if (!sticky) handle(game.release(ev.midi, now));
      setTick((n) => n + 1);
    });
  }, [game, handle, level, start, touch]);

  // ---------------------------------------------------------- buttons

  const showMe = useCallback(
    (id?: number) => {
      const c = game.showRecipe(id);
      if (!c) return;
      const o = orderOf(c);
      setMessage({
        text: o.kind === 'mood' ? `Here’s one: ${o.chord.name} is ${notesOf(o)}.` : `${o.chord.name} is ${notesOf(o)}.`,
        good: true,
      });
      setTick((n) => n + 1);
    },
    [game],
  );
  const hearIt = () => {
    const c = game.focus;
    if (c) hum(c, orderOf(c), true);
  };

  const togglePause = () => {
    if (phase === 'play') {
      setPhase('paused');
    } else if (phase === 'paused') setPhase('play');
  };
  useMidiPress(phase === 'done' ? (game.won && onNext ? onNext : onAgain) : null, phase, 1500);

  // ---------------------------------------------------------- the keyboard

  const ready = phase === 'ready';
  const focus = game.focus;
  const cooking = ready ? level.example : focus ? orderOf(focus) : null;
  const layers = game.layers;
  const spelled = layers[0] ? layers.map((l) => l.ingredient) : (cooking?.chord.notes ?? []);
  const marks = new Map<number, KeyMark>();
  if (cooking && (ready || (phase === 'play' && focus!.help === 2))) {
    const inPan = new Set(ready ? [...held, ...tried].map(pitchClass) : layers.map((l) => l.ingredient.pc));
    const fits = [...inPan].every((pc) => cooking.chord.notes.some((n) => n.pc === pc));
    if (fits || ready)
      recipeKeys(cooking, level.keys.low).forEach((k) => {
        const note = cooking.chord.notes.find((n) => n.pc === pitchClass(k))!;
        if (!inPan.has(note.pc)) marks.set(k, { ring: ROLE_COLOURS[note.role] });
      });
  }
  held.forEach((k) => marks.set(k, { fill: NEUTRAL }));
  if (ready) {
    [...held, ...tried].forEach((k) => {
      const note = level.example.chord.notes.find((n) => n.pc === pitchClass(k));
      marks.set(k, { fill: note ? ROLE_COLOURS[note.role] : NEUTRAL });
    });
  }
  for (const n of game.pan) {
    if (n.bad) marks.set(n.midi, { fill: BAD });
    else {
      const layer = layers.find((l) => l.ingredient.pc === n.pc);
      marks.set(n.midi, { fill: layer ? ROLE_COLOURS[layer.ingredient.role] : n.stale ? GOOD : NEUTRAL });
    }
  }
  const label = (m: number) => spelled.find((n) => n.pc === pitchClass(m))?.name ?? noteName(m);
  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(level.keys.low) : undefined;

  const oneAtATime = midi.devices.length > 0 ? null : micOn ? 'mic' : !touch ? 'mouse' : null;

  return (
    <div className="chef">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onLevels}>
          <Icon name="back" size={20} />
          <span>Levels</span>
        </button>
        <h1>{level.title}</h1>
        <span className="spacer" />
        <div className="chef-hud">
          <span className="chef-hearts" role="img" aria-label={`${game.hearts} of ${HEARTS} hearts left`}>
            {Array.from({ length: HEARTS }, (_, i) => (
              <Heart key={i} on={i < game.hearts} />
            ))}
          </span>
          {game.streak >= 2 && (
            <span className={`chef-streak${game.onFire ? ' fire' : ''}`} title="Dishes in a row without a slip">
              <Flame /> {game.streak}
              {game.onFire && <strong>×2</strong>}
            </span>
          )}
          <span className="chef-coins" aria-label={`${game.coins} coins`}>
            <Coin /> {game.coins}
          </span>
          <span className="hud-left" title="Dishes served">
            {game.served}/{game.total}
          </span>
        </div>
        <button
          className={`icon-btn${sounds ? '' : ' off'}`}
          onClick={() => setSounds(!sounds)}
          title={sounds ? 'Kitchen sounds are on (tap for a quiet kitchen)' : 'Quiet kitchen (tap for sounds)'}
          aria-label="Kitchen sounds"
          aria-pressed={sounds}
        >
          <Icon name="sound" size={18} />
        </button>
        {(phase === 'play' || phase === 'paused') && (
          <button className="icon-btn" onClick={togglePause} title={phase === 'play' ? 'Pause' : 'Go on'}>
            <Icon name={phase === 'play' ? 'pause' : 'play'} size={18} />
          </button>
        )}
      </header>

      <div className="chef-stage">
        <canvas
          ref={canvasRef}
          className="chef-canvas"
          onClick={(e) => {
            if (phase !== 'play') return;
            const r = e.currentTarget.getBoundingClientRect();
            const c = scene.customerAt(e.clientX - r.left, e.clientY - r.top, game);
            if (c) showMe(c.id);
          }}
        />
        {ready && (
          <div className="chef-overlay">
            <div className="chef-card">
              <h2>
                <span className="chef-eyebrow">Night {number}</span> {level.title}
              </h2>
              <p className="chef-lesson">{level.lesson}</p>
              <RecipeKeys order={level.example} keys={recipeKeys(level.example, 60)} low={60} />
              <p className="chef-try">
                Cook <strong>{level.example.chord.name}</strong> to open the doors: {notesOf(level.example)}
                {oneAtATime === 'mouse'
                  ? '. Click them one at a time.'
                  : oneAtATime
                    ? ', one after another.'
                    : ' together.'}
              </p>
              {oneAtATime === 'mic' && (
                <p className="chef-note">The microphone hears one note at a time, so they wait in the dish for you.</p>
              )}
              <div className="row center">
                <button
                  className="btn ghost"
                  onClick={() => {
                    synth.unlock();
                    synth.playChord(recipeKeys(level.example, 60), 1.4);
                    recipeKeys(level.example, 60).forEach((k) => markAppSounding(k, 1.6));
                  }}
                >
                  <Icon name="ear" size={18} /> Hear it
                </button>
                <button className="btn primary" onClick={start} autoFocus>
                  Open the doors
                </button>
              </div>
            </div>
          </div>
        )}
        {phase === 'paused' && (
          <div className="chef-overlay">
            <div className="chef-card">
              <h2>Time out</h2>
              <p className="chef-lesson">The monsters are frozen mid-chew. Take your time.</p>
              <button className="btn primary big" onClick={togglePause} autoFocus>
                Back to work <Icon name="play" size={18} />
              </button>
            </div>
          </div>
        )}
        {phase === 'done' && (
          <div className="chef-overlay whole">
            {game.stars === 3 && <Confetti count={60} />}
            <div className="chef-card">
              <p className="chef-eyebrow">{level.title}</p>
              <h2>
                {game.won ? (game.stars === 3 ? 'You ruled that kitchen' : 'You survived the night') : 'They rioted'}
              </h2>
              {game.won && <Stars n={game.stars} size={34} />}
              <p className="chef-coins big">
                <Coin size={26} /> {game.coins}
                {game.coins > bestBefore && bestBefore > 0 && <strong>New best!</strong>}
              </p>
              {rank !== oldRank && (
                <p className="chef-promoted">
                  Promoted to <strong>{rank}</strong>
                </p>
              )}
              <ul className="chef-reviews">
                {reviews.map((r) => (
                  <li key={r.guest}>
                    <GuestFace guest={r.guest} happy={r.stars > 2} />
                    <div>
                      <span className="chef-reviewer">
                        <strong>{r.name}</strong> <Stars n={r.stars} of={5} size={13} />
                      </span>
                      <span>{r.text}</span>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="chef-note">
                {game.served} of {game.total} dishes served.
                {game.togethers > 0 && ` ${game.togethers} played perfectly together.`}
                {game.bestStreak >= 3 && ` Best run: ${game.bestStreak}.`}
                {!game.won && ' Stuck? Press Show me.'}
              </p>
              <div className="row center">
                <button className={`btn${game.won && onNext ? ' ghost' : ' primary'}`} onClick={onAgain}>
                  <Icon name="restart" size={18} /> Play again
                </button>
                {game.won && onNext && (
                  <button className="btn primary" onClick={onNext} autoFocus>
                    Next night <Icon name="next" size={18} />
                  </button>
                )}
              </div>
              <MidiHint />
            </div>
          </div>
        )}
      </div>

      <div className="chef-bar">
        <button className="btn ghost small" onClick={hearIt} disabled={phase !== 'play' || !focus}>
          <Icon name="ear" size={16} /> Hear it
        </button>
        <p className={`msg ${message ? (message.good ? 'good' : 'bad') : ''}`} key={message?.text} aria-live="polite">
          {message?.text ?? ' '}
        </p>
        <button className="btn ghost small" onClick={() => showMe()} disabled={phase !== 'play' || !focus}>
          <Icon name="keyboard" size={16} /> Show me
        </button>
      </div>
      <Keyboard
        low={level.keys.low}
        high={level.keys.high}
        marks={marks}
        hints={hints}
        names={settings.showNames}
        label={label}
        className="find-kb"
      />
    </div>
  );
}
