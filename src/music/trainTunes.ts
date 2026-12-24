/**
 * Train Driver's music: a little original tune for each journey, all on the
 * white keys, so whatever white keys the player presses fit. Written as data:
 * chords (one per bar), a melody in the song text format, and 16-step patterns
 * (12 steps in three-time) for the band, played by the jam band's instruments.
 */
import { parsePart } from './song';
import type { TrackKind } from './train';

type Chord = 'C' | 'F' | 'G' | 'Am' | 'Dm';

/** Low note, then the notes for a strummed guitar and for keys or strings. */
const CHORDS: Record<Chord, { root: number; fifth: number; guitar: number[]; keys: number[] }> = {
  C: { root: 36, fifth: 43, guitar: [48, 52, 55, 60, 64], keys: [55, 60, 64] },
  F: { root: 41, fifth: 36, guitar: [41, 48, 53, 57, 60, 65], keys: [57, 60, 65] },
  G: { root: 31, fifth: 38, guitar: [43, 47, 50, 55, 59, 67], keys: [55, 59, 62] },
  Am: { root: 33, fifth: 40, guitar: [45, 52, 57, 60, 64], keys: [57, 60, 64] },
  Dm: { root: 38, fifth: 45, guitar: [50, 57, 62, 65], keys: [57, 62, 65] },
};

interface DrumLine {
  kit: string;
  kind: string;
  /** X loud, x normal, o soft. */
  pattern: string;
}

export interface TrainTune {
  id: string;
  beatsPerBar: 3 | 4;
  chords: Chord[];
  melody: { sound: string; notes: string; /** Semitones up from octave 5. */ shift: number; level: number };
  bass: { sound: string; /** 1 = root, 5 = fifth. */ pattern: string };
  /** Chords: capital = long, small = short; u = up-strum. */
  chord: { sound: string; shape: 'guitar' | 'keys'; pattern: string; level: number };
  /** A held chord under everything, one per bar. */
  pad?: { sound: string; level: number };
  drums: DrumLine[];
  /** How far the off-beat sixteenth pairs lean back, as a fraction of a step (jazz). */
  swing?: number;
}

/** The brushed snare that makes every one of these sound like a train. */
const CHUGGA = 'o.oo x.oo o.oo x.oo';

