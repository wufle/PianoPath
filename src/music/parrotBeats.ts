/**
 * The drum loops under Echo Parrot's battles: one style per rival, written as
 * 16-step patterns for the jam band's instruments. Layers come in as the
 * player's streak grows. Bass notes keep to the rival's key.
 */
import type { RivalId } from './parrot';

interface Line {
  sound: string;
  /** Drum lines: which drum. */
  kind?: string;
  /** Drums: X loud, x normal, o soft. Notes: 1 3 5 7 8 = steps of the key's chord, 0 = the fifth below. */
  pattern: string;
  /** Joins in at this multiplier. */
  from: 1 | 2 | 3 | 4;
  /** Chord instead of single notes. */
  chord?: readonly number[];
  /** Note length in steps. */
  long?: number;
  vel?: number;
}

export interface BattleBeat {
  root: number;
  minor: boolean;
  lines: readonly Line[];
}

const drum = (sound: string, kind: string, pattern: string, from: Line['from'] = 1): Line => ({
  sound,
  kind,
  pattern,
  from,
});

export const BEATS: Record<RivalId, BattleBeat> = {
  // Dusty boom-bap.
  crumbs: {
    root: 36,
    minor: false,
    lines: [
      drum('kit-lofi', 'kick', 'X.....x.x.X.....'),
      drum('kit-lofi', 'snare', '....X.......X..o'),
      drum('kit-lofi', 'hat', 'x.x.x.x.x.x.x.x.'),
      { sound: 'bass-upright', pattern: '1.....1...5.....', from: 1, long: 3 },
      drum('perc', 'shaker', 'o.xoo.xoo.xoo.xo', 2),
      { sound: 'wurli', chord: [55, 60, 64], pattern: '..x.......x.....', from: 3, long: 2, vel: 52 },
      drum('perc', 'cowbell', 'x...x...x...x.x.', 4),
    ],
  },
  // Seaside reggae.
  gary: {
    root: 36,
    minor: false,
    lines: [
      drum('kit-studio', 'kick', '........X.......'),
      drum('kit-studio', 'cross', '........X......o'),
      drum('kit-studio', 'hat', 'x.o.x.o.x.o.x.oo'),
      { sound: 'bass-growly', pattern: '1...1.3...5.....', from: 1, long: 3 },
      { sound: 'gtr-a', chord: [55, 60, 64], pattern: '....x.......x...', from: 1, long: 1, vel: 50 },
      drum('perc', 'bongoHi', '..x...xx..x...x.', 2),
      { sound: 'organ', chord: [60, 64, 67], pattern: '..x.x.x...x.x.x.', from: 3, long: 1, vel: 44 },
      drum('perc', 'agogoHi', 'x..x..x...x.x...', 4),
    ],
  },
  // Four on the floor.
  hoot: {
    root: 36,
    minor: false,
    lines: [
      drum('kit-machine', 'kick', 'X...X...X...X...'),
      drum('kit-machine', 'hat', '..x...x...x...x.'),
      { sound: 'bass-synth', pattern: '..1...1...1...8.', from: 1, long: 1 },
      drum('kit-machine', 'clap', '....X.......X...', 2),
      { sound: 'pad', chord: [55, 60, 64], pattern: 'x..x..x.........', from: 3, long: 2, vel: 58 },
      drum('kit-machine', 'open', '..X...X...X...X.', 4),
    ],
  },
  // Sticky-fingered funk.
  magda: {
    root: 36,
    minor: false,
    lines: [
      drum('kit-studio', 'kick', 'X.x.......x..x..'),
      drum('kit-studio', 'snare', '....X..o.o..X..o'),
      drum('kit-studio', 'hat', 'x.x.x.x.x.x.x.x.'),
      { sound: 'bass-dark', pattern: '1.1....8..1.5...', from: 1, long: 1 },
      drum('perc', 'tambourine', '....x.......x...', 2),
      { sound: 'gtr-a', chord: [58, 64, 67], pattern: '..x..x....x..x..', from: 3, long: 1, vel: 50 },
      drum('perc', 'congaHi', 'x..x..x.x..x..xx', 4),
    ],
  },
  // Mirror-ball disco.
  valentina: {
    root: 36,
    minor: false,
    lines: [
      drum('kit-studio', 'kick', 'X...X...X...X...'),
      drum('kit-studio', 'snare', '....X.......X...'),
      drum('kit-studio', 'open', '..x...x...x...x.'),
      { sound: 'bass-growly', pattern: '1.8.1.8.1.8.1.8.', from: 1, long: 1 },
      drum('perc', 'clap', '....X.......X...', 2),
      { sound: 'strings', chord: [60, 64, 67], pattern: 'x.....x.........', from: 3, long: 2, vel: 54 },
      drum('perc', 'tambourine', 'x.xxx.xxx.xxx.xx', 4),
    ],
  },
  // Half-time trap, with something under the floor.
  mortimer: {
    root: 33,
    minor: true,
    lines: [
      drum('kit-machine', 'kick', 'X.....x...X.....'),
      drum('kit-machine', 'snare', '........X.......'),
      drum('kit-machine', 'hat', 'x.x.x.x.x.x.xxxx'),
      { sound: 'bass-808', pattern: '1.....1...3.....', from: 1, long: 5 },
      drum('perc', 'woodblock', '...x......x.....', 2),
      { sound: 'choir', chord: [57, 60, 64], pattern: 'x...............', from: 3, long: 12, vel: 44 },
      drum('kit-machine', 'hat', '.o.o.o.o.o.o....', 4),
    ],
  },
  // Double-speed drums over a slow bass.
  echo: {
    root: 36,
    minor: true,
    lines: [
      drum('kit-studio', 'kick', 'X....x....X.....'),
      drum('kit-studio', 'snare', '....X..o.o..X...'),
      drum('kit-studio', 'hat', 'x.x.x.x.x.x.x.x.'),
      { sound: 'bass-synth', pattern: '1.....1.7.8.....', from: 1, long: 2 },
      drum('kit-studio', 'ride', 'x.xxx.xxx.xxx.xx', 2),
      { sound: 'gtr-crunch', chord: [48, 55, 60], pattern: 'x.......x..x....', from: 3, long: 3, vel: 54 },
      drum('perc', 'clap', '....X.......X.X.', 4),
    ],
  },
  // Just a pulse, and then more of it than you'd like.
  mirror: {
    root: 36,
    minor: false,
    lines: [
      drum('kit-machine', 'kick', 'X.......X.......'),
      drum('kit-machine', 'hat', '....x.......x...'),
      { sound: 'bass-808', pattern: '1.......1.......', from: 1, long: 6 },
      drum('kit-machine', 'snare', '....X.......X...', 2),
      drum('kit-machine', 'hat', 'x.x.o.x.x.x.o.xx', 3),
      { sound: 'choir', chord: [55, 60, 64], pattern: 'x...............', from: 4, long: 14, vel: 46 },
    ],
  },
};

