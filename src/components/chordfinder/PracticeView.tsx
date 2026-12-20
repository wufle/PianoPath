import { useEffect, useState } from 'react';
import { formatChord } from '../../music/chordfinder/chordName';
import { prettyAccidentals, spellPitchClass, type MusicalKey } from '../../music/chordfinder/key';
import type { ProgressionItem } from '../../music/chordfinder/progression';
import type { PracticeMode, usePractice } from './usePractice';
import { ChordSymbol } from './ChordSymbol';

interface PracticeViewProps {
  items: readonly ProgressionItem[];
  musicalKey: MusicalKey;
  practice: ReturnType<typeof usePractice>;
  mode: PracticeMode;
  setMode: (mode: PracticeMode) => void;
  bpm: number;
  setBpm: (bpm: number) => void;
  clicks: boolean;
  setClicks: (on: boolean) => void;
  onHear: (notes: readonly number[]) => void;
  onSurprise: () => void;
  onGoToProgression: () => void;
  touch: boolean;
}

function list(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** Play along: shows the keys for each chord and waits for you to play them. */
export function PracticeView(props: PracticeViewProps) {
  const { items, musicalKey, practice, mode, setMode, bpm, setBpm, clicks, setClicks, onHear, onSurprise } = props;
  const { state, summary, target, targetNotes, nextId, live, steady, lastHit, restart } = practice;
  const spell = (n: number) => prettyAccidentals(spellPitchClass(n, musicalKey));

  // "Nice!" for a moment after each correct chord. Worked out from the hit time
  // during render (not set in an effect) so there's no one-frame gap before it.
  const CHEER_MS = 800;
  const cheer = lastHit > 0 && Date.now() - lastHit < CHEER_MS;
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!lastHit) return;
    const t = setTimeout(() => redraw((n) => n + 1), CHEER_MS);
    return () => clearTimeout(t);
  }, [lastHit]);

  if (items.length === 0) {
    return (
      <section className="practice">
        <div className="practice-empty">
          <h2>Play along</h2>
          <p>
            Practice needs a progression to play. Record some chords on the Progression tab, or let ChordFinder pick
            one.
          </p>
          <button type="button" className="pill surprise big" onClick={onSurprise}>
            <span aria-hidden="true">✦</span> Surprise me with a progression
          </button>
          <button type="button" className="pill big-link" onClick={props.onGoToProgression}>
            Go to Progression
          </button>
        </div>
      </section>
    );
  }

  const press = props.touch ? 'Tap' : 'Press';
  let feedback: { text: string; tone: string } = { text: `${press} the dashed keys together.`, tone: '' };
  // "Nice!" the moment the right keys are down; other messages wait for the notes to settle.
  if (cheer || live?.status === 'match') feedback = { text: 'Nice!', tone: 'good' };
  else if (steady?.status === 'partial')
    feedback = { text: `Good. Now add ${list(steady.missing.map(spell))}.`, tone: 'ok' };
  else if (steady?.status === 'wrong') {
    const wrong = [...new Set(steady.wrong.map(spell))];
    feedback = {
      text: `${list(wrong)} ${wrong.length === 1 ? 'isn’t' : 'aren’t'} in this chord. Let go of ${wrong.length === 1 ? 'it' : 'them'}.`,
      tone: 'bad',
    };
  }

  return (
    <section className="practice">
      <div className="practice-bar">
        <div className="cf-seg" role="radiogroup" aria-label="Practice mode">
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'own-pace'}
            className={mode === 'own-pace' ? 'active' : ''}
            onClick={() => setMode('own-pace')}
          >
            At my own pace
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'in-time'}
            className={mode === 'in-time' ? 'active' : ''}
            onClick={() => setMode('in-time')}
          >
            In time
          </button>
        </div>
        {mode === 'in-time' && (
          <>
            <label className="pill bpm">
              <input
                type="number"
                min={40}
                max={200}
                value={bpm}
                onChange={(e) => setBpm(Math.max(40, Math.min(200, Number(e.target.value) || 60)))}
                aria-label="Practice tempo"
              />
              BPM
            </label>
            <label className="pill toggle">
              <input type="checkbox" checked={clicks} onChange={(e) => setClicks(e.target.checked)} />
              Click
            </label>
          </>
        )}
        <button type="button" className="pill" onClick={() => onHear(targetNotes)} disabled={state.done}>
          Hear it
        </button>
        <button type="button" className="pill" onClick={restart}>
          Restart
        </button>
      </div>

      <ol className="practice-steps" aria-label="Progress">
        {items.map((item, i) => {
          const r = state.results[i];
          const cls = r
            ? r.misses === 0 && !r.timedOut
              ? 'done clean'
              : 'done missed'
            : i === state.index
              ? 'current'
              : '';
          return (
            <li key={i} className={cls}>
              <ChordSymbol name={formatChord(item.id, musicalKey)} />
              {r && <span className="mark">{r.misses === 0 && !r.timedOut ? '✓' : r.timedOut ? '⏱' : '!'}</span>}
            </li>
          );
        })}
      </ol>

      {state.done ? (
        <div className="practice-done">
          <h2>{summary.perfect ? 'Perfect round!' : 'Round complete'}</h2>
          <p>
            {summary.clean} of {summary.total} chords played cleanly ({summary.accuracy}%) ·{' '}
            {summary.averageSeconds.toFixed(1)} s per chord on average
          </p>
          {mode === 'in-time' && summary.perfect && (
            <p className="good">Speeding up to {bpm} BPM for the next round.</p>
          )}
          {mode === 'own-pace' && summary.perfect && (
            <p className="good">Ready for a challenge? Try “In time” to play along with a beat.</p>
          )}
          <button type="button" className="pill surprise big" onClick={restart}>
            Play again
          </button>
        </div>
      ) : (
        target && (
          <div className="practice-stage">
            <div className="practice-count">
              Chord {state.index + 1} of {items.length}
            </div>
            <ChordSymbol name={formatChord(target, musicalKey)} className="big" />
            <p className="practice-keys">
              {press} <b>{targetNotes.map(spell).join(' ')}</b> together
            </p>
            <p className={`practice-feedback ${feedback.tone}`} aria-live="polite">
              {feedback.text}
            </p>
            {mode === 'in-time' && (
              <div className="beat-bar" aria-hidden="true">
                <span key={state.index} style={{ animationDuration: `${(60 / bpm) * 4}s` }} />
              </div>
            )}
            {nextId && (
              <p className="practice-next">
                Next: <ChordSymbol name={formatChord(nextId, musicalKey)} />
              </p>
            )}
          </div>
        )
      )}
    </section>
  );
}
