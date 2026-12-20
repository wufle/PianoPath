/**
 * "Surprise me": a good-sounding four-chord phrase for the current key and
 * style. Mostly well-known progressions, sometimes a fresh walk through the
 * suggestion engine, voiced smoothly with a bass note under each chord.
 */
import { chordPitchClasses, type ChordId } from './chordName';
import { tonicPc } from './harmony';
import type { MusicalKey } from './key';
import { pitchClass } from '../notes';
import type { ProgressionItem } from './progression';
import type { StyleId } from './styles';
import { suggestNext } from './suggest';
import { closestVoicing } from './voicing';

/** A chord as semitones above the key's tonic plus a Tonal chord type. */
type Step = [semitones: number, type: string];

interface Template {
  name: string;
  steps: Step[];
}

const M = 'M';
const m = 'm';

/** Classic progressions per style, for major and minor keys. */
const TEMPLATES: Record<StyleId, { major: Template[]; minor: Template[] }> = {
  pop: {
    major: [
      {
        name: 'The four-chord pop song',
        steps: [
          [0, M],
          [7, M],
          [9, m],
          [5, M],
        ],
      },
      {
        name: 'Sad-to-hopeful pop',
        steps: [
          [9, m],
          [5, M],
          [0, M],
          [7, M],
        ],
      },
      {
        name: '50s doo-wop',
        steps: [
          [0, M],
          [9, m],
          [5, M],
          [7, M],
        ],
      },
      {
        name: 'Stadium anthem',
        steps: [
          [5, M],
          [0, M],
          [7, M],
          [9, m],
        ],
      },
      {
        name: 'Easy-going pop',
        steps: [
          [0, M],
          [5, M],
          [9, m],
          [7, M],
        ],
      },
    ],
    minor: [
      {
        name: 'Minor pop hit',
        steps: [
          [0, m],
          [8, M],
          [3, M],
          [10, M],
        ],
      },
      {
        name: 'Dark pop',
        steps: [
          [0, m],
          [10, M],
          [8, M],
          [10, M],
        ],
      },
      {
        name: 'Moody groove',
        steps: [
          [0, m],
          [5, m],
          [10, M],
          [3, M],
        ],
      },
    ],
  },
  bright: {
    major: [
      {
        name: 'Sunny rock',
        steps: [
          [0, M],
          [5, M],
          [7, M],
          [5, M],
        ],
      },
      {
        name: 'Feel-good climb',
        steps: [
          [0, M],
          [2, m],
          [5, M],
          [7, M],
        ],
      },
      {
        name: 'Summer road trip',
        steps: [
          [0, M],
          [10, M],
          [5, M],
          [0, M],
        ],
      },
      {
        name: 'Big happy chorus',
        steps: [
          [5, M],
          [7, M],
          [0, M],
          [9, m],
        ],
      },
      {
        name: 'Sunshine lift',
        steps: [
          [0, M],
          [2, M],
          [5, M],
          [0, M],
        ],
      },
    ],
    minor: [
      {
        name: 'Rising hope',
        steps: [
          [8, M],
          [10, M],
          [0, m],
          [3, M],
        ],
      },
      {
        name: 'Breaking through',
        steps: [
          [0, m],
          [8, M],
          [10, M],
          [3, M],
        ],
      },
    ],
  },
  moody: {
    major: [
      {
        name: 'Melancholy',
        steps: [
          [9, m],
          [5, M],
          [0, M],
          [7, M],
        ],
      },
      {
        name: 'Heartache',
        steps: [
          [9, m],
          [4, m],
          [5, M],
          [0, M],
        ],
      },
      {
        name: 'Wistful',
        steps: [
          [0, M],
          [4, m],
          [9, m],
          [5, M],
        ],
      },
      {
        name: 'Bittersweet goodbye',
        steps: [
          [0, M],
          [5, M],
          [5, m],
          [0, M],
        ],
      },
      {
        name: 'Rainy day',
        steps: [
          [9, m],
          [2, m],
          [7, M],
          [0, M],
        ],
      },
    ],
    minor: [
      {
        name: 'Lament',
        steps: [
          [0, m],
          [8, M],
          [3, M],
          [10, M],
        ],
      },
      {
        name: 'Brooding',
        steps: [
          [0, m],
          [5, m],
          [8, M],
          [7, M],
        ],
      },
      {
        name: 'Spanish descent',
        steps: [
          [0, m],
          [10, M],
          [8, M],
          [7, M],
        ],
      },
    ],
  },
  cinematic: {
    major: [
      {
        name: 'Epic trailer',
        steps: [
          [0, M],
          [8, M],
          [10, M],
          [0, M],
        ],
      },
      {
        name: 'Heroic theme',
        steps: [
          [0, M],
          [4, M],
          [5, M],
          [5, m],
        ],
      },
      {
        name: 'Into space',
        steps: [
          [0, M],
          [8, M],
          [3, M],
          [10, M],
        ],
      },
      {
        name: 'Emotional swell',
        steps: [
          [9, m],
          [5, M],
          [0, M],
          [7, M],
        ],
      },
    ],
    minor: [
      {
        name: 'Epic battle',
        steps: [
          [0, m],
          [8, M],
          [3, M],
          [10, M],
        ],
      },
      {
        name: 'Dark ascent',
        steps: [
          [8, M],
          [10, M],
          [0, m],
          [3, M],
        ],
      },
      {
        name: 'Final stand',
        steps: [
          [0, m],
          [8, M],
          [5, m],
          [7, M],
        ],
      },
    ],
  },
  jazz: {
    major: [
      {
        name: 'Jazz turnaround',
        steps: [
          [0, 'maj7'],
          [9, 'm7'],
          [2, 'm7'],
          [7, '7'],
        ],
      },
      {
        name: 'Two-five-one',
        steps: [
          [2, 'm7'],
          [7, '7'],
          [0, 'maj7'],
          [9, '7'],
        ],
      },
      {
        name: 'Rhythm changes',
        steps: [
          [0, 'maj7'],
          [9, '7'],
          [2, 'm7'],
          [7, '7'],
        ],
      },
      {
        name: 'Sliding home',
        steps: [
          [2, 'm7'],
          [1, '7'],
          [0, 'maj7'],
          [5, 'maj7'],
        ],
      },
      {
        name: 'Smoky lounge',
        steps: [
          [0, 'maj7'],
          [5, 'maj7'],
          [5, 'm7'],
          [0, 'maj7'],
        ],
      },
    ],
    minor: [
      {
        name: 'Minor two-five-one',
        steps: [
          [2, 'm7b5'],
          [7, '7'],
          [0, 'm7'],
          [8, 'maj7'],
        ],
      },
      {
        name: 'Late-night minor',
        steps: [
          [0, 'm7'],
          [5, 'm7'],
          [2, 'm7b5'],
          [7, '7'],
        ],
      },
    ],
  },
  blues: {
    major: [
      {
        name: 'Twelve-bar blues (short)',
        steps: [
          [0, '7'],
          [5, '7'],
          [0, '7'],
          [7, '7'],
        ],
      },
      {
        name: 'Blues turnaround',
        steps: [
          [0, '7'],
          [5, '7'],
          [7, '7'],
          [5, '7'],
        ],
      },
      {
        name: 'Classic rock',
        steps: [
          [0, M],
          [10, M],
          [5, M],
          [0, M],
        ],
      },
      {
        name: 'Boogie',
        steps: [
          [0, '7'],
          [10, '7'],
          [5, '7'],
          [7, '7'],
        ],
      },
    ],
    minor: [
      {
        name: 'Minor blues',
        steps: [
          [0, 'm7'],
          [5, 'm7'],
          [0, 'm7'],
          [7, '7'],
        ],
      },
      {
        name: 'Slow minor blues',
        steps: [
          [0, 'm7'],
          [5, 'm7'],
          [8, '7'],
          [7, '7'],
        ],
      },
    ],
  },
};

