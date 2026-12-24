import { useEffect, useMemo, useReducer, useState } from 'react';
import { synth } from '../../audio/synth';
import type { ChordId } from '../../music/chordfinder/chordName';
import {
  isReleasing,
  judge,
  nextTempo,
  practiceReducer,
  practiceStep,
  startPractice,
  summarise,
  type Judgement,
} from '../../music/chordfinder/practice';
import type { ProgressionItem } from '../../music/chordfinder/progression';
import { voiceProgression } from '../../music/chordfinder/surprise';

export type PracticeMode = 'own-pace' | 'in-time';

const EMPTY: Judgement = { status: 'empty', correct: [], wrong: [], missing: [] };

interface UsePracticeOptions {
  items: readonly ProgressionItem[];
  /** Notes held right now (for instant colouring). */
  sounding: readonly number[];
  /** Notes after the rolled-chord debounce (for judging). */
  settled: readonly number[];
  active: boolean;
  mode: PracticeMode;
  bpm: number;
  setBpm: (bpm: number) => void;
  clicks: boolean;
  /** Called after each correct chord (e.g. to clear clicked notes). */
  onHit: () => void;
}

/** Runs a play-along round over the progression. */
export function usePractice({
  items,
  sounding,
  settled,
  active,
  mode,
  bpm,
  setBpm,
  clicks,
  onHit,
}: UsePracticeOptions) {
  const [state, dispatch] = useReducer(practiceReducer, Date.now(), startPractice);
  const [lastHit, setLastHit] = useState(0);
  /** Goes up with every new round, so the beat starts again even on the same chord. */
  const [round, setRound] = useState(0);
  // The chord just played, ignored while you let go of it.
  const [justPlayed, setJustPlayed] = useState<readonly number[] | null>(null);
  const total = items.length;

  // Voicings to show: smooth, around middle C, no bass note (easier to play).
  const idsKey = items.map((i) => `${i.id.rootPc}:${i.id.type}`).join(',');
  const voicings = useMemo(
    () => voiceProgression(items.map((i) => i.id)).map((v) => v.notes.slice(1)),
    [idsKey], // only the chords matter, not their voicings
  );
  const target: ChordId | undefined = items[state.index]?.id;

  const restart = () => {
    setJustPlayed(null);
    setRound((r) => r + 1);
    dispatch({ type: 'restart', now: Date.now() });
  };

  // A new progression, or coming back to the tab, starts a fresh round.
  useEffect(() => {
    if (active) restart();
  }, [active, idsKey, mode]);

  // Judge each settled set of notes once.
  useEffect(() => {
    if (!active || state.done || !target) return;
    const step = practiceStep(settled, target, justPlayed);
    setJustPlayed(step.justPlayed);
    if (step.action === 'hit') {
      dispatch({ type: 'hit', now: Date.now(), total });
      setLastHit(Date.now());
      onHit();
    } else if (step.action === 'wrong') {
      dispatch({ type: 'wrong' });
    }
  }, [settled]); // judge on new notes only

  // In time: one bar per chord, with a metronome click on each beat.
  useEffect(() => {
    if (!active || mode !== 'in-time' || state.done || total === 0) return;
    const beatMs = 60_000 / bpm;
    let beat = 0;
    if (clicks) synth.click(true);
    const metronome = setInterval(() => {
      beat++;
      if (clicks && beat % 4 !== 0) synth.click(false);
    }, beatMs);
    const timeout = setTimeout(() => dispatch({ type: 'timeout', now: Date.now(), total }), beatMs * 4);
    return () => {
      clearInterval(metronome);
      clearTimeout(timeout);
    };
  }, [active, mode, state.index, state.done, bpm, total, clicks, round]);

  // A perfect in-time round speeds up the next one.
  const summary = useMemo(() => summarise(state.results), [state.results]);
  useEffect(() => {
    if (state.done && mode === 'in-time') setBpm(nextTempo(bpm, summary));
  }, [state.done]);

  // While you're letting go of the chord you just played, show nothing as wrong.
  const judgeNotes = (notes: readonly number[]): Judgement | null =>
    !target ? null : isReleasing(notes, justPlayed) ? EMPTY : judge(notes, target);
  // Instant, for key colours and an immediate "Nice!".
  const live = judgeNotes(sounding);
  // After the rolled-chord settle, for messages, so they don't flicker as fingers land.
  const steady = judgeNotes(settled);

  return {
    state,
    summary,
    target,
    targetNotes: voicings[state.index] ?? [],
    nextId: items[state.index + 1]?.id,
    live,
    steady,
    lastHit,
    restart,
  };
}
