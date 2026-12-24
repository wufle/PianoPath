import { useEffect, useRef, useState } from 'react';
import { playDemo } from '../audio/jam/demos';
import { INSTRUMENTS, PARTS, PART_NAMES, PERC_KINDS, type Instrument, type Part } from '../audio/jam/instruments';
import { JamSound, type Stop } from '../audio/jam/sound';
import { synth } from '../audio/synth';
import { bus } from '../input/bus';
import { noteNameWithOctave } from '../music/notes';
import { usePersistentState } from '../usePersistentState';
import { Icon, type IconName } from './Icon';

/**
 * A grown-up page for listening to every jam band instrument before the new
 * band is built: hear a demo of each, play it on the keyboard, and mark the
 * ones to keep. Marks and notes are saved (and mirrored to the save file).
 */

type Verdict = 'keep' | 'maybe' | 'drop';
const VERDICTS: [Verdict, string][] = [
  ['keep', 'Keep'],
  ['maybe', 'Not sure'],
  ['drop', 'Drop'],
];
const isVerdicts = (v: unknown): v is Record<string, Verdict> =>
  typeof v === 'object' && v !== null && Object.values(v).every((x) => x === 'keep' || x === 'maybe' || x === 'drop');
const isText = (v: unknown): v is string => typeof v === 'string';

const PART_ICON: Record<Part, IconName> = {
  drums: 'drum',
  perc: 'drum',
  bass: 'bass',
  guitar: 'guitar',
  keys: 'keyboard',
  strings: 'violin',
  horns: 'sound',
  sparkle: 'star',
  singers: 'mic',
};

/** Drum kit keys: the same drum on the same note in every octave. */
const KIT_KEYS = [
  'kick',
  'cross',
  'snare',
  'clap',
  'rimshot',
  'tomLo',
  'hat',
  'tomHi',
  'pedal',
  'crash',
  'open',
  'ride',
];
const PERC_FROM = 48;

function kitKind(inst: Instrument, midi: number): string {
  const kind = KIT_KEYS[midi % 12]!;
  void inst;
  return kind;
}

function percKind(midi: number): string {
  const n = PERC_KINDS.length;
  return PERC_KINDS[(((midi - PERC_FROM) % n) + n) % n]!;
}

