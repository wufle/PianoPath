import { Note } from '@tonaljs/tonal';
import { describe, expect, it } from 'vitest';
import { isReleasing, judge, nextTempo, practiceReducer, practiceStep, startPractice, summarise } from './practice';

const midi = (s: string) => (s ? s.split(' ').map((n) => Note.midi(n)!) : []);
const ch = (root: string, type: string) => ({ rootPc: Note.chroma(root)!, type });

describe('judge', () => {
  const C = ch('C', 'M');
  it('accepts the chord in any inversion or octave', () => {
    expect(judge(midi('C4 E4 G4'), C).status).toBe('match');
    expect(judge(midi('E3 G3 C4'), C).status).toBe('match');
    expect(judge(midi('C3 G3 E4 C5'), C).status).toBe('match');
  });

  it('reports partial progress and what is missing', () => {
    const j = judge(midi('C4 E4'), C);
    expect(j.status).toBe('partial');
    expect(j.missing).toEqual([7]);
  });

  it('flags wrong notes', () => {
    const j = judge(midi('C4 F4 G4'), C);
    expect(j.status).toBe('wrong');
    expect(j.wrong).toEqual(midi('F4'));
  });

  it('lets four-note chords drop the fifth, but not triads', () => {
    expect(judge(midi('G3 B3 F4'), ch('G', '7')).status).toBe('match');
    expect(judge(midi('C4 E4'), C).status).toBe('partial');
  });

  it('is empty with nothing held', () => {
    expect(judge([], C).status).toBe('empty');
  });
});

describe('practice round', () => {
  it('scores hits, misses and timeouts', () => {
    let s = startPractice(0);
    s = practiceReducer(s, { type: 'hit', now: 2000, total: 3 });
    s = practiceReducer(s, { type: 'wrong' });
    s = practiceReducer(s, { type: 'hit', now: 5000, total: 3 });
    expect(s.done).toBe(false);
    s = practiceReducer(s, { type: 'timeout', now: 8000, total: 3 });
    expect(s.done).toBe(true);
    expect(s.results).toEqual([
      { misses: 0, seconds: 2, timedOut: false },
      { misses: 1, seconds: 3, timedOut: false },
      { misses: 0, seconds: 3, timedOut: true },
    ]);
    const summary = summarise(s.results);
    expect(summary).toMatchObject({ total: 3, clean: 1, accuracy: 33, perfect: false });
    expect(summary.averageSeconds).toBeCloseTo(8 / 3);
  });

  it('ignores input after the round ends, and restarts', () => {
    let s = practiceReducer(startPractice(0), { type: 'hit', now: 1000, total: 1 });
    expect(practiceReducer(s, { type: 'hit', now: 2000, total: 1 })).toBe(s);
    s = practiceReducer(s, { type: 'restart', now: 3000 });
    expect(s).toEqual(startPractice(3000));
  });

  it('speeds up only after a perfect round', () => {
    const perfect = summarise([{ misses: 0, seconds: 1, timedOut: false }]);
    const sloppy = summarise([{ misses: 2, seconds: 1, timedOut: false }]);
    expect(nextTempo(60, perfect)).toBe(65);
    expect(nextTempo(60, sloppy)).toBe(60);
  });
});

describe('moving between chords', () => {
  // Plays a sequence of settled note sets against targets, like the app does.
  function run(targets: ReturnType<typeof ch>[], sets: string[]) {
    let index = 0;
    let justPlayed: readonly number[] | null = null;
    const log: string[] = [];
    for (const set of sets) {
      const target = targets[index];
      if (!target) break;
      const r = practiceStep(midi(set), target, justPlayed);
      justPlayed = r.justPlayed;
      if (r.action) log.push(r.action);
      if (r.action === 'hit') index++;
    }
    return log;
  }
  const C = ch('C', 'M');
  const Am = ch('A', 'm');
  const F = ch('F', 'M');

  it('does not count letting go of the last chord as a mistake', () => {
    // Play C, release it a note at a time, then play Am.
    expect(run([C, Am], ['C4 E4 G4', 'C4 E4', 'C4', '', 'A3 C4 E4'])).toEqual(['hit', 'hit']);
  });

  it('allows keeping shared notes held and moving only what changes', () => {
    // C → Am keeping C and E down: G moves to A.
    expect(run([C, Am], ['C4 E4 G4', 'C4 E4', 'C4 E4 A4'])).toEqual(['hit', 'hit']);
  });

  it('still catches a real wrong note on the next chord', () => {
    expect(run([C, Am], ['C4 E4 G4', 'C4 E4 F4'])).toEqual(['hit', 'wrong']);
  });

  it('needs the chord played again when the next target is the same chord', () => {
    // Holding C doesn't complete a second C; release and replay does.
    expect(run([C, C, F], ['C4 E4 G4', 'C4 E4 G4', '', 'C4 E4 G4', 'C4 F4 A4'])).toEqual(['hit', 'hit', 'hit']);
  });

  it('knows when you are still letting go', () => {
    expect(isReleasing(midi('C4 E4'), midi('C4 E4 G4'))).toBe(true);
    expect(isReleasing(midi('C4 E4 A4'), midi('C4 E4 G4'))).toBe(false);
    expect(isReleasing([], midi('C4 E4 G4'))).toBe(false);
    expect(isReleasing(midi('C4'), null)).toBe(false);
  });
});
