/**
 * Short demo phrases for the sound check: a few bars that show off each
 * instrument the way a band would use it (strums and chops for guitars, a
 * bass line, long chords for strings, grooves and fills for drums). Plain
 * data, built per instrument, plus a little player.
 */
import type { Instrument } from './instruments';
import { getInstrument } from './instruments';
import type { JamSound, Stop } from './sound';

export interface DemoNote {
  /** Start, in beats from the beginning. */
  beat: number;
  notes: number[];
  /** Length in beats. */
  beats: number;
  velocity: number;
  strum?: 'down' | 'up';
  short?: boolean;
}

export interface DemoHit {
  beat: number;
  kind: string;
  velocity: number;
}

export interface Demo {
  tempo: number;
  notes: DemoNote[];
  hits: DemoHit[];
  /** Length in beats. */
  beats: number;
}

// C, G, A minor, F: guitar shapes, bass roots, and close chords.
const GUITAR = [
  [48, 52, 55, 60, 64],
  [43, 47, 50, 55, 59, 67],
  [45, 52, 57, 60, 64],
  [41, 48, 53, 57, 60, 65],
];
const ROOTS = [36, 43, 45, 41];
const CLOSE = [
  [60, 64, 67],
  [59, 62, 67],
  [60, 64, 69],
  [60, 65, 69],
];
const TUNE = [72, 74, 76, 79, 76, 74, 72, 69, 67, 69, 72, 74, 76, 74, 72, 72];

/** Move notes by whole octaves so they sit in an instrument's range. */
export function fit(notes: readonly number[], range: readonly [number, number]): number[] {
  const mid = (range[0] + range[1]) / 2;
  const avg = notes.reduce((s, n) => s + n, 0) / notes.length;
  const shift = 12 * Math.round((mid - avg) / 12);
  return notes.map((n) => {
    let m = n + shift;
    while (m < range[0]) m += 12;
    while (m > range[1]) m -= 12;
    return m;
  });
}

/** A drum line in the same style as the band's patterns: X loud, x normal, o soft, g ghost, . rest. */
function line(kind: string, pattern: string, bar: number, out: DemoHit[], beatsPerStep = 0.25): void {
  const VEL: Record<string, number> = { X: 118, x: 92, o: 58, g: 34 };
  [...pattern.replace(/\s+/g, '')].forEach((ch, i) => {
    if (VEL[ch]) out.push({ beat: bar * 4 + i * beatsPerStep, kind, velocity: VEL[ch]! });
  });
}

function kitDemo(inst: Instrument): Demo {
  const hits: DemoHit[] = [];
  const kit = inst.source.type === 'kit' ? inst.source : null;
  if (kit?.machine) {
    for (let b = 0; b < 4; b++) {
      line('kick', 'X... X... X... X...', b, hits);
      line('clap', '.... X... .... X...', b, hits);
      line('open', '..x. ..x. ..x. ..x.', b, hits);
      if (b >= 2) line('hat', '.o.o .o.o .o.o .o.o', b, hits);
    }
    line('crash', 'X...', 4, hits);
    line('kick', 'X...', 4, hits);
    return { tempo: 124, notes: [], hits, beats: 18 };
  }
  if (kit?.kit === 'brush') {
    for (let b = 0; b < 4; b++) {
      line('stir', 'x... .... x... ....', b, hits);
      line('ride', 'x... x.o. x... x.o.', b, hits, 0.25);
      line('pedal', '.... x... .... x...', b, hits);
      line('kick', 'o... .... o... ....', b, hits);
      if (b === 3) line('snare', '.... .... ..o. .ox.', b, hits);
    }
    line('ride', 'x...', 4, hits);
    line('crash', 'o...', 4, hits);
    return { tempo: 96, notes: [], hits, beats: 18 };
  }
  for (let b = 0; b < 4; b++) {
    line('kick', 'X... ..x. X.x. ....', b, hits);
    line(kit?.kit === 'lofi' ? 'snare' : b < 2 ? 'snare' : 'rimshot', '.... X... .... X...', b, hits);
    if (b < 3) line(b < 2 ? 'hat' : 'ride', 'x.o. x.o. x.o. x.o.', b, hits);
  }
  // A fill on the last bar, then a crash.
  hits.splice(0, hits.length, ...hits.filter((h) => !(h.beat >= 14 && h.kind !== 'kick')));
  line('snare', '.... .... x.x. ....', 3, hits);
  line('tomHi', '.... .... .... x.x.', 3, hits);
  line('tomLo', '.... .... .... .x.X', 3, hits);
  line('crash', 'X...', 4, hits);
  line('kick', 'X...', 4, hits);
  return { tempo: 100, notes: [], hits, beats: 18 };
}