export interface Surprise {
  name: string;
  items: ProgressionItem[];
}

/** How often to invent a fresh phrase instead of using a classic one. */
const FRESH_CHANCE = 0.25;
const PHRASE_LENGTH = 4;

function pick<T>(list: readonly T[], rng: () => number): T {
  return list[Math.floor(rng() * list.length) % list.length]!;
}

/** Weighted pick from the top few suggestions. */
function pickWeighted<T extends { score: number }>(list: readonly T[], rng: () => number): T {
  const total = list.reduce((s, x) => s + Math.max(0.01, x.score), 0);
  let r = rng() * total;
  for (const x of list) {
    r -= Math.max(0.01, x.score);
    if (r <= 0) return x;
  }
  return list.at(-1)!;
}

/** A fresh phrase: walk the suggestion engine from home, ending on a chord that leads back. */
function freshPhrase(key: MusicalKey, style: StyleId, start: ChordId, rng: () => number): ChordId[] {
  const chords: ChordId[] = [start];
  while (chords.length < PHRASE_LENGTH) {
    const options = suggestNext(chords.at(-1)!, key, style).filter(
      // No immediate return to a chord already in the phrase except home at the end.
      (s) => !chords.some((c) => c.rootPc === s.id.rootPc && c.type === s.id.type),
    );
    if (options.length === 0) break;
    const last = chords.length === PHRASE_LENGTH - 1;
    // End on something that wants to move on (so the phrase loops back nicely).
    const pool = last ? options.filter((s) => s.tag === 'strong' || s.tag === 'tension') : options.slice(0, 4);
    chords.push(pickWeighted(pool.length ? pool : options.slice(0, 4), rng).id);
  }
  return chords;
}

