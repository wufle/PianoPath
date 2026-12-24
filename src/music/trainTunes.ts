/**
 * Runaway Train's music: a heavy little original tune for each journey, all on
 * the white keys and nearly all in A minor, so whatever white keys the player
 * presses fit. Written as data: chords (one per bar), a melody in the song text
 * format, and 16-step patterns (12 steps in three-time) for the band, played by
 * the jam band's instruments.
 */
import { parsePart } from './song';
import type { TrackKind } from './train';

type Chord = 'C' | 'F' | 'G' | 'Am' | 'Dm' | 'Em';

/** Low note, then the notes for a strummed guitar and for keys or strings. */
const CHORDS: Record<Chord, { root: number; fifth: number; guitar: number[]; keys: number[] }> = {
  C: { root: 36, fifth: 43, guitar: [48, 52, 55, 60, 64], keys: [55, 60, 64] },
  F: { root: 41, fifth: 36, guitar: [41, 48, 53, 57, 60, 65], keys: [57, 60, 65] },
  G: { root: 31, fifth: 38, guitar: [43, 47, 50, 55, 59, 67], keys: [55, 59, 62] },
  Am: { root: 33, fifth: 40, guitar: [45, 52, 57, 60, 64], keys: [57, 60, 64] },
  Em: { root: 28, fifth: 35, guitar: [40, 47, 52, 55, 59, 64], keys: [55, 59, 64] },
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
}