export type BeatEvent =
  | { type: 'drum'; kit: string; kind: string; vel: number }
  | { type: 'notes'; sound: string; midis: readonly number[]; steps: number; vel: number };

const LOUD: Record<string, number> = { X: 100, x: 76, o: 42 };

/** What plays on one sixteenth step. `drumsOnly` leaves out everything with a pitch, for the microphone's sake. */
export function beatStep(id: RivalId, step: number, layer: number, drumsOnly = false): BeatEvent[] {
  const { root, minor, lines } = BEATS[id];
  const third = minor ? 3 : 4;
  const up: Record<string, number> = { '0': -5, '1': 0, '3': third, '5': 7, '7': 10, '8': 12 };
  const i = ((step % 16) + 16) % 16;
  const out: BeatEvent[] = [];
  for (const l of lines) {
    const c = l.pattern[i]!;
    if (c === '.' || l.from > layer) continue;
    if (l.kind) out.push({ type: 'drum', kit: l.sound, kind: l.kind, vel: LOUD[c]! });
    else if (!drumsOnly)
      out.push({
        type: 'notes',
        sound: l.sound,
        midis: l.chord ?? [root + up[c]!],
        steps: l.long ?? 1,
        vel: l.vel ?? 84,
      });
  }
  return out;
}

/** Everything a battle needs loaded. */
export const soundsFor = (id: RivalId): string[] => [...new Set(BEATS[id].lines.map((l) => l.sound))];
