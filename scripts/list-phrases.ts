/** Writes every phrase the app can say (with its id and kind) to a JSON file, for scripts/make_voice.py. */
import { writeFileSync } from 'node:fs';
import { JOKES, allPhrases, phraseKey, spoken } from '../src/audio/phrases';

const setups = new Set(JOKES.map((j) => spoken(j.setup)));
const punchlines = new Set(JOKES.map((j) => spoken(j.punchline)));
/** Frog Leap's calls ("Skip up!") must stay short and plain in every voice. */
const isCall = (t: string) => /^(Step|Skip|Jump of \d|Octave|Half step|Whole step) (up|down)!$/.test(t);
const kindOf = (t: string) =>
  isCall(t)
    ? 'call'
    : setups.has(t)
    ? 'setup'
    : punchlines.has(t)
      ? 'punchline'
      : /^(?:[\w' ]{1,20}[!:] )?(Try |Look for )/.test(t)
        ? 'hint'
        : 'line';

const out = process.argv[2] ?? 'voice-phrases.json';
const phrases = allPhrases().map((text) => ({ key: phraseKey(text), text, kind: kindOf(text) }));
writeFileSync(out, JSON.stringify(phrases, null, 1));
console.log(`${phrases.length} phrases -> ${out}`);