export const TRAIN_TUNES: Record<string, TrainTune> = {
  meadow: {
    id: 'meadow',
    beatsPerBar: 4,
    chords: ['C', 'C', 'F', 'C', 'F', 'C', 'G', 'C'],
    melody: {
      sound: 'glock',
      shift: 12,
      level: 62,
      notes: 'E/ F/ G E C | G- E- | F/ G/ A F A | G--- | A/ G/ F A C6 | G E C- | D/ E/ F D B4 | C---',
    },
    bass: { sound: 'bass-upright', pattern: '1... .... 5... ....' },
    chord: { sound: 'gtr-acoustic', shape: 'guitar', pattern: '.... X.u. .... X.u.', level: 62 },
    drums: [
      { kit: 'kit-studio', kind: 'kick', pattern: 'x... .... x... ....' },
      { kit: 'kit-studio', kind: 'snare', pattern: '.... o... .... o...' },
      { kit: 'perc', kind: 'shaker', pattern: 'x.o. x.o. x.o. x.o.' },
    ],
  },
  hills: {
    id: 'hills',
    beatsPerBar: 4,
    chords: ['C', 'F', 'C', 'G', 'C', 'F', 'G', 'C'],
    melody: {
      sound: 'harmonica',
      shift: 0,
      level: 74,
      notes: 'G E/ G/ C6 G | A- F- | E/ F/ G E C | D--- | G E/ G/ C6 D6 | C6/ A/ F A- | G/ F/ D B4 D | C---',
    },
    bass: { sound: 'bass-upright', pattern: '1... .... 5... ....' },
    chord: { sound: 'gtr-acoustic', shape: 'guitar', pattern: '.... X.uu .... X.uu', level: 66 },
    drums: [
      { kit: 'kit-studio', kind: 'kick', pattern: 'x... .... x... ....' },
      { kit: 'kit-studio', kind: 'snare', pattern: CHUGGA },
    ],
  },
  snow: {
    id: 'snow',
    beatsPerBar: 4,
    chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'C'],
    melody: {
      sound: 'glock',
      shift: 12,
      level: 58,
      notes: 'A/ E/ A/ B/ C6- | A- F- | G/ E/ G/ A/ G- | D--- | A/ E/ A/ B/ C6- | D6 C6 A- | B/ A/ G D G | C---',
    },
    bass: { sound: 'bass-upright', pattern: '1... .... 5... ....' },
    chord: { sound: 'rhodes', shape: 'keys', pattern: 'X... .... X... ....', level: 52 },
    pad: { sound: 'strings', level: 46 },
    drums: [
      { kit: 'perc', kind: 'sleighbells', pattern: 'X.o. x.o. X.o. x.o.' },
      { kit: 'kit-studio', kind: 'kick', pattern: 'o... .... o... ....' },
    ],
  },
  harbour: {
    id: 'harbour',
    beatsPerBar: 4,
    chords: ['C', 'F', 'G', 'C', 'C', 'F', 'G', 'C'],
    melody: {
      sound: 'marimba',
      shift: 0,
      level: 84,
      notes:
        'C/ E/ G/ E/ r/ G/ E | F/ A/ C6/ A/ r/ A/ F | D/ G/ B/ G/ r/ B/ A | G- E- | C/ E/ G/ E/ r/ G/ C6 | A/ C6/ A F- | G/ F/ D/ B4/ D G | C---',
    },
    bass: { sound: 'bass-growly', pattern: '1... ..5. 1... 5...' },
    chord: { sound: 'gtr-a', shape: 'guitar', pattern: '..x. ..x. ..x. ..x.', level: 54 },
    drums: [
      { kit: 'kit-studio', kind: 'kick', pattern: 'x... .... x... ....' },
      { kit: 'kit-studio', kind: 'cross', pattern: '.... x... .... x...' },
      { kit: 'perc', kind: 'shaker', pattern: 'x.ox x.ox x.ox x.ox' },
      { kit: 'perc', kind: 'congaHi', pattern: '.... ..x. .... ..xx' },
    ],
  },
  waltz: {
    id: 'waltz',
    beatsPerBar: 3,
    chords: ['C', 'C', 'G', 'G', 'G', 'G', 'C', 'C', 'C', 'C', 'F', 'F', 'G', 'G', 'C', 'C'],
    melody: {
      sound: 'harmonica',
      shift: 0,
      level: 70,
      notes:
        'E G C6 | B- G | D F A | G-- | D F B | A- F | E G E | C-- | E G C6 | C6- B | A C6 F | A-- | B A G | F D B4 | C E G | C6--',
    },
    bass: { sound: 'bass-upright', pattern: '1... .... ....' },
    chord: { sound: 'gtr-acoustic', shape: 'guitar', pattern: '.... x... x...', level: 60 },
    pad: { sound: 'strings', level: 48 },
    drums: [
      { kit: 'kit-studio', kind: 'kick', pattern: 'x... .... ....' },
      { kit: 'kit-studio', kind: 'hat', pattern: '.... o... o...' },
      { kit: 'perc', kind: 'triangle', pattern: 'o... .... ....' },
    ],
  },
  mist: {
    id: 'mist',
    beatsPerBar: 4,
    chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'C'],
    melody: {
      sound: 'vibes',
      shift: 0,
      level: 72,
      notes: 'E- C- | A4- C- | G- E- | D--- | E- G- | A- C6- | B- G- | G---',
    },
    bass: { sound: 'bass-upright', pattern: '1... .... 5... ....' },
    chord: { sound: 'rhodes', shape: 'keys', pattern: 'X... ..x. .... x...', level: 54 },
    pad: { sound: 'strings', level: 50 },
    drums: [
      { kit: 'kit-studio', kind: 'kick', pattern: 'o... .... o... ....' },
      { kit: 'kit-studio', kind: 'cross', pattern: '.... o... .... o...' },
      { kit: 'perc', kind: 'shaker', pattern: 'o.o. o.o. o.o. o.o.' },
    ],
  },
  canyon: {
    id: 'canyon',
    beatsPerBar: 4,
    chords: ['Am', 'G', 'F', 'G', 'Am', 'F', 'G', 'C'],
    melody: {
      sound: 'harmonica',
      shift: 0,
      level: 74,
      notes: 'A- E- | G/ A/ G D- | F/ G/ A C6 A | G--- | A- C6- | C6/ A/ F A- | G/ A/ B D6- | C6---',
    },
    bass: { sound: 'bass-growly', pattern: '1... 1... 5... 1...' },
    chord: { sound: 'gtr-b', shape: 'guitar', pattern: 'X... ..u. X... ..u.', level: 56 },
    drums: [
      { kit: 'kit-studio', kind: 'kick', pattern: 'x... .... x... ....' },
      { kit: 'perc', kind: 'woodblock', pattern: '..x. ..x. ..x. ..x.' },
      { kit: 'perc', kind: 'shaker', pattern: 'x.xx x.xx x.xx x.xx' },
    ],
  },
  night: {
    id: 'night',
    beatsPerBar: 4,
    chords: ['Am', 'Dm', 'G', 'C', 'F', 'Dm', 'G', 'C'],
    melody: {
      sound: 'vibes',
      shift: 0,
      level: 76,
      notes:
        'E/ A/ r/ C6/ B A | D/ F/ r/ A/ G F | D/ G/ r/ B/ A G | E--- | F/ A/ r/ C6/ A F | D/ F/ r/ A/ G F | G/ B/ r/ D6/ B G | C6---',
    },
    bass: { sound: 'bass-upright', pattern: '1... 5... 1... 5...' },
    chord: { sound: 'gtr-jazz', shape: 'guitar', pattern: '.... x... .... x...', level: 54 },
    pad: { sound: 'strings', level: 40 },
    drums: [
      { kit: 'kit-studio', kind: 'kick', pattern: 'o... .... o... ....' },
      { kit: 'kit-studio', kind: 'ride', pattern: 'x... x.o. x... x.o.' },
      { kit: 'kit-studio', kind: 'snare', pattern: CHUGGA },
    ],
    swing: 0.6,
  },
};