function percDemo(): Demo {
  const hits: DemoHit[] = [];
  const bars: [string, string][][] = [
    [
      ['shaker', 'x.x. x.x. x.x. x.x.'],
      ['shakerUp', '.o.o .o.o .o.o .o.o'],
    ],
    [
      ['tambourine', 'o.o. x.o. o.o. x.o.'],
      ['tambourineShake', '.... .... .... ..x.'],
    ],
    [
      ['congaMute', 'x... .... x... ....'],
      ['conga', '.... ..x. .... ..x.'],
      ['congaHi', '.... x... .... x...'],
      ['congaLo', '.... .... ...x ....'],
    ],
    [
      ['bongoHi', 'x.o. x.o. x.o. x.x.'],
      ['bongoLo', '...x ...x ...x ....'],
    ],
    [
      ['cajon2', 'X... ..x. X... ....'],
      ['cajon1', '.... X... .... X...'],
      ['cajon3', '..o. .... ..o. .oo.'],
    ],
    [
      ['claves', 'x..x ..x. ..x. x...'],
      ['cowbell', 'x.x. x.x. x.x. x.x.'],
    ],
    [
      ['agogoHi', 'x... x... x.x. ....'],
      ['agogoLo', '..x. ..x. .... x...'],
      ['woodblock', '...x ...x ...x ...x'],
    ],
    [
      ['stomp', 'X... .... X... ....'],
      ['clap', '.... X... .... X...'],
      ['snap', '..x. ..x. ..x. ..x.'],
    ],
    [
      ['triangleMute', 'x.x. x.x. x.x. x...'],
      ['triangle', '.... .... .... ..x.'],
      ['guiro', 'x... .... x... ....'],
    ],
    [
      ['sleighbells', 'x.x. x.x. x.x. x.x.'],
      ['slapstick', '.... .... .... X...'],
    ],
  ];
  bars.forEach((parts, b) => parts.forEach(([kind, p]) => line(kind, p, b, hits)));
  hits.push({ beat: bars.length * 4, kind: 'whistle', velocity: 100 });
  return { tempo: 100, notes: [], hits, beats: bars.length * 4 + 4 };
}

function guitarDemo(inst: Instrument): Demo {
  const notes: DemoNote[] = [];
  const shape = (c: number) =>
    inst.id === 'gtr-drive' ? [GUITAR[c]![0]!, GUITAR[c]![0]! + 7, GUITAR[c]![0]! + 12] : GUITAR[c]!;
  // Strums: down, down-up, up, down-up.
  const strums: [number, 'down' | 'up', number][] = [
    [0, 'down', 100],
    [1, 'down', 84],
    [1.5, 'up', 64],
    [2.5, 'up', 66],
    [3, 'down', 84],
    [3.5, 'up', 64],
  ];
  for (let c = 0; c < 4; c++)
    for (const [b, strum, velocity] of strums)
      notes.push({ beat: c * 4 + b, notes: shape(c), beats: 1, velocity, strum });
  // Chops on the off-beats.
  for (let c = 0; c < 4; c++)
    for (const b of [0.5, 1.5, 2.5, 3.5])
      notes.push({
        beat: 16 + c * 2 + b / 2,
        notes: shape(c).slice(-4),
        beats: 0.25,
        velocity: 90,
        strum: 'down',
        short: true,
      });
  // Picked notes, then the last chord ringing.
  GUITAR[0]!
    .concat([64, 60, 55])
    .forEach((n, i) => notes.push({ beat: 24 + i * 0.5, notes: [n], beats: 1.5, velocity: 80 }));
  notes.push({ beat: 28, notes: shape(0), beats: 4, velocity: 108, strum: 'down' });
  return { tempo: 96, notes, hits: [], beats: 33 };
}