/** The audio graph, once the browser allows sound (a click allows it; this waits a moment for that). */
async function audio(): Promise<{ ctx: AudioContext; master: GainNode } | null> {
  synth.unlock();
  for (let i = 0; i < 20; i++) {
    const g = synth.graph();
    if (g) return g;
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
}

export function SoundCheck({ onBack }: { onBack: () => void }) {
  const engine = useRef<JamSound | null>(null);
  const demo = useRef<{ stop: () => void } | null>(null);
  const demoTimer = useRef<number | undefined>(undefined);
  /** Goes up with every press, so a slow-loading demo doesn't play over a newer choice. */
  const press = useRef(0);
  const [playing, setPlaying] = useState<string | null>(null);
  const [live, setLive] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [verdicts, setVerdicts] = usePersistentState<Record<string, Verdict>>('pianopath.soundcheck', {}, isVerdicts);
  const [notes, setNotes] = usePersistentState('pianopath.soundcheckNotes', '', isText);

  const getEngine = async (id: string): Promise<JamSound | null> => {
    const g = await audio();
    if (!g) return null;
    if (!engine.current || engine.current.ctx !== g.ctx) engine.current = new JamSound(g.ctx, g.master);
    setLoading(id);
    await engine.current.prepare([id]);
    setLoading((l) => (l === id ? null : l));
    return engine.current;
  };

  const stopDemo = () => {
    press.current++;
    demo.current?.stop();
    demo.current = null;
    window.clearTimeout(demoTimer.current);
    setPlaying(null);
  };

  const hear = async (id: string) => {
    const was = playing;
    stopDemo();
    if (was === id) return;
    setPlaying(id);
    const mine = press.current;
    const e = await getEngine(id);
    if (mine !== press.current) return;
    if (!e) {
      setPlaying(null);
      return;
    }
    const d = playDemo(e, id, e.ctx.currentTime + 0.15);
    demo.current = d;
    demoTimer.current = window.setTimeout(() => setPlaying((p) => (p === id ? null : p)), d.seconds * 1000 + 1500);
  };

  // Playing an instrument on the keyboard: the app's own piano goes quiet meanwhile.
  useEffect(() => {
    if (!live) return;
    const inst = INSTRUMENTS.find((i) => i.id === live)!;
    let cancelled = false;
    const held = new Map<number, Stop>();
    synth.setLiveGain(0);
    void getEngine(live);
    const off = bus.on((e) => {
      const s = engine.current;
      if (!s || cancelled) return;
      const now = s.ctx.currentTime;
      if (e.type === 'off') {
        held.get(e.midi)?.(now);
        held.delete(e.midi);
        return;
      }
      if (inst.part === 'drums') s.drum(inst.id, kitKind(inst, e.midi), now, e.velocity);
      else if (inst.part === 'perc') s.drum(inst.id, percKind(e.midi), now, e.velocity);
      else {
        held.get(e.midi)?.(now);
        held.set(e.midi, s.play(inst.id, e.midi, now, 30, e.velocity));
      }
    });
    return () => {
      cancelled = true;
      off();
      const now = engine.current?.ctx.currentTime ?? 0;
      held.forEach((stop) => stop(now));
      synth.setLiveGain(1);
    };
  }, [live]);

  useEffect(() => () => stopDemo(), []);

  const setVerdict = (id: string, v: Verdict) =>
    setVerdicts((prev) => {
      const next = { ...prev };
      if (next[id] === v) delete next[id];
      else next[id] = v;
      return next;
    });

  const marked = Object.keys(verdicts).length;

  return (
    <div className="soundcheck">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onBack}>
          <Icon name="back" size={20} />
          <span>Back</span>
        </button>
        <h1>Band sound check</h1>
        <span className="spacer" />
        {playing && (
          <button className="btn primary" onClick={stopDemo}>
            <Icon name="pause" size={18} /> Stop
          </button>
        )}
      </header>

      <p className="sc-intro">
        These are the instruments for the new jam band. Press <strong>Hear it</strong> for a short demo, or{' '}
        <strong>Play it</strong> to play one on your keyboard. Mark each one Keep, Not sure or Drop, and write anything
        you notice in the box at the bottom. Your marks are saved for Claude to read.{' '}
        {marked > 0 && `(${marked} marked so far.)`}
      </p>

      {PARTS.map((part) => (
        <section key={part} className="sc-part">
          <h2>
            <Icon name={PART_ICON[part]} size={22} /> {PART_NAMES[part]}
          </h2>
          <div className="sc-grid">
            {INSTRUMENTS.filter((i) => i.part === part).map((inst) => {
              const v = verdicts[inst.id];
              const isLive = live === inst.id;
              return (
                <div key={inst.id} className={`sc-card ${v ?? ''} ${isLive ? 'live' : ''}`}>
                  <div className="sc-name">
                    <strong>{inst.name}</strong>
                    <small>{inst.blurb}</small>
                  </div>
                  <div className="sc-actions">
                    <button
                      className={`btn small ${playing === inst.id ? 'primary' : 'ghost'}`}
                      onClick={() => void hear(inst.id)}
                    >
                      <Icon name={playing === inst.id ? 'pause' : 'play'} size={16} />
                      {loading === inst.id ? 'Loading…' : playing === inst.id ? 'Stop' : 'Hear it'}
                    </button>
                    <button
                      className={`btn small ${isLive ? 'primary' : 'ghost'}`}
                      onClick={() => setLive(isLive ? null : inst.id)}
                      aria-pressed={isLive}
                    >
                      <Icon name="keyboard" size={16} /> {isLive ? 'Playing it' : 'Play it'}
                    </button>
                  </div>
                  {isLive && (inst.part === 'drums' || inst.part === 'perc') && (
                    <p className="sc-keys">
                      {inst.part === 'drums'
                        ? KIT_KEYS.map(
                            (_, i) =>
                              `${['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][i]} ${kitKind(inst, i)}`,
                          ).join(' · ')
                        : PERC_KINDS.map((k, i) => `${noteNameWithOctave(PERC_FROM + i)} ${k}`).join(' · ')}
                    </p>
                  )}
                  <div className="seg small sc-verdict" role="group" aria-label={`${inst.name}: keep or drop`}>
                    {VERDICTS.map(([value, label]) => (
                      <button
                        key={value}
                        className={v === value ? 'on' : ''}
                        onClick={() => setVerdict(inst.id, value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <section className="sc-part">
        <h2>
          <Icon name="note" size={22} /> Anything else?
        </h2>
        <textarea
          className="sc-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Too loud, too quiet, sounds fake, love it… Anything you notice."
          rows={4}
        />
      </section>
    </div>
  );
}
