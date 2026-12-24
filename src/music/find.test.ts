import { describe, expect, it } from 'vitest';
import { ALL_LESSONS, type FindPrompt } from '../content/course';
import { findRange, promptNeed } from './find';
import { pitchClass } from './notes';

const steps = ALL_LESSONS.flatMap((lesson) =>
  lesson.steps.flatMap((s) => (s.kind === 'find' ? [{ id: lesson.id, prompts: s.prompts }] : [])),
);

describe('find games', () => {
  for (const wide of [true, false])
    it(`can always be finished with the keys on a ${wide ? 'wide' : 'narrow'} screen`, () => {
      for (const { id, prompts } of steps) {
        const range = findRange(prompts, wide);
        for (const p of prompts) {
          const keys: number[] = [];
          for (let m = range.low; m <= range.high; m++)
            if (p.accept.includes(p.exact ? m : pitchClass(m))) keys.push(m);
          const need = promptNeed(p, range);
          expect(need, `${id}: ${p.text}`).toBeGreaterThan(0);
          expect(keys.length, `${id}: ${p.text}`).toBeGreaterThanOrEqual(p.distinct || p.chord ? need : 1);
        }
      }
    });
  it('asks for all the different keys there are, and no more', () => {
    const d: FindPrompt = { text: 'Press a D', accept: [2], count: 3, distinct: true, hint: '' };
    expect(promptNeed(d, { low: 48, high: 84 })).toBe(3);
    expect(promptNeed(d, { low: 48, high: 72 })).toBe(2);
  });
});