function bassDemo(inst: Instrument): Demo {
  const notes: DemoNote[] = [];
  const r = (c: number) => fit([ROOTS[c]!], [inst.range[0], inst.range[0] + 14])[0]!;
  for (let c = 0; c < 4; c++) {
    const root = r(c);
    notes.push({ beat: c * 4, notes: [root], beats: 1.5, velocity: 104 });
    notes.push({ beat: c * 4 + 1.5, notes: [root], beats: 0.5, velocity: 84 });
    notes.push({ beat: c * 4 + 2, notes: [root + 7], beats: 1, velocity: 92 });
    notes.push({ beat: c * 4 + 3, notes: [root + 12], beats: 0.5, velocity: 88 });
    notes.push({ beat: c * 4 + 3.5, notes: [r((c + 1) % 4) - 1], beats: 0.5, velocity: 80 });
  }
  // Short, muted notes.
  for (let i = 0; i < 8; i++)
    notes.push({ beat: 16 + i * 0.5, notes: [r(0) + (i % 4 === 3 ? 7 : 0)], beats: 0.5, velocity: 96, short: true });
  notes.push({ beat: 20, notes: [r(0)], beats: 4, velocity: 110 });
  return { tempo: 100, notes, hits: [], beats: 25 };
}

function chordDemo(inst: Instrument, held: boolean): Demo {
  const notes: DemoNote[] = [];
  const chord = (c: number) => fit(CLOSE[c]!, inst.range);
  if (held) {
    // Long chords with a low note, then one held for a long time (to hear the loop).
    for (let c = 0; c < 4; c++) {
      const top = chord(c);
      const low = fit([ROOTS[c]!], [inst.range[0], inst.range[0] + 12]);
      notes.push({
        beat: c * 4,
        notes: inst.part === 'singers' ? top : [...low, ...top],
        beats: 4,
        velocity: 80 + c * 6,
      });
    }
    notes.push({ beat: 16, notes: chord(0), beats: 8, velocity: 96 });
    return { tempo: 90, notes, hits: [], beats: 26 };
  }
  // Comping: a pushed rhythm, then a little tune on top.
  const rhythm: [number, number, number][] = [
    [0, 1.5, 96],
    [1.5, 1, 80],
    [2.5, 1.5, 88],
  ];
  for (let c = 0; c < 4; c++)
    for (const [b, len, v] of rhythm) notes.push({ beat: c * 4 + b, notes: chord(c), beats: len, velocity: v });
  const tune = fit(TUNE, [inst.range[0] + 12, inst.range[1]]);
  tune.forEach((n, i) => notes.push({ beat: 16 + i * 0.5, notes: [n], beats: 0.6, velocity: 88 }));
  notes.push({ beat: 24, notes: chord(0), beats: 3, velocity: 100 });
  return { tempo: 100, notes, hits: [], beats: 28 };
}

function shortDemo(inst: Instrument): Demo {
  const notes: DemoNote[] = [];
  for (let c = 0; c < 4; c++) {
    const top = fit(CLOSE[c]!, inst.range);
    for (const b of [0, 1, 1.5, 2.5, 3])
      notes.push({ beat: c * 4 + b, notes: top, beats: 0.4, velocity: b === 0 ? 100 : 80, short: true });
  }
  return { tempo: 100, notes, hits: [], beats: 17 };
}

