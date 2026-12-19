import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import { speak, stopSpeaking } from '../audio/speech';
import type { Card, FindPrompt } from '../content/course';
import { bus } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import { pitchClass } from '../music/notes';
import { useWindowWidth } from '../useWindowWidth';
import { HandDiagram } from './HandDiagram';
import { Keyboard, type KeyMark } from './Keyboard';
import { Icon } from './Icon';
import { clefFor, drawStaff, staffColours, type StaffNote, type StaffRest } from './staff';
import { say } from '../audio/phrases';
import { useMidiPress } from '../input/useMidiPress';
import { MidiHint } from './MidiHint';

const HIGHLIGHT = '#FFC23D';
const GOOD = '#22B573';
const BAD = '#F2545B';
const NEUTRAL = '#B9C3DA';

interface StaffPictureProps {
  /** MIDI notes, or null for a rest. */
  notes: readonly (number | null)[];
  durs?: readonly number[];
  flats?: boolean;
  /** Beats per bar: draws a time signature and bar lines. */
  time?: number;
}

/** A still picture of notes (and rests) on a staff. */
export function StaffPicture({ notes, durs, flats, time }: StaffPictureProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { theme } = useApp();
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      // Notes are spaced a little closer than real time, so long notes don't leave big gaps.
      let x = 0;
      let beats = 0;
      const placed: StaffNote[] = [];
      const rests: StaffRest[] = [];
      const barStarts: number[] = [];
      notes.forEach((midi, i) => {
        const dur = durs?.[i] ?? 1;
        if (time && beats > 0 && beats % time < 1e-9) barStarts.push(x);
        if (midi === null) rests.push({ start: x, dur });
        else placed.push({ midi, start: x, dur, state: 'pending', ...(flats ? { flat: true } : {}) });
        x += Math.max(1, dur * 0.7);
        beats += dur;
      });
      const pitched = notes.filter((n): n is number => n !== null);
      drawStaff(canvas, {
        clef: clefFor(['R'], pitched.length ? Math.min(...pitched) : 64),
        notes: placed,
        rests,
        beat: time ? -1.4 : -0.6,
        barStarts,
        colours: staffColours(),
        playhead: false,
        ...(time ? { time } : {}),
      });
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [notes, durs, flats, time, theme]);
  return <canvas ref={ref} className="staff-picture" aria-label="Notes on a staff" />;
}

/** Picture cards with a Next button. */
export function CardsStep({ cards, onDone }: { cards: Card[]; onDone: () => void }) {
  const [i, setI] = useState(0);
  const { held, settings } = useApp();
  const card = cards[i]!;
  const last = i === cards.length - 1;

  useEffect(() => {
    speak(say.card(card));
  }, [card]);
  useEffect(() => () => stopSpeaking(), []);
  useMidiPress(() => (last ? onDone() : setI(i + 1)), i);

  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    card.keys?.highlight.forEach((k) => m.set(k, { fill: HIGHLIGHT }));
    held.forEach((k) => m.set(k, { fill: NEUTRAL }));
    return m;
  }, [card, held]);

  return (
    <div className="cards">
      <div className="card" key={i}>
        <h2>{card.title}</h2>
        <p>{card.text}</p>
        {settings.speech && (
          <button className="link read-again" onClick={() => speak(say.card(card))}>
            <Icon name="sound" size={16} /> Read it again
          </button>
        )}
        {card.hands && <HandDiagram />}
        {card.staff && (
          <StaffPicture
            notes={card.staff.notes}
            durs={card.staff.durs}
            flats={card.staff.flats}
            time={card.staff.time}
          />
        )}
        {card.keys && (
          <Keyboard
            low={card.keys.low}
            high={card.keys.high}
            marks={marks}
            nameOnly={card.keys.labels ? new Set(card.keys.highlight) : new Set()}
            className="card-kb"
          />
        )}
      </div>
      <div className="row center">
        {i > 0 && (
          <button className="btn ghost big" onClick={() => setI(i - 1)}>
            <Icon name="back" size={18} /> Back
          </button>
        )}
        <button className="btn primary big" onClick={() => (last ? onDone() : setI(i + 1))} autoFocus>
          {last ? 'Got it' : 'Next'}
          <Icon name="next" size={18} />
        </button>
      </div>
      <MidiHint />
      {cards.length > 1 && (
        <div className="dots">
          {cards.map((_, j) => (
            <span key={j} className={j === i ? 'on' : ''} />
          ))}
        </div>
      )}
    </div>
  );
}