/** One thing for the band to play; `at` and `dur` in beats. */
export type BandEvent =
  | { type: 'drum'; kit: string; kind: string; at: number; vel: number }
  | { type: 'note'; sound: string; midi: number; at: number; dur: number; vel: number }
  | {
      type: 'chord';
      sound: string;
      midis: readonly number[];
      at: number;
      dur: number;
      vel: number;
      short: boolean;
      up: boolean;
    };

const LOUD: Record<string, number> = { X: 96, x: 74, o: 46 };

interface Compiled {
  melody: { start: number; dur: number; midi: number }[];
  length: number;
}
const compiled = new Map<string, Compiled>();

export function melodyOf(tune: TrainTune): Compiled {
  let c = compiled.get(tune.id);
  if (!c) {
    const part = parsePart({ hand: 'R', notes: tune.melody.notes, octave: 5 });
    c = {
      melody: part.notes.map((n) => ({ start: n.start, dur: n.dur, midi: n.midi + tune.melody.shift })),
      length: part.beats,
    };
    compiled.set(tune.id, c);
  }
  return c;
}

/** Every instrument a tune needs, to load before setting off. */
export function soundsOf(tune: TrainTune): string[] {
  return [
    ...new Set([
      tune.melody.sound,
      tune.bass.sound,
      tune.chord.sound,
      ...(tune.pad ? [tune.pad.sound] : []),
      ...tune.drums.map((d) => d.kit),
    ]),
  ];
}