function hornDemo(inst: Instrument): Demo {
  const notes: DemoNote[] = [];
  const section = inst.id === 'horns';
  const voicing = (c: number) =>
    section ? [CLOSE[c]![0]! - 5, CLOSE[c]![1]!, CLOSE[c]![2]! + 5] : fit([CLOSE[c]![2]!], inst.range);
  // Stabs on the "and"s, then a long swell, then a riff.
  for (let c = 0; c < 4; c++)
    for (const b of [0.5, 1.5, 3])
      notes.push({ beat: c * 2 + b / 2, notes: voicing(c), beats: 0.4, velocity: 104, short: true });
  notes.push({ beat: 8, notes: voicing(0), beats: 4, velocity: 70 });
  notes.push({ beat: 12, notes: voicing(3), beats: 4, velocity: 100 });
  const riff = fit([67, 69, 72, 74, 72, 69, 67, 64, 67], inst.range);
  riff.forEach((n, i) =>
    notes.push({
      beat: 16 + i * 0.5,
      notes: section ? [n - 12, n] : [n],
      beats: i === riff.length - 1 ? 2 : 0.45,
      velocity: 96,
    }),
  );
  return { tempo: 100, notes, hits: [], beats: 23 };
}

function melodyDemo(inst: Instrument): Demo {
  const notes: DemoNote[] = [];
  const tune = fit(TUNE, inst.range);
  tune.forEach((n, i) => notes.push({ beat: i * 0.5, notes: [n], beats: 0.8, velocity: 80 + (i % 4 === 0 ? 20 : 0) }));
  // Broken chords.
  for (let c = 0; c < 4; c++)
    fit(CLOSE[c]!.concat(CLOSE[c]![0]! + 12), inst.range).forEach((n, i) =>
      notes.push({ beat: 8 + c * 2 + i * 0.5, notes: [n], beats: 1, velocity: 76 }),
    );
  notes.push({ beat: 16, notes: fit(CLOSE[0]!, inst.range), beats: 3, velocity: 96 });
  return { tempo: 100, notes, hits: [], beats: 20 };
}

export function demoFor(id: string): Demo {
  const inst = getInstrument(id);
  switch (inst.part) {
    case 'drums':
      return kitDemo(inst);
    case 'perc':
      return percDemo();
    case 'bass':
      return bassDemo(inst);
    case 'guitar':
      return guitarDemo(inst);
    case 'keys':
      return chordDemo(inst, inst.id === 'organ');
    case 'strings':
      return inst.id === 'strings' || inst.id === 'pad' ? chordDemo(inst, true) : shortDemo(inst);
    case 'horns':
      return hornDemo(inst);
    case 'sparkle':
      return inst.id === 'harmonica' ? chordDemo(inst, false) : melodyDemo(inst);
    case 'singers':
      return chordDemo(inst, true);
  }
}

/** Play a demo from `start` (audio time). Returns a function that stops it. */
export function playDemo(sound: JamSound, id: string, start: number): { stop: () => void; seconds: number } {
  const demo = demoFor(id);
  const beat = 60 / demo.tempo;
  sound.setTempo(demo.tempo);
  const stops: Stop[] = [];
  const timers: number[] = [];
  // Book a bar or so at a time, so stopping is quick and the page stays light.
  const book = (from: number, to: number) => {
    for (const n of demo.notes)
      if (n.beat >= from && n.beat < to) {
        const t = start + n.beat * beat;
        stops.push(sound.chord(id, n.notes, t, n.beats * beat, n.velocity, { strum: n.strum, short: n.short }));
      }
    for (const h of demo.hits)
      if (h.beat >= from && h.beat < to) sound.drum(id, h.kind, start + h.beat * beat, h.velocity);
  };
  for (let b = 0; b < demo.beats; b += 4) {
    const lead = Math.max(0, (start + b * beat - sound.ctx.currentTime - 0.3) * 1000);
    timers.push(window.setTimeout(() => book(b, b + 4), lead));
  }
  return {
    seconds: demo.beats * beat,
    stop: () => {
      timers.forEach((t) => window.clearTimeout(t));
      const now = sound.ctx.currentTime;
      stops.forEach((s) => s(now));
    },
  };
}