/** How many keys a prompt wants: every note of a chord, or `count` single keys. */
function promptNeed(p: FindPrompt): number {
  return p.chord ? p.accept.length : (p.count ?? 1);
}

/** "Press a C" style games. */
export function FindStep({ prompts, onDone }: { prompts: FindPrompt[]; onDone: () => void }) {
  const { held, setKeysBase, touch, midi } = useApp();
  const width = useWindowWidth();
  const range = width >= 980 ? { low: 48, high: 84 } : { low: 48, high: 72 };
  const [index, setIndex] = useState(0);
  const [found, setFound] = useState<number[]>([]);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);
  const [wrong, setWrong] = useState<number | null>(null);
  const [complete, setComplete] = useState(false);
  const prompt = prompts[index];
  const advancing = useRef(false);
  // Kept in a ref too: the keys of a chord arrive together, before React re-renders.
  const foundRef = useRef<number[]>([]);

  useEffect(() => setKeysBase(range.low), [range.low, setKeysBase]);
  useEffect(() => {
    if (prompt && !complete) speak(prompt.text);
  }, [prompt, complete]);
  useEffect(() => {
    if (message) speak(message.text);
  }, [message]);

  useEffect(() => {
    if (!prompt || complete) return;
    return bus.on((ev) => {
      if (ev.type !== 'on' || advancing.current) return;
      const found = foundRef.current;
      const ok = prompt.exact ? prompt.accept.includes(ev.midi) : prompt.accept.includes(pitchClass(ev.midi));
      if (!ok) {
        setWrong(ev.midi);
        setMessage({ text: prompt.hint, good: false });
        return;
      }
      // A chord note that's already lit: nothing new.
      if (prompt.chord && found.some((m) => pitchClass(m) === pitchClass(ev.midi))) return;
      if (prompt.distinct && found.includes(ev.midi)) {
        setMessage({ text: say.findAgain, good: false });
        return;
      }
      setWrong(null);
      const nextFound = [...found, ev.midi];
      foundRef.current = nextFound;
      setFound(nextFound);
      const need = promptNeed(prompt);
      if (nextFound.length < need) {
        setMessage({ text: say.findMore(need - nextFound.length), good: true });
        return;
      }
      setMessage({ text: say.findPraise[index % 4]!, good: true });
      advancing.current = true;
      window.setTimeout(() => {
        advancing.current = false;
        foundRef.current = [];
        setFound([]);
        setMessage(null);
        if (index + 1 < prompts.length) setIndex(index + 1);
        else setComplete(true);
      }, 900);
    });
  }, [prompt, index, prompts.length, complete]);

  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    found.forEach((k) => m.set(k, { fill: GOOD }));
    held.forEach((k) => {
      if (!m.has(k)) m.set(k, { fill: k === wrong ? BAD : NEUTRAL });
    });
    return m;
  }, [found, held, wrong]);

  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(range.low) : undefined;

  useMidiPress(complete ? onDone : null);

  if (complete) {
    return (
      <div className="cards">
        <div className="card">
          <h2>Well done!</h2>
          <p>You found them all.</p>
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
  if (!prompt) return null;
  const need = promptNeed(prompt);

  return (
    <div className="find">
      <div className="find-top">
        <h2 className="prompt" key={index}>
          {prompt.text}
        </h2>
        {need > 1 && (
          <div className="dots big">
            {Array.from({ length: need }, (_, j) => (
              <span key={j} className={j < found.length ? 'on' : ''} />
            ))}
          </div>
        )}
        <p className={`msg ${message ? (message.good ? 'good' : 'bad') : ''}`} key={message?.text}>
          {message?.text ?? ' '}
        </p>
        <p className="progress-text">
          {index + 1} of {prompts.length}
        </p>
      </div>
      <Keyboard low={range.low} high={range.high} marks={marks} hints={hints} className="find-kb" />
    </div>
  );
}