const clean = (pattern: string) => pattern.replace(/\s/g, '');

export interface StepOptions {
  kind: TrackKind;
  /** Beat where the band has to be silent again (a tunnel or the mist begins). */
  until: number;
  /** Leave out everything with a pitch, so a microphone only hears the player. */
  drumsOnly?: boolean;
}

/**
 * What the band plays on one sixteenth step (counted from the first bell).
 * In a tunnel: nothing. In the mist: one long chord on beat 1 of each bar.
 */
export function bandStep(tune: TrainTune, step: number, { kind, until, drumsOnly }: StepOptions): BandEvent[] {
  if (kind === 'tunnel' || step < 0) return [];
  const out: BandEvent[] = [];
  const perBar = tune.beatsPerBar * 4;
  const inBar = step % perBar;
  const bar = Math.floor(step / perBar);
  const chord = CHORDS[tune.chords[bar % tune.chords.length]!];
  const beat = step / 4;
  const at = beat + (tune.swing && step % 4 === 2 ? tune.swing / 4 : 0);
  const fits = (dur: number) => Math.max(0.1, Math.min(dur, until - at));

  if (kind === 'mist') {
    if (inBar !== 0) return [];
    const kick = tune.drums.find((d) => d.kind === 'kick');
    if (kick) out.push({ type: 'drum', kit: kick.kit, kind: 'kick', at, vel: LOUD.x! });
    if (drumsOnly) return out;
    // Short enough to have faded well before the next bar, so it doesn't give the beat away.
    out.push({ type: 'note', sound: tune.bass.sound, midi: chord.root, at, dur: fits(1.5), vel: 80 });
    out.push({
      type: 'chord',
      sound: tune.chord.sound,
      midis: chord[tune.chord.shape],
      at,
      dur: fits(2),
      vel: tune.chord.level,
      short: false,
      up: false,
    });
    return out;
  }

  for (const d of tune.drums) {
    const vel = LOUD[clean(d.pattern)[inBar] ?? '.'];
    if (vel) out.push({ type: 'drum', kit: d.kit, kind: d.kind, at, vel });
  }
  if (drumsOnly) return out;

  const b = clean(tune.bass.pattern)[inBar];
  if (b === '1' || b === '5')
    out.push({
      type: 'note',
      sound: tune.bass.sound,
      midi: b === '1' ? chord.root : chord.fifth,
      at,
      dur: fits(tune.beatsPerBar === 3 ? 2 : 0.9),
      vel: b === '1' ? 88 : 78,
    });

  const c = clean(tune.chord.pattern)[inBar];
  if (c && c !== '.')
    out.push({
      type: 'chord',
      sound: tune.chord.sound,
      midis: chord[tune.chord.shape],
      at,
      dur: fits(c === 'X' ? 0.9 : 0.4),
      vel: tune.chord.level * (c === 'u' ? 0.75 : 1),
      short: c === 'x',
      up: c === 'u',
    });

  if (tune.pad && inBar === 0)
    for (const midi of chord.keys)
      out.push({
        type: 'note',
        sound: tune.pad.sound,
        midi,
        at,
        dur: fits(tune.beatsPerBar * 0.98),
        vel: tune.pad.level,
      });

  const { melody, length } = melodyOf(tune);
  const inTune = beat % length;
  for (const n of melody)
    if (n.start === inTune)
      out.push({
        type: 'note',
        sound: tune.melody.sound,
        midi: n.midi,
        at,
        dur: fits(n.dur * 0.92),
        vel: tune.melody.level,
      });
  return out;
}

/** A note of the bar's chord for the bell the player rings, going up with a run of steady puffs. */
export function bellNote(tune: TrainTune, beat: number, run: number): number {
  const bar = Math.floor(Math.max(0, beat) / tune.beatsPerBar);
  const notes = CHORDS[tune.chords[bar % tune.chords.length]!].keys;
  return notes[Math.max(0, run - 1) % notes.length]! + 24;
}