export const TRAIN_TUNES: Record<string, TrainTune> = {
  // A slow stomp with a horror-film organ.
  meadow: {
    id: 'meadow',
    beatsPerBar: 4,
    chords: ['Am', 'Am', 'F', 'G', 'Am', 'F', 'Em', 'Am'],
    melody: {
      sound: 'organ',
      shift: 0,
      level: 66,
      notes: 'A- E- | F/ E/ C A4- | A- C6- | B- G- | A/ A/ r/ G/ E- | F/ G/ A C6- | B G E B4 | A4---',
    },
    bass: { sound: 'bass-synth', pattern: '1... ..1. 1... 5...' },
    chord: { sound: 'gtr-crunch', shape: 'guitar', pattern: 'X... .... X... ..x.', level: 56 },
    drums: [
      { kit: 'kit-machine', kind: 'kick', pattern: 'X... ..x. X... ....' },
      { kit: 'kit-machine', kind: 'snare', pattern: '.... X... .... X...' },
      { kit: 'kit-machine', kind: 'hat', pattern: 'x.x. x.x. x.x. x.x.' },
    ],
  },
  // Chugging metal, running on all fours.
  hills: {
    id: 'hills',
    beatsPerBar: 4,
    chords: ['Am', 'G', 'F', 'G', 'Am', 'G', 'F', 'Em'],
    melody: {
      sound: 'gtr-drive',
      shift: -12,
      level: 72,
      notes:
        'A/ A/ C6 A/ G/ E | G/ G/ B G- | F/ F/ A C6/ B/ A | G--- | A/ A/ C6 D6/ C6/ A | G/ A/ B D6- | C6/ A/ F A- | B- E-',
    },
    bass: { sound: 'bass-dark', pattern: '1.1. 1.1. 1.1. 1.5.' },
    chord: { sound: 'gtr-crunch', shape: 'guitar', pattern: 'x.x. x.x. x.x. x.x.', level: 54 },
    drums: [
      { kit: 'kit-studio', kind: 'kick', pattern: 'X... ..x. X.x. ....' },
      { kit: 'kit-studio', kind: 'snare', pattern: '.... X... .... X...' },
      { kit: 'kit-studio', kind: 'hat', pattern: 'x.x. x.x. x.x. x.x.' },
    ],
  },
  // Doom: very slow, very low.
  snow: {
    id: 'snow',
    beatsPerBar: 4,
    chords: ['Am', 'F', 'Em', 'G', 'Am', 'F', 'Em', 'Am'],
    melody: {
      sound: 'trombone',
      shift: -24,
      level: 78,
      notes: 'A- E- | F- C6- | B- G- | D--- | A/ B/ C6 D6- | C6 A F- | E- B- | A---',
    },
    bass: { sound: 'bass-808', pattern: '1... .... ..1. ....' },
    chord: { sound: 'gtr-crunch', shape: 'guitar', pattern: 'X... .... .... ....', level: 56 },
    pad: { sound: 'choir', level: 44 },
    drums: [
      { kit: 'kit-machine', kind: 'kick', pattern: 'X... .... ..X. ....' },
      { kit: 'kit-machine', kind: 'snare', pattern: '.... .... X... ....' },
      { kit: 'kit-machine', kind: 'hat', pattern: 'x.x. x.x. x.x. xxxx' },
      { kit: 'perc', kind: 'sleighbells', pattern: 'o... o... o... o...' },
    ],
  },
  // A sea shanty that has been to the bottom and back.
  harbour: {
    id: 'harbour',
    beatsPerBar: 4,
    chords: ['Am', 'G', 'Am', 'Em', 'Am', 'G', 'F', 'Am'],
    melody: {
      sound: 'horns',
      shift: -12,
      level: 76,
      notes:
        'E/ A/ A A/ B/ C6 | B/ G/ G- D | C6/ B/ A E/ G/ A | B--- | E/ A/ A A/ B/ C6 | D6/ B/ G- B | A/ G/ F A- | A---',
    },
    bass: { sound: 'bass-growly', pattern: '1... ..1. 5... 1...' },
    chord: { sound: 'gtr-crunch', shape: 'guitar', pattern: 'X... .... X... ..x.', level: 54 },
    pad: { sound: 'strings', level: 42 },
    drums: [
      { kit: 'kit-studio', kind: 'kick', pattern: 'X... ..x. X... ....' },
      { kit: 'kit-studio', kind: 'snare', pattern: '.... X... .... X..o' },
      { kit: 'kit-studio', kind: 'hat', pattern: 'x.x. x.x. x.x. x.x.' },
    ],
  },
  // A ballroom where nobody has a reflection.
  waltz: {
    id: 'waltz',
    beatsPerBar: 3,
    chords: ['Am', 'Am', 'Dm', 'Dm', 'Em', 'Em', 'Am', 'Am', 'F', 'F', 'G', 'G', 'Em', 'Em', 'Am', 'Am'],
    melody: {
      sound: 'organ',
      shift: 0,
      level: 68,
      notes:
        'A4 C E | A-- | F D A4 | D-- | E G B | B-- | A E C | A4-- | F A C6 | C6- A | G B G | D-- | E G B | B- G | A E C | A4--',
    },
    bass: { sound: 'bass-dark', pattern: '1... .... ....' },
    chord: { sound: 'piano', shape: 'keys', pattern: '.... x... x...', level: 62 },
    pad: { sound: 'strings', level: 52 },
    drums: [
      { kit: 'kit-studio', kind: 'kick', pattern: 'X... .... ....' },
      { kit: 'kit-studio', kind: 'snare', pattern: '.... o... o...' },
      { kit: 'kit-studio', kind: 'hat', pattern: 'x... x... x.x.' },
    ],
  },
  // Voices with nobody singing.
  mist: {
    id: 'mist',
    beatsPerBar: 4,
    chords: ['Am', 'F', 'Dm', 'Em', 'Am', 'F', 'Em', 'Am'],
    melody: {
      sound: 'choir',
      shift: -12,
      level: 74,
      notes: 'E- C- | F- A- | D- F- | E--- | A- C6- | C6- A- | B- G- | A---',
    },
    bass: { sound: 'bass-synth', pattern: '1... .... ..1. 5...' },
    chord: { sound: 'rhodes', shape: 'keys', pattern: 'X... ..x. .... x...', level: 56 },
    pad: { sound: 'strings', level: 42 },
    drums: [
      { kit: 'kit-machine', kind: 'kick', pattern: 'X... .... ..x. ....' },
      { kit: 'kit-machine', kind: 'snare', pattern: '.... x... .... x...' },
      { kit: 'kit-machine', kind: 'hat', pattern: 'x.o. x.o. x.o. x.oo' },
    ],
  },
  // A western where the desert wins.
  canyon: {
    id: 'canyon',
    beatsPerBar: 4,
    chords: ['Am', 'G', 'F', 'Em', 'Am', 'G', 'F', 'Am'],
    melody: {
      sound: 'gtr-drive',
      shift: -12,
      level: 72,
      notes: 'A- E- | G/ A/ G D- | F/ G/ A C6/ A/ F | E--- | A/ A/ C6 D6- | D6/ C6/ B G- | A/ G/ F C6- | A---',
    },
    bass: { sound: 'bass-growly', pattern: '1.1. 1.1. 5.1. 1.1.' },
    chord: { sound: 'gtr-crunch', shape: 'guitar', pattern: 'x.x. x.xx x.x. x.xx', level: 50 },
    drums: [
      { kit: 'kit-studio', kind: 'kick', pattern: 'X... x... X... x.x.' },
      { kit: 'kit-studio', kind: 'snare', pattern: '.... X... .... X...' },
      { kit: 'perc', kind: 'shaker', pattern: 'x.xx x.xx x.xx x.xx' },
    ],
  },
  // Neon, rain and a synth bass that won't sit down.
  night: {
    id: 'night',
    beatsPerBar: 4,
    chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'Em', 'Am'],
    melody: {
      sound: 'organ',
      shift: 0,
      level: 68,
      notes:
        'E/ A/ r/ C6/ B A | F/ A/ r/ C6/ A F | E/ G/ r/ C6/ G E | D--- | E/ A/ r/ C6/ B A | F/ A/ r/ C6/ B A | G/ E/ B- G | A---',
    },
    bass: { sound: 'bass-synth', pattern: '1.1. 1.1. 1.1. 1.5.' },
    chord: { sound: 'gtr-crunch', shape: 'guitar', pattern: 'X... .... .... ....', level: 52 },
    pad: { sound: 'pad', level: 50 },
    drums: [
      { kit: 'kit-machine', kind: 'kick', pattern: 'X... X... X... X...' },
      { kit: 'kit-machine', kind: 'snare', pattern: '.... X... .... X...' },
      { kit: 'kit-machine', kind: 'hat', pattern: '..x. ..x. ..x. ..xx' },
    ],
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
 * What the band plays on one sixteenth step (counted from the first ring).
 * In a tunnel: nothing. In the mist: one long chord on beat 1 of each bar.
 */
export function bandStep(tune: TrainTune, step: number, { kind, until, drumsOnly }: StepOptions): BandEvent[] {
  if (kind === 'tunnel' || step < 0) return [];
  const out: BandEvent[] = [];
  const perBar = tune.beatsPerBar * 4;
  const inBar = step % perBar;
  const bar = Math.floor(step / perBar);
  const chord = CHORDS[tune.chords[bar % tune.chords.length]!];
  const at = step / 4;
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
  const inTune = at % length;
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

/** A note of the bar's chord for the ring the player lights, going up with a run of hits. */
export function ringNote(tune: TrainTune, beat: number, run: number): number {
  const bar = Math.floor(Math.max(0, beat) / tune.beatsPerBar);
  const notes = CHORDS[tune.chords[bar % tune.chords.length]!].keys;
  return notes[Math.max(0, run - 1) % notes.length]! + 24;
}
