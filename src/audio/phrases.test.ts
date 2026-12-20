import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allPhrases, barNumbers, phraseKey, say, setFunMode, spoken } from './phrases';

describe('phrases', () => {
  it('turns symbols into words', () => {
    expect(spoken('Just right of D is D sharp (D♯).')).toBe('Just right of D is D sharp.');
    expect(spoken('Practise bars 2–3')).toBe('Practise bars 2 to 3');
  });

  it('gives each phrase a stable id that ignores spacing', () => {
    expect(phraseKey('Yes!')).toBe(phraseKey('  Yes! '));
    expect(phraseKey('Yes!')).not.toBe(phraseKey('Yes.'));
  });

  it('counts the upbeat as part of bar 1', () => {
    expect(barNumbers(0, 1)).toEqual([1, 1]);
    setFunMode(false);
    expect(say.practise(2, 3)).toBe("Let's practise bars 2 and 3. Slowly first.");
    setFunMode(true);
    expect(say.practise(2, 3)).toMatch(/bars 2 and 3/i);
  });

  it('records every version of the varied fun lines', () => {
    setFunMode(true);
    const recorded = new Set(allPhrases());
    for (let i = 0; i < 200; i++) {
      for (const t of [say.gotIt, say.findMore(3), say.findAgain, say.rhythmPass, say.rhythmFail, say.copyIntro, say.copyWrong, say.parrotWrong, say.parrotOver, say.higherAnswer(i % 2 === 0, true), say.practise(1, 2)])
        expect(recorded).toContain(spoken(t));
    }
    // Hints keep one opener each, so they don't multiply the recordings.
    expect(say.fingerHint(3, 'E')).toBe(say.fingerHint(3, 'E'));
    expect(recorded).toContain(spoken(say.lookFor(['C', 'E'])));
  });

  it.each(['heart', 'bella', 'nicole', 'mc'])(
    '%s has a recording for every phrase (run scripts/make_voice.py after changing lesson text)',
    (voice) => {
      const manifest = `public/voice/${voice}/manifest.json`;
      if (!existsSync(manifest)) return;
      const recorded = new Set<string>(JSON.parse(readFileSync(manifest, 'utf8')));
      const missing = allPhrases().filter((t) => !recorded.has(phraseKey(t)));
      expect(missing).toEqual([]);
    },
  );
});