/** Voice chords smoothly from `previous` (upper notes), each with its root in the bass. */
export function voiceProgression(chords: readonly ChordId[], previous: readonly number[] = []): ProgressionItem[] {
  let upper = previous.filter((n) => n >= 55);
  return chords.map((id) => {
    upper = closestVoicing(upper, chordPitchClasses(id));
    // Keep the hands around middle C so long phrases don't drift.
    while (upper.length && Math.min(...upper) > 67) upper = upper.map((n) => n - 12);
    while (upper.length && Math.min(...upper) < 53) upper = upper.map((n) => n + 12);
    const bass = 36 + pitchClass(id.rootPc);
    return { id: { rootPc: id.rootPc, type: id.type, bassPc: null }, notes: [bass, ...upper] };
  });
}

/**
 * A four-chord phrase for `key` in `style`, continuing smoothly from the last
 * chord of `after` if given. `rng` is injectable for tests.
 */
export function surprise(
  key: MusicalKey,
  style: StyleId,
  after?: ProgressionItem,
  rng: () => number = Math.random,
  avoidName?: string,
): Surprise {
  const tonic = tonicPc(key);
  if (rng() < FRESH_CHANCE) {
    const home: ChordId = { rootPc: tonic, type: key.mode === 'major' ? 'M' : 'm' };
    const chords = freshPhrase(key, style, home, rng);
    if (chords.length === PHRASE_LENGTH) {
      return { name: 'A fresh idea', items: voiceProgression(chords, after?.notes) };
    }
  }
  const options = TEMPLATES[style][key.mode].filter((t) => t.name !== avoidName);
  const template = pick(options.length ? options : TEMPLATES[style][key.mode], rng);
  const chords = template.steps.map(([semis, type]) => ({ rootPc: pitchClass(tonic + semis), type }));
  return { name: template.name, items: voiceProgression(chords, after?.notes) };
}

/** Every template, for tests. */
export function allTemplates(): { style: StyleId; mode: MusicalKey['mode']; template: Template }[] {
  return (Object.keys(TEMPLATES) as StyleId[]).flatMap((style) =>
    (['major', 'minor'] as const).flatMap((mode) =>
      TEMPLATES[style][mode].map((template) => ({ style, mode, template })),
    ),
  );
}
