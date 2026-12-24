/**
 * The bad places Runaway Train goes through: one look per journey, drawn in layers that
 * slide past at different speeds. Everything is placed from a random number
 * made out of its position, so the same journey always looks the same and
 * nothing has to be remembered between frames.
 */
import type { TrainScene } from '../music/train';

type Ctx = CanvasRenderingContext2D;
/** Draws something standing at (0, 0), about `s` pixels tall. `r` is its own random number, 0–1. */
type Painter = (c: Ctx, s: number, r: number, time: number) => void;

/** A random number, 0–1, that is always the same for the same place. */
export function rnd(i: number, salt = 0): number {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const pick = <T>(list: readonly T[], r: number): T => list[Math.min(list.length - 1, Math.floor(r * list.length))]!;

/* ---------------- Shapes ---------------- */

export function blob(c: Ctx, x: number, y: number, rx: number, ry = rx): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

export function box(c: Ctx, x: number, y: number, w: number, h: number, r = 0): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

export function poly(c: Ctx, ...points: number[]): void {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
  c.closePath();
  c.fill();
}

/* ---------------- Things along the line ---------------- */

const EYES = '#FFE14D';

/** A bare, clawing tree. */
const deadTree =
  (colour: string): Painter =>
  (c, s, r, time) => {
    c.strokeStyle = colour;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const lean = (r - 0.5) * 0.24;
    const limb = (x: number, y: number, a: number, len: number, wide: number, deep: number, seed: number) => {
      const sway = Math.sin(time * 0.8 + seed) * 0.02 * (3 - deep);
      const ex = x + Math.sin(a + sway) * len;
      const ey = y - Math.cos(a + sway) * len;
      const kink = (rnd(seed, 6) - 0.5) * len * 0.5;
      c.lineWidth = wide * s;
      c.beginPath();
      c.moveTo(x * s, y * s);
      c.quadraticCurveTo(((x + ex) / 2 + kink) * s, ((y + ey) / 2) * s, ex * s, ey * s);
      c.stroke();
      if (deep === 0) return;
      for (const [i, turn] of [-0.7, 0.15, 0.75].entries())
        limb(ex, ey, a + turn + (rnd(seed + i, 7) - 0.5) * 0.5, len * 0.62, wide * 0.55, deep - 1, seed * 3 + i + 1);
    };
    limb(0, 0, lean, 0.4, 0.085, 2, Math.floor(r * 900) + 1);
  };

const spookyPine =
  (dark: string, light: string, snow?: string): Painter =>
  (c, s, r) => {
    const w = 0.2 + r * 0.07;
    c.fillStyle = dark;
    box(c, -s * 0.025, -s * 0.2, s * 0.05, s * 0.2);
    for (let i = 0; i < 4; i++) {
      const y = -s * (0.12 + i * 0.19);
      const half = s * w * (1 - i * 0.2);
      c.fillStyle = dark;
      // Ragged branches that droop at the ends.
      poly(c, -half, y + s * 0.05, -half * 0.5, y, 0, y + s * 0.03, half * 0.5, y, half, y + s * 0.05, 0, y - s * 0.34);
      c.fillStyle = snow ?? light;
      if (snow) poly(c, -half * 0.55, y - s * 0.1, 0, y - s * 0.06, half * 0.3, y - s * 0.16, 0, y - s * 0.34);
      else poly(c, 0, y - s * 0.34, half * 0.2, y - s * 0.2, half * 0.85, y + s * 0.03, half * 0.35, y - s * 0.04);
    }
  };

/** Something is watching from in here. */
const eyeBush =
  (colour: string, eyes = EYES): Painter =>
  (c, s, r, time) => {
    c.fillStyle = colour;
    for (let i = -4; i <= 4; i++) {
      const x = i * s * 0.1;
      const tall = s * (0.3 + rnd(i + 9, Math.floor(r * 77)) * 0.28) * (1 - Math.abs(i) * 0.1);
      poly(c, x - s * 0.13, 0, x + s * 0.13, 0, x + s * 0.05 * i * 0.4, -tall);
    }
    if (r < 0.35 || Math.sin(time * 1.3 + r * 50) > 0.9) return;
    c.fillStyle = eyes;
    for (const x of [-0.07, 0.07]) {
      c.beginPath();
      c.ellipse(s * x, -s * 0.2, s * 0.045, s * 0.022, x > 0 ? -0.35 : 0.35, 0, Math.PI * 2);
      c.fill();
    }
  };

const NAMES = ['R.I.P.', 'OOPS', 'TOO LATE', 'RUSHED', 'MISSED 1', 'BRB'];
const tombstone: Painter = (c, s, r) => {
  c.save();
  c.rotate((r - 0.5) * 0.24);
  const cross = r > 0.72;
  c.fillStyle = '#1D1936';
  if (cross) {
    box(c, -s * 0.06, -s * 0.85, s * 0.17, s * 0.87);
    box(c, -s * 0.24, -s * 0.64, s * 0.53, s * 0.15);
    c.fillStyle = '#756E9C';
    box(c, -s * 0.09, -s * 0.85, s * 0.15, s * 0.87);
    box(c, -s * 0.27, -s * 0.64, s * 0.5, s * 0.14);
  } else {
    const slab = (dx: number) => {
      c.beginPath();
      c.moveTo(-s * 0.27 + dx, s * 0.04);
      c.lineTo(-s * 0.27 + dx, -s * 0.44);
      c.arc(dx, -s * 0.44, s * 0.27, Math.PI, 0);
      c.lineTo(s * 0.27 + dx, s * 0.04);
      c.fill();
    };
    slab(s * 0.06);
    c.fillStyle = '#756E9C';
    slab(0);
    c.fillStyle = '#2A2347';
    c.font = `800 ${s * 0.105}px 'Bricolage Grotesque', system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(pick(NAMES, r / 0.72), 0, -s * 0.42);
    c.fillRect(-s * 0.15, -s * 0.3, s * 0.3, s * 0.025);
    c.fillRect(-s * 0.11, -s * 0.23, s * 0.22, s * 0.025);
  }
  c.restore();
  c.fillStyle = '#231C40';
  blob(c, 0, s * 0.02, s * 0.42, s * 0.07);
};

/** A hand coming up out of the ground, waving at the train. */
const graveHand: Painter = (c, s, r, time) => {
  c.fillStyle = '#1C1633';
  blob(c, 0, 0, s * 0.3, s * 0.09);
  c.save();
  c.rotate(Math.sin(time * 3 + r * 9) * 0.2);
  c.fillStyle = '#8DBF6A';
  box(c, -s * 0.07, -s * 0.42, s * 0.14, s * 0.42, s * 0.03);
  box(c, -s * 0.11, -s * 0.56, s * 0.22, s * 0.18, s * 0.05);
  for (const [i, x] of [-0.1, -0.035, 0.03, 0.095].entries()) {
    c.save();
    c.translate(s * x, -s * 0.54);
    c.rotate((i - 1.5) * 0.16 + Math.sin(time * 6 + i) * 0.08);
    box(c, -s * 0.024, -s * 0.17, s * 0.048, s * 0.19, s * 0.02);
    c.restore();
  }
  c.fillStyle = '#4A3B6E';
  box(c, -s * 0.095, -s * 0.2, s * 0.19, s * 0.2, s * 0.02);
  c.restore();
};

const pumpkin: Painter = (c, s, r, time) => {
  const k = s * 0.75;
  c.fillStyle = '#B8480F';
  blob(c, -k * 0.2, -k * 0.27, k * 0.22, k * 0.27);
  blob(c, k * 0.2, -k * 0.27, k * 0.22, k * 0.27);
  c.fillStyle = '#E0641C';
  blob(c, 0, -k * 0.28, k * 0.24, k * 0.29);
  c.fillStyle = '#3F5A32';
  box(c, -k * 0.03, -k * 0.68, k * 0.08, k * 0.14, k * 0.02);
  const glow = 0.75 + 0.25 * Math.sin(time * 9 + r * 40) * Math.sin(time * 5.3);
  c.fillStyle = `rgba(255, 224, 90, ${glow})`;
  poly(c, -k * 0.24, -k * 0.42, -k * 0.05, -k * 0.31, -k * 0.21, -k * 0.27);
  poly(c, k * 0.24, -k * 0.42, k * 0.05, -k * 0.31, k * 0.21, -k * 0.27);
  poly(
    c,
    ...[-k * 0.28, -k * 0.19, -k * 0.16, -k * 0.14, -k * 0.1, -k * 0.2, 0, -k * 0.13, k * 0.1, -k * 0.2],
    ...[k * 0.16, -k * 0.14, k * 0.28, -k * 0.19, k * 0.14, -k * 0.05, 0, -k * 0.02, -k * 0.14, -k * 0.05],
  );
};

const railings =
  (colour: string): Painter =>
  (c, s) => {
    c.fillStyle = colour;
    box(c, -s * 0.85, -s * 0.42, s * 1.7, s * 0.035);
    box(c, -s * 0.85, -s * 0.12, s * 1.7, s * 0.035);
    for (let i = -6; i <= 6; i++) {
      const x = i * s * 0.13;
      box(c, x - s * 0.013, -s * 0.5, s * 0.026, s * 0.5);
      poly(c, x - s * 0.035, -s * 0.49, x + s * 0.035, -s * 0.49, x, -s * 0.6);
    }
  };

const crypt: Painter = (c, s, _r, time) => {
  c.fillStyle = '#352B57';
  box(c, -s * 0.42, -s * 0.5, s * 0.84, s * 0.5);
  c.fillStyle = '#483C70';
  poly(c, -s * 0.52, -s * 0.48, s * 0.52, -s * 0.48, 0, -s * 0.8);
  for (const x of [-0.4, -0.23, 0.15, 0.32]) box(c, s * x, -s * 0.48, s * 0.08, s * 0.48);
  c.fillStyle = '#120D24';
  box(c, -s * 0.12, -s * 0.36, s * 0.24, s * 0.36, s * 0.1);
  c.fillStyle = `rgba(150, 255, 110, ${0.35 + 0.25 * Math.sin(time * 2.2)})`;
  box(c, -s * 0.08, -s * 0.31, s * 0.16, s * 0.31, s * 0.07);
};

const shard =
  (light: string, mid: string, dark: string): Painter =>
  (c, s, r) => {
    for (const [x, tall, wide] of [
      [-0.24, 0.45 + r * 0.2, 0.13],
      [0.25, 0.4, 0.12],
      [0.02, 0.8, 0.17],
    ] as const) {
      const tip = s * (x + (x < 0 ? -0.1 : 0.09));
      c.fillStyle = mid;
      poly(c, s * (x - wide), 0, s * (x + wide), 0, tip, -s * tall);
      c.fillStyle = dark;
      poly(c, s * (x + wide * 0.15), 0, s * (x + wide), 0, tip, -s * tall);
      c.fillStyle = light;
      poly(c, s * (x - wide), 0, s * (x - wide * 0.55), 0, tip, -s * tall);
    }
  };

/** A snowman running for its life. */
const scaredSnowman: Painter = (c, s, r, time) => {
  c.translate(0, -Math.abs(Math.sin(time * 7 + r * 9)) * s * 0.08);
  c.rotate(0.1);
  c.fillStyle = '#C9DCF5';
  blob(c, 0, -s * 0.24, s * 0.23);
  blob(c, s * 0.03, -s * 0.56, s * 0.16);
  c.fillStyle = '#FFFFFF';
  blob(c, -s * 0.04, -s * 0.27, s * 0.17);
  blob(c, 0, -s * 0.59, s * 0.115);
  c.strokeStyle = '#4A3550';
  c.lineWidth = s * 0.03;
  c.lineCap = 'round';
  c.beginPath();
  for (const side of [-1, 1]) {
    const wave = Math.sin(time * 14 + side) * 0.06;
    c.moveTo(s * 0.18 * side, -s * 0.36);
    c.lineTo(s * 0.36 * side, -s * (0.62 + wave));
    c.lineTo(s * 0.42 * side, -s * (0.74 + wave));
  }
  c.stroke();
  c.fillStyle = '#141B3C';
  blob(c, s * 0.0, -s * 0.61, s * 0.024);
  blob(c, s * 0.1, -s * 0.61, s * 0.024);
  blob(c, s * 0.06, -s * 0.5, s * 0.035, s * 0.05);
  c.fillStyle = '#FF8A3D';
  poly(c, s * 0.05, -s * 0.58, s * 0.05, -s * 0.54, s * 0.2, -s * 0.555);
};

const warning =
  (text: string, colour: string, ink = '#14122B'): Painter =>
  (c, s, r) => {
    c.rotate((r - 0.5) * 0.2);
    c.fillStyle = '#2B2440';
    box(c, -s * 0.03, -s * 0.6, s * 0.06, s * 0.6);
    c.fillStyle = colour;
    box(c, -s * 0.42, -s * 0.82, s * 0.84, s * 0.32, s * 0.03);
    c.fillStyle = ink;
    c.font = `800 ${s * 0.13}px 'Bricolage Grotesque', system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 0, -s * 0.65, s * 0.76);
  };

const shipwreck: Painter = (c, s, r, time) => {
  c.translate(0, Math.sin(time * 0.7 + r * 9) * s * 0.02);
  c.rotate(-0.22 + r * 0.1);
  c.fillStyle = '#152029';
  poly(c, -s * 0.6, -s * 0.24, s * 0.55, -s * 0.3, s * 0.4, s * 0.1, -s * 0.45, s * 0.1);
  c.strokeStyle = '#1F2E38';
  c.lineWidth = s * 0.04;
  c.beginPath();
  c.moveTo(-s * 0.2, -s * 0.2);
  c.lineTo(-s * 0.24, -s * 0.95);
  c.moveTo(s * 0.22, -s * 0.25);
  c.lineTo(s * 0.26, -s * 0.72);
  c.moveTo(-s * 0.46, -s * 0.72);
  c.lineTo(s * 0.04, -s * 0.7);
  c.stroke();
  // What is left of the sails.
  c.fillStyle = 'rgba(150, 190, 175, 0.55)';
  poly(c, -s * 0.44, -s * 0.71, s * 0.02, -s * 0.69, -s * 0.04, -s * 0.44, -s * 0.14, -s * 0.52, -s * 0.22, -s * 0.38);
  c.fillStyle = `rgba(120, 255, 190, ${0.5 + 0.3 * Math.sin(time * 3 + r * 8)})`;
  for (const x of [-0.3, -0.05, 0.2]) blob(c, s * x, -s * 0.12, s * 0.035);
};

const deadLight: Painter = (c, s, _r, time) => {
  c.fillStyle = '#17242C';
  blob(c, 0, 0, s * 0.42, s * 0.1);
  poly(c, -s * 0.12, 0, s * 0.12, 0, s * 0.08, -s * 0.74, -s * 0.08, -s * 0.74);
  c.fillStyle = '#26404A';
  poly(c, -s * 0.12, 0, -s * 0.02, 0, -s * 0.02, -s * 0.74, -s * 0.08, -s * 0.74);
  const turn = Math.sin(time * 0.8);
  c.fillStyle = `rgba(150, 255, 200, ${0.12 + 0.1 * Math.abs(turn)})`;
  poly(c, 0, -s * 0.81, s * 2.2 * turn, -s * 1.15, s * 2.2 * turn, -s * 0.55);
  c.fillStyle = '#B8FFDC';
  box(c, -s * 0.05, -s * 0.87, s * 0.1, s * 0.13);
  c.fillStyle = '#17242C';
  box(c, -s * 0.1, -s * 0.76, s * 0.2, s * 0.03);
  poly(c, -s * 0.09, -s * 0.86, s * 0.09, -s * 0.86, 0, -s);
};

/** One lazy arm of something much bigger. */
const tentacle: Painter = (c, s, r, time) => {
  c.lineCap = 'round';
  const curl = Math.sin(time * 1.1 + r * 20);
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const a = t * t * (2.6 + curl * 0.8);
    const x = Math.sin(a) * s * 0.42 * t;
    const y = -s * 0.95 * t + (1 - Math.cos(a)) * s * 0.2;
    c.fillStyle = i % 2 ? '#7B2F63' : '#8D3A70';
    blob(c, x, y, s * 0.105 * (1 - t * 0.75));
    if (i % 2) continue;
    c.fillStyle = '#E58FB4';
    blob(c, x - s * 0.05 * (1 - t), y, s * 0.028 * (1 - t * 0.6));
  }
};

const spire: Painter = (c, s, r, time) => {
  const w = s * (0.18 + r * 0.1);
  c.fillStyle = '#1C0715';
  box(c, -w / 2, -s * 0.68, w, s * 0.68);
  poly(c, -w * 0.72, -s * 0.66, w * 0.72, -s * 0.66, 0, -s);
  for (const x of [-0.5, -0.17, 0.17]) box(c, w * x, -s * 0.7, w * 0.2, s * 0.05);
  c.fillStyle = `rgba(255, 190, 90, ${0.7 + 0.2 * Math.sin(time * 4 + r * 30)})`;
  box(c, -w * 0.12, -s * 0.56, w * 0.24, s * 0.12, w * 0.12);
};

const gargoyle: Painter = (c, s, r, time) => {
  c.scale(r > 0.5 ? 1 : -1, 1);
  c.fillStyle = '#3A1428';
  box(c, -s * 0.2, -s * 0.34, s * 0.4, s * 0.34, s * 0.02);
  c.fillStyle = '#4E1F38';
  box(c, -s * 0.25, -s * 0.4, s * 0.5, s * 0.08, s * 0.02);
  c.fillStyle = '#6B3550';
  poly(c, -s * 0.05, -s * 0.62, -s * 0.42, -s * 0.95, -s * 0.36, -s * 0.66, -s * 0.24, -s * 0.6, -s * 0.18, -s * 0.44);
  blob(c, 0, -s * 0.54, s * 0.14, s * 0.17);
  blob(c, s * 0.1, -s * 0.76, s * 0.11);
  poly(c, s * 0.0, -s * 0.8, s * 0.06, -s * 0.84, s * 0.0, -s * 0.98);
  poly(c, s * 0.12, -s * 0.84, s * 0.19, -s * 0.8, s * 0.2, -s * 0.98);
  c.fillStyle = `rgba(255, 70, 60, ${0.6 + 0.4 * Math.sin(time * 2 + r * 12)})`;
  blob(c, s * 0.14, -s * 0.78, s * 0.026);
};

const coffin: Painter = (c, s, r, time) => {
  c.rotate((r - 0.5) * 0.3);
  c.fillStyle = '#2B0F1E';
  poly(
    c,
    -s * 0.14,
    0,
    s * 0.14,
    0,
    s * 0.24,
    -s * 0.56,
    s * 0.12,
    -s * 0.8,
    -s * 0.12,
    -s * 0.8,
    -s * 0.24,
    -s * 0.56,
  );
  // The lid is not quite shut.
  const open = Math.max(0, Math.sin(time * 0.9 + r * 30)) * s * 0.07;
  c.fillStyle = '#FF5A5A';
  if (open > s * 0.03) for (const x of [-0.17, -0.12]) blob(c, s * x, -s * 0.55, s * 0.02);
  c.translate(open, 0);
  c.fillStyle = '#6A2340';
  poly(
    c,
    -s * 0.12,
    -s * 0.02,
    s * 0.12,
    -s * 0.02,
    s * 0.2,
    -s * 0.55,
    s * 0.1,
    -s * 0.77,
    -s * 0.1,
    -s * 0.77,
    -s * 0.2,
    -s * 0.55,
  );
  c.fillStyle = '#D9A441';
  box(c, -s * 0.02, -s * 0.66, s * 0.04, s * 0.32);
  box(c, -s * 0.08, -s * 0.58, s * 0.16, s * 0.04);
};

/** A small ghost that has nowhere to be. */
const wisp: Painter = (c, s, r, time) => {
  c.translate(Math.sin(time * 0.6 + r * 20) * s * 0.2, -s * 0.25 + Math.sin(time * 1.3 + r * 9) * s * 0.08);
  c.globalAlpha *= 0.62;
  c.fillStyle = '#C8FFE9';
  c.beginPath();
  c.moveTo(-s * 0.2, 0);
  c.lineTo(-s * 0.2, -s * 0.36);
  c.arc(0, -s * 0.36, s * 0.2, Math.PI, 0);
  c.lineTo(s * 0.2, 0);
  for (let i = 0; i < 4; i++)
    c.quadraticCurveTo(
      s * (0.15 - i * 0.1),
      (i % 2 ? 0.08 : -0.1) * s + Math.sin(time * 5 + i) * s * 0.02,
      s * (0.1 - i * 0.1),
      0,
    );
  c.fill();
  c.fillStyle = '#12312B';
  blob(c, -s * 0.06, -s * 0.38, s * 0.035, s * 0.055);
  blob(c, s * 0.08, -s * 0.38, s * 0.035, s * 0.055);
  blob(c, s * 0.01, -s * 0.26, s * 0.035, s * 0.05);
};

const deadSignal: Painter = (c, s, r, time) => {
  c.fillStyle = '#1B2A2B';
  box(c, -s * 0.025, -s * 0.8, s * 0.05, s * 0.8);
  box(c, -s * 0.09, -s, s * 0.18, s * 0.34, s * 0.05);
  const on = Math.sin(time * 2 + r * 20) > 0;
  c.fillStyle = on ? '#FF4545' : '#4C2024';
  blob(c, 0, -s * 0.91, s * 0.055);
  c.fillStyle = on ? '#16382C' : '#5BFFB0';
  blob(c, 0, -s * 0.76, s * 0.055);
};

const ribs: Painter = (c, s, r) => {
  c.strokeStyle = '#E8D3B4';
  c.lineCap = 'round';
  c.lineWidth = s * 0.055;
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * s * 0.24;
    const tall = s * (0.75 - Math.abs(i - 1.8) * 0.13) * (0.85 + r * 0.2);
    c.moveTo(x - s * 0.1, s * 0.03);
    c.quadraticCurveTo(x - s * 0.22, -tall * 0.75, x + s * 0.12, -tall);
  }
  c.stroke();
  c.strokeStyle = 'rgba(90, 30, 50, 0.35)';
  c.lineWidth = s * 0.02;
  c.stroke();
};

const skull: Painter = (c, s, r) => {
  c.scale(r > 0.5 ? 0.8 : -0.8, 0.8);
  c.rotate(0.15);
  c.strokeStyle = '#D9BE9A';
  c.lineWidth = s * 0.07;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-s * 0.16, -s * 0.42);
  c.quadraticCurveTo(-s * 0.46, -s * 0.44, -s * 0.44, -s * 0.72);
  c.moveTo(s * 0.12, -s * 0.44);
  c.quadraticCurveTo(s * 0.4, -s * 0.5, s * 0.34, -s * 0.76);
  c.stroke();
  c.fillStyle = '#F0DDBF';
  poly(
    c,
    -s * 0.22,
    -s * 0.5,
    s * 0.18,
    -s * 0.52,
    s * 0.14,
    -s * 0.24,
    s * 0.08,
    0,
    -s * 0.1,
    0,
    -s * 0.18,
    -s * 0.24,
  );
  c.fillStyle = '#3B1530';
  blob(c, -s * 0.11, -s * 0.34, s * 0.055, s * 0.065);
  blob(c, s * 0.08, -s * 0.35, s * 0.055, s * 0.065);
  poly(c, -s * 0.05, -s * 0.05, -s * 0.02, -s * 0.13, 0, -s * 0.05);
  poly(c, s * 0.01, -s * 0.05, s * 0.03, -s * 0.13, s * 0.06, -s * 0.05);
};

const blackCactus: Painter = (c, s, r) => {
  c.strokeStyle = r > 0.5 ? '#2E1A3C' : '#3B2147';
  c.lineCap = c.lineJoin = 'round';
  c.lineWidth = s * 0.15;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, -s * 0.82);
  c.stroke();
  c.lineWidth = s * 0.1;
  c.beginPath();
  c.moveTo(0, -s * 0.32);
  c.lineTo(-s * 0.23, -s * 0.32);
  c.lineTo(-s * 0.23, -s * (0.52 + r * 0.12));
  c.moveTo(0, -s * 0.44);
  c.lineTo(s * 0.22, -s * 0.44);
  c.lineTo(s * 0.22, -s * 0.7);
  c.stroke();
  c.strokeStyle = 'rgba(255, 150, 80, 0.55)';
  c.lineWidth = s * 0.02;
  c.beginPath();
  c.moveTo(s * 0.055, -s * 0.1);
  c.lineTo(s * 0.055, -s * 0.84);
  c.stroke();
};

const boulder =
  (light: string, dark: string): Painter =>
  (c, s, r) => {
    c.fillStyle = dark;
    poly(c, -s * 0.4, 0, -s * 0.3, -s * (0.2 + r * 0.14), s * 0.02, -s * 0.38, s * 0.32, -s * 0.2, s * 0.42, 0);
    c.fillStyle = light;
    poly(c, -s * 0.3, -s * (0.2 + r * 0.14), s * 0.02, -s * 0.38, s * 0.08, -s * 0.14, -s * 0.14, -s * 0.08);
  };

const NEON = ['#FF3DA5', '#29E7FF', '#B6FF3C', '#FFB52E', '#A96BFF'] as const;

const tower: Painter = (c, s, r, time) => {
  const w = s * (0.3 + rnd(Math.floor(r * 991), 1) * 0.25);
  const h = s * (0.55 + r * 0.45);
  c.fillStyle = pick(['#0D0F26', '#121330', '#0A0B1E'], r);
  box(c, -w / 2, -h, w, h);
  if (r > 0.6) box(c, -w * 0.04, -h - s * 0.2, w * 0.08, s * 0.2);
  const neon = pick(NEON, rnd(Math.floor(r * 997), 9));
  c.fillStyle = neon;
  if (r > 0.5) box(c, -w / 2, -h, w * 0.05, h);
  if (r > 0.6 && Math.sin(time * 2 + r * 40) > 0) blob(c, 0, -h - s * 0.2, s * 0.02);
  const rows = Math.floor(h / (s * 0.12));
  for (let x = 0; x < 3; x++)
    for (let y = 0; y < rows; y++) {
      const q = rnd(x * 31 + y * 7, r * 4096);
      if (q < 0.55) continue;
      c.fillStyle = q > 0.9 ? neon : 'rgba(255, 214, 130, 0.75)';
      box(c, -w / 2 + w * (0.14 + x * 0.28), -h + s * (0.05 + y * 0.12), w * 0.16, s * 0.05);
    }
};

const SIGNS = ['NOODLES', 'RUN', 'OPEN 25H', 'BASS', 'NO EXIT', 'LOUD'];
const neonSign: Painter = (c, s, r, time) => {
  const neon = pick(NEON, rnd(Math.floor(r * 995), 3));
  c.fillStyle = '#0C0D20';
  box(c, -s * 0.03, -s * 0.5, s * 0.06, s * 0.5);
  box(c, -s * 0.46, -s * 0.92, s * 0.92, s * 0.44, s * 0.05);
  // One of them always flickers.
  c.globalAlpha = r > 0.6 && Math.sin(time * 13 + r * 40) * Math.sin(time * 3.1) > 0.55 ? 0.35 : 1;
  c.strokeStyle = c.fillStyle = neon;
  c.lineWidth = s * 0.025;
  c.beginPath();
  c.roundRect(-s * 0.41, -s * 0.87, s * 0.82, s * 0.34, s * 0.04);
  c.stroke();
  c.font = `800 ${s * 0.17}px 'Bricolage Grotesque', system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(pick(SIGNS, r), 0, -s * 0.69, s * 0.72);
  c.globalAlpha = 1;
};

const barrier: Painter = (c, s, r) => {
  c.rotate((r - 0.5) * 0.3);
  c.fillStyle = '#20223F';
  box(c, -s * 0.34, -s * 0.3, s * 0.06, s * 0.3);
  box(c, s * 0.28, -s * 0.3, s * 0.06, s * 0.3);
  for (let i = 0; i < 6; i++) {
    c.fillStyle = i % 2 ? '#14152B' : '#FFB52E';
    const x = -s * 0.42 + i * s * 0.14;
    poly(c, x, -s * 0.26, x + s * 0.14, -s * 0.26, x + s * 0.18, -s * 0.44, x + s * 0.04, -s * 0.44);
  }
};

const cityLamp: Painter = (c, s, r) => {
  const neon = pick(NEON, r);
  c.fillStyle = '#0C0D20';
  box(c, -s * 0.015, -s * 0.8, s * 0.03, s * 0.8);
  c.globalAlpha = 0.2;
  c.fillStyle = neon;
  blob(c, 0, -s * 0.84, s * 0.28);
  c.globalAlpha = 1;
  box(c, -s * 0.12, -s * 0.86, s * 0.24, s * 0.045, s * 0.02);
};

const nothing: Painter = () => {};

/* ---------------- One look per journey ---------------- */

interface PropLayer {
  /** Speed compared with the track (1 = beside it). */
  depth: number;
  /** Distance between places something can stand, and how big things are (in train units). */
  gap: number;
  size: [number, number];
  things: readonly Painter[];
}

export interface SceneLook {
  sky: [string, string, string];
  light: { x: number; y: number; r: number; colour: string; glow: string; moon?: boolean };
  stars?: boolean;
  clouds: string | null;
  far: { shape: 'hills' | 'peaks' | 'mesas' | 'sea' | 'city' | 'castle'; back: string; front: string; cap?: string };
  mid: string;
  near: string;
  ground: string;
  groundDark: string;
  ballast: string;
  rock: string;
  rockDark: string;
  midThings: PropLayer;
  nearThings: PropLayer;
  weather: 'snow' | 'bats' | 'rain' | 'embers' | 'wisps';
  aurora?: boolean;
  /** The colour of this journey's rings and signs. */
  neon: string;
}

export const LOOKS: Record<TrainScene, SceneLook> = {
  graveyard: {
    sky: ['#140B33', '#4A2170', '#E0567E'],
    light: { x: 0.74, y: 0.3, r: 2.6, colour: '#FFE9A8', glow: 'rgba(255, 190, 140, 0.45)', moon: true },
    stars: true,
    clouds: '#6B2F80',
    far: { shape: 'hills', back: '#6A2F72', front: '#4A2562' },
    mid: '#372052',
    near: '#2C1B47',
    ground: '#231640',
    groundDark: '#170E2D',
    ballast: '#4B4166',
    rock: '#54437A',
    rockDark: '#352A57',
    midThings: {
      depth: 0.42,
      gap: 3,
      size: [2, 3.6],
      things: [deadTree('#1A1030'), tombstone, crypt, deadTree('#1A1030'), tombstone, railings('#1A1030')],
    },
    nearThings: {
      depth: 0.75,
      gap: 2.7,
      size: [1.5, 2.3],
      things: [tombstone, pumpkin, graveHand, tombstone, railings('#150C29'), eyeBush('#150C29'), tombstone],
    },
    weather: 'bats',
    neon: '#9DFF4F',
  },
  forest: {
    sky: ['#04141F', '#0D4150', '#5BB39A'],
    light: { x: 0.24, y: 0.3, r: 2.9, colour: '#EFFFF2', glow: 'rgba(160, 255, 220, 0.4)', moon: true },
    stars: true,
    clouds: '#1B5A62',
    far: { shape: 'peaks', back: '#1F6468', front: '#144A50' },
    mid: '#0E363D',
    near: '#0A2A31',
    ground: '#082228',
    groundDark: '#04161B',
    ballast: '#3A5054',
    rock: '#2C5358',
    rockDark: '#183A40',
    midThings: {
      depth: 0.4,
      gap: 2.1,
      size: [2.8, 5.2],
      things: [
        spookyPine('#06222A', '#11434A'),
        spookyPine('#06222A', '#11434A'),
        deadTree('#051A20'),
        spookyPine('#082A32', '#164E55'),
        nothing,
      ],
    },
    nearThings: {
      depth: 0.75,
      gap: 2.6,
      size: [1.6, 2.6],
      things: [
        eyeBush('#04181D'),
        eyeBush('#04181D', '#FF7A3D'),
        warning('GO BACK', '#D9C38C'),
        eyeBush('#04181D'),
        boulder('#24474C', '#12292E'),
        deadTree('#04181D'),
      ],
    },
    weather: 'bats',
    neon: '#FFB02E',
  },
  snow: {
    sky: ['#060D30', '#1E3F86', '#86B9E6'],
    light: { x: 0.76, y: 0.24, r: 1.5, colour: '#F2F8FF', glow: 'rgba(190, 220, 255, 0.45)', moon: true },
    stars: true,
    clouds: null,
    aurora: true,
    far: { shape: 'peaks', back: '#3A62A6', front: '#5E88C4', cap: '#D7EAFF' },
    mid: '#7FA5D6',
    near: '#A3C2E6',
    ground: '#C6DBF3',
    groundDark: '#93B4DA',
    ballast: '#6C83A8',
    rock: '#5D81B5',
    rockDark: '#3A5A8C',
    midThings: {
      depth: 0.42,
      gap: 2.7,
      size: [2.4, 4.4],
      things: [
        spookyPine('#12305A', '#1D4478', '#C6DEF8'),
        shard('#E4F4FF', '#8EC5F2', '#4E8FD0'),
        spookyPine('#12305A', '#1D4478', '#C6DEF8'),
        nothing,
      ],
    },
    nearThings: {
      depth: 0.75,
      gap: 3.4,
      size: [1.5, 2.4],
      things: [
        scaredSnowman,
        shard('#F1FAFF', '#9BD0F7', '#5B9ADB'),
        nothing,
        warning('NOT A PET', '#FFD24D'),
        boulder('#E6F1FC', '#7FA2CC'),
      ],
    },
    weather: 'snow',
    neon: '#FF3DA5',
  },
  bay: {
    sky: ['#07131C', '#1C4450', '#7CC2A2'],
    light: { x: 0.68, y: 0.36, r: 1.7, colour: '#E9FFE8', glow: 'rgba(170, 255, 200, 0.45)', moon: true },
    clouds: '#16333E',
    far: { shape: 'sea', back: '#1D5160', front: '#133D4C' },
    mid: '#133D4C',
    near: '#2A2F3C',
    ground: '#20242F',
    groundDark: '#14171F',
    ballast: '#484E5C',
    rock: '#3E5360',
    rockDark: '#263842',
    midThings: {
      depth: 0.3,
      gap: 4.2,
      size: [2.2, 3.8],
      things: [shipwreck, tentacle, deadLight, tentacle, shipwreck, nothing],
    },
    nearThings: {
      depth: 0.75,
      gap: 3.5,
      size: [1.6, 2.6],
      things: [
        boulder('#46515F', '#171B25'),
        warning('NO SWIMMING', '#E8E4D4'),
        skull,
        railings('#11141C'),
        tentacle,
        boulder('#46515F', '#171B25'),
      ],
    },
    weather: 'rain',
    neon: '#29E7FF',
  },
  castle: {
    sky: ['#1B0414', '#6E1030', '#F0573F'],
    light: { x: 0.3, y: 0.34, r: 3, colour: '#FFC48A', glow: 'rgba(255, 110, 70, 0.5)', moon: true },
    clouds: '#4A0C26',
    far: { shape: 'castle', back: '#7A1A35', front: '#4E1129' },
    mid: '#3A0C22',
    near: '#2C091B',
    ground: '#240716',
    groundDark: '#17040E',
    ballast: '#54303F',
    rock: '#5C2A40',
    rockDark: '#3A1829',
    midThings: {
      depth: 0.4,
      gap: 2.9,
      size: [2.4, 4.6],
      things: [spire, deadTree('#1C0715'), spire, nothing, deadTree('#1C0715')],
    },
    nearThings: {
      depth: 0.75,
      gap: 3,
      size: [1.7, 2.6],
      things: [gargoyle, coffin, railings('#16040D'), eyeBush('#16040D', '#FF4D4D'), gargoyle, tombstone],
    },
    weather: 'bats',
    neon: '#FF4D6D',
  },
  ghost: {
    sky: ['#0A1518', '#2F4C4E', '#A6CFBE'],
    light: { x: 0.62, y: 0.3, r: 1.5, colour: '#F0FFF6', glow: 'rgba(200, 255, 230, 0.55)', moon: true },
    clouds: '#45686A',
    far: { shape: 'hills', back: '#5E8583', front: '#456866' },
    mid: '#335250',
    near: '#294341',
    ground: '#203634',
    groundDark: '#142523',
    ballast: '#566A68',
    rock: '#4B6664',
    rockDark: '#304846',
    midThings: {
      depth: 0.4,
      gap: 3,
      size: [2.4, 4],
      things: [deadTree('#1A2E2D'), wisp, deadTree('#1A2E2D'), nothing, deadSignal],
    },
    nearThings: {
      depth: 0.75,
      gap: 2.8,
      size: [1.6, 2.5],
      things: [
        wisp,
        eyeBush('#12211F', '#8CFFD0'),
        warning('LINE CLOSED', '#B9C9B8'),
        deadSignal,
        nothing,
        railings('#12211F'),
      ],
    },
    weather: 'wisps',
    neon: '#6BFFC2',
  },
  canyon: {
    sky: ['#2A0B36', '#B5304F', '#FFA347'],
    light: { x: 0.8, y: 0.5, r: 3.4, colour: '#FFE08A', glow: 'rgba(255, 190, 90, 0.6)' },
    clouds: '#7D2049',
    far: { shape: 'mesas', back: '#8E2B4C', front: '#5E1D40' },
    mid: '#8A3040',
    near: '#6E2540',
    ground: '#C2583A',
    groundDark: '#8E3A33',
    ballast: '#6E4148',
    rock: '#7E3040',
    rockDark: '#521E36',
    midThings: {
      depth: 0.4,
      gap: 3.4,
      size: [2, 3.8],
      things: [ribs, blackCactus, boulder('#A53E48', '#4A1A34'), nothing, blackCactus],
    },
    nearThings: {
      depth: 0.75,
      gap: 3.1,
      size: [1.6, 2.6],
      things: [skull, blackCactus, warning('NO SNACKS', '#FFD24D'), ribs, boulder('#A8443F', '#4A1A34'), nothing],
    },
    weather: 'embers',
    neon: '#FFD23D',
  },
  city: {
    sky: ['#04050F', '#1B0F45', '#8A2390'],
    light: { x: 0.8, y: 0.2, r: 1.4, colour: '#FFD9F2', glow: 'rgba(255, 90, 200, 0.35)', moon: true },
    clouds: '#3A1763',
    far: { shape: 'city', back: '#1A1240', front: '#0E0D26' },
    mid: '#12112E',
    near: '#0D0D24',
    ground: '#0B0B1D',
    groundDark: '#050510',
    ballast: '#2F3152',
    rock: '#2C2D5A',
    rockDark: '#1A1B3D',
    midThings: {
      depth: 0.4,
      gap: 2.6,
      size: [2.6, 4.6],
      things: [tower, neonSign, tower, tower, nothing],
    },
    nearThings: {
      depth: 0.75,
      gap: 3.2,
      size: [1.7, 2.9],
      things: [cityLamp, neonSign, barrier, cityLamp, nothing, barrier],
    },
    weather: 'rain',
    neon: '#FF3DA5',
  },
};

/* ---------------- Drawing the layers ---------------- */

export interface View {
  w: number;
  h: number;
  /** Size of one train unit in pixels (the engine is about 5 long and 4½ tall). */
  u: number;
  /** Height of the top of the rail. */
  rail: number;
}

function hillLine(x: number, seed: number): number {
  return (
    Math.sin(x * 0.11 + seed) * 0.5 + Math.sin(x * 0.047 + seed * 2.3) * 0.7 + Math.sin(x * 0.23 + seed * 5.1) * 0.18
  );
}

/** A rolling hill across the screen. `height` gives the ground's height at a place along it. */
function hill(c: Ctx, v: View, shift: number, base: number, size: number, seed: number, colour: string) {
  const top = (x: number) => base - hillLine((x + shift) / v.u, seed) * size;
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(0, v.h);
  for (let x = 0; x <= v.w + 14; x += 14) c.lineTo(x, top(x));
  c.lineTo(v.w, v.h);
  c.fill();
  return top;
}

function peaks(c: Ctx, v: View, shift: number, base: number, size: number, salt: number, colour: string, cap?: string) {
  const gap = size * 1.05;
  for (let i = Math.floor(shift / gap) - 1; i * gap - shift < v.w + gap; i++) {
    const x = i * gap - shift + (rnd(i, salt) - 0.5) * gap * 0.4;
    const s = size * (0.65 + rnd(i, salt + 1) * 0.5);
    c.fillStyle = colour;
    poly(c, x - s * 0.95, base, x, base - s, x + s * 0.95, base);
    // The side away from the light.
    c.fillStyle = 'rgba(30, 45, 90, 0.1)';
    poly(c, x, base - s, x + s * 0.95, base, x + s * 0.18, base, x - s * 0.06, base - s * 0.55);
    if (!cap) continue;
    c.fillStyle = cap;
    poly(
      c,
      ...[x, base - s, x + s * 0.27, base - s * 0.72, x + s * 0.13, base - s * 0.76, x + s * 0.04, base - s * 0.66],
      ...[x - s * 0.09, base - s * 0.77, x - s * 0.25, base - s * 0.74],
    );
  }
}

function mesas(c: Ctx, v: View, shift: number, base: number, size: number, salt: number, colour: string) {
  const gap = size * 1.7;
  for (let i = Math.floor(shift / gap) - 1; i * gap - shift < v.w + gap; i++) {
    const x = i * gap - shift + (rnd(i, salt) - 0.5) * gap * 0.5;
    const s = size * (0.6 + rnd(i, salt + 1) * 0.5);
    const w = s * (0.35 + rnd(i, salt + 2) * 0.5);
    c.fillStyle = colour;
    poly(
      c,
      x - w * 1.5,
      base,
      x - w,
      base - s * 0.45,
      x - w * 0.9,
      base - s,
      x + w * 0.9,
      base - s,
      x + w,
      base - s * 0.45,
      x + w * 1.5,
      base,
    );
    c.fillStyle = 'rgba(120, 45, 30, 0.13)';
    for (const y of [0.88, 0.7, 0.52]) box(c, x - w * 0.94, base - s * y, w * 1.88, s * 0.05);
    c.fillStyle = 'rgba(255, 240, 200, 0.16)';
    box(c, x - w * 0.9, base - s, w * 0.35, s * 0.5);
  }
}

function things(
  c: Ctx,
  v: View,
  layer: PropLayer,
  shift: number,
  top: (x: number) => number,
  salt: number,
  time: number,
) {
  const gap = layer.gap * v.u;
  for (let i = Math.floor((shift - gap) / gap) - 1; i * gap - shift < v.w + gap * 1.5; i++) {
    const r = rnd(i, salt);
    const x = i * gap - shift + (rnd(i, salt + 1) - 0.5) * gap * 0.5;
    const [small, big] = layer.size;
    c.save();
    c.translate(x, top(x) + v.u * 0.12);
    pick(layer.things, rnd(i, salt + 2))(c, (small + (big - small) * r) * v.u, r, time);
    c.restore();
  }
}

/** Curtains of green light over the snow. */
function aurora(c: Ctx, v: View, time: number): void {
  const { w, u, rail } = v;
  for (let band = 0; band < 2; band++) {
    const colour = band ? '180, 110, 255' : '90, 255, 180';
    const step = u * 0.55;
    for (let x = 0; x < w + step; x += step) {
      const wave = Math.sin(x / (u * 5) + time * 0.25 + band * 2) + Math.sin(x / (u * 2.3) - time * 0.4) * 0.4;
      const y = rail * (0.22 + band * 0.1) + wave * u * 0.8;
      c.fillStyle = `rgba(${colour}, ${0.1 + 0.07 * Math.sin(x / (u * 1.3) + time * 0.9)})`;
      c.fillRect(x, y - u * 1.5, step + 1, u * 2.4);
      c.fillRect(x, y - u * 0.4, step + 1, u * 1.1);
    }
  }
}

/** Somebody's home, `s` tall. The lights are on. */
function castle(c: Ctx, x: number, base: number, s: number, time: number): void {
  c.save();
  c.translate(x, base);
  c.fillStyle = '#25071A';
  poly(c, -s * 0.95, 0, -s * 0.5, -s * 0.24, s * 0.5, -s * 0.24, s * 0.95, 0);
  box(c, -s * 0.42, -s * 0.56, s * 0.84, s * 0.36);
  for (let i = 0; i < 9; i++) box(c, -s * 0.42 + i * s * 0.098, -s * 0.6, s * 0.05, s * 0.06);
  for (const [tx, tall, wide] of [
    [-0.42, 0.78, 0.13],
    [-0.16, 0.98, 0.12],
    [0.13, 0.86, 0.16],
    [0.42, 0.7, 0.12],
  ] as const) {
    box(c, s * (tx - wide / 2), -s * tall, s * wide, s * tall);
    poly(c, s * (tx - wide * 0.72), -s * tall, s * (tx + wide * 0.72), -s * tall, s * tx, -s * (tall + 0.26));
  }
  for (const [i, [lx, ly]] of (
    [
      [-0.42, 0.66],
      [-0.16, 0.84],
      [0.13, 0.72],
      [0.42, 0.58],
      [-0.28, 0.4],
      [0.28, 0.42],
      [0, 0.42],
    ] as const
  ).entries()) {
    c.fillStyle = `rgba(255, 196, 92, ${0.75 + 0.2 * Math.sin(time * 5 + i * 2.1)})`;
    box(c, s * (lx - 0.018), -s * ly, s * 0.036, s * 0.075, s * 0.018);
  }
  c.restore();
}

/** The sky never changes size or colour during a ride, so its gradients are made once. */
interface Skies {
  key: string;
  sky: CanvasGradient;
  glow: CanvasGradient;
}
const skies = new WeakMap<Ctx, Skies>();

/** Sky, distance, hills and everything standing on them. `along` is how far the train has gone, in pixels. */
export function drawBackdrop(c: Ctx, v: View, look: SceneLook, along: number, time: number): void {
  const { w, u, rail } = v;
  const l = look.light;
  const lx = l.x * w;
  const ly = l.y * rail;
  const key = `${look.sky.join()}|${w}|${v.h}`;
  let cached = skies.get(c);
  if (cached?.key !== key) {
    const sky = c.createLinearGradient(0, 0, 0, rail - u);
    look.sky.forEach((colour, i) => sky.addColorStop(i / 2, colour));
    const glow = c.createRadialGradient(lx, ly, l.r * u * 0.6, lx, ly, l.r * u * 4);
    glow.addColorStop(0, l.glow);
    glow.addColorStop(1, l.glow.replace(/[\d.]+\)$/, '0)'));
    cached = { key, sky, glow };
    skies.set(c, cached);
  }
  c.fillStyle = cached.sky;
  c.fillRect(0, 0, w, v.h);

  if (look.stars)
    for (let i = 0; i < 70; i++) {
      c.fillStyle = `rgba(255, 255, 255, ${0.35 + 0.45 * Math.abs(Math.sin(time * (0.4 + rnd(i, 3)) + i))})`;
      const s = 0.7 + rnd(i, 4) * 1.4;
      c.fillRect(rnd(i, 1) * w, rnd(i, 2) * rail * 0.62, s, s);
    }
  if (look.aurora) aurora(c, v, time);
  c.fillStyle = cached.glow;
  c.fillRect(0, 0, w, rail);
  c.fillStyle = l.colour;
  const big = l.r * u * 0.62;
  blob(c, lx, ly, big);
  if (l.moon) {
    c.fillStyle = 'rgba(90, 60, 110, 0.16)';
    for (const [x, y, q] of [
      [-0.38, -0.25, 0.24],
      [0.3, 0.32, 0.3],
      [0.42, -0.42, 0.15],
      [-0.3, 0.46, 0.17],
      [0.02, 0.02, 0.1],
    ] as const)
      blob(c, lx + big * x, ly + big * y, big * q);
  }
  if (look.clouds) {
    const gap = u * 9;
    const shift = along * 0.035 + time * u * 0.12;
    c.fillStyle = look.clouds;
    for (let i = Math.floor(shift / gap) - 1; i * gap - shift < w + gap; i++) {
      const x = i * gap - shift + rnd(i, 21) * gap * 0.5;
      const y = rail * (0.1 + rnd(i, 22) * 0.3);
      const s = u * (0.55 + rnd(i, 23) * 0.6);
      c.globalAlpha = 0.45 + rnd(i, 24) * 0.3;
      c.beginPath();
      c.ellipse(x, y, s * 3.6, s * 0.3, 0, 0, Math.PI * 2);
      c.ellipse(x - s * 1.4, y - s * 0.28, s * 1.7, s * 0.24, 0, 0, Math.PI * 2);
      c.ellipse(x + s * 1.2, y + s * 0.3, s * 2, s * 0.2, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  // Far away.
  const horizon = rail - u * 2.7;
  const { far } = look;
  if (far.shape === 'peaks') {
    peaks(c, v, along * 0.05, horizon + u, u * 5.4, 31, far.back, far.cap);
    hill(c, v, along * 0.12, horizon - u * 0.1, u * 0.7, 4, far.front);
  } else if (far.shape === 'castle') {
    peaks(c, v, along * 0.05, horizon + u, u * 4.4, 31, far.back);
    const gap = u * 24;
    const shift = along * 0.08;
    for (let i = Math.floor(shift / gap) - 1; i * gap - shift < w + gap; i++)
      castle(c, i * gap - shift + u * 9, horizon + u * 0.6, u * 7, time);
    hill(c, v, along * 0.12, horizon - u * 0.1, u * 0.7, 4, far.front);
  } else if (far.shape === 'mesas') {
    mesas(c, v, along * 0.05, horizon + u, u * 3.9, 33, far.back);
    mesas(c, v, along * 0.11, horizon + u, u * 2.9, 36, far.front);
  } else if (far.shape === 'sea') {
    c.fillStyle = far.back;
    c.fillRect(0, horizon - u * 0.9, w, v.h);
    c.fillStyle = far.front;
    c.fillRect(0, horizon + u * 0.6, w, v.h);
    // Moonlight on the water.
    c.fillStyle = 'rgba(190, 255, 215, 0.45)';
    for (let i = 0; i < 16; i++) {
      const y = horizon - u * 0.8 + i * u * 0.17;
      const len = u * (0.5 + rnd(i, 7) * 1.4) * (0.7 + 0.3 * Math.sin(time * 2 + i * 1.7));
      box(c, lx - len / 2 + (rnd(i, 8) - 0.5) * u * (0.4 + i * 0.09), y, len, u * 0.05, u * 0.02);
    }
  } else if (far.shape === 'city') {
    const gap = u * 1.3;
    const shift = along * 0.07;
    for (let i = Math.floor(shift / gap) - 1; i * gap - shift < w + gap; i++) {
      c.save();
      c.translate(i * gap - shift, horizon + u * 0.6);
      tower(c, u * (2.6 + rnd(i, 41) * 1.8), rnd(i, 42), time);
      c.restore();
    }
    hill(c, v, along * 0.12, horizon + u * 0.3, u * 0.4, 4, far.front);
  } else {
    hill(c, v, along * 0.05, horizon - u * 0.9, u * 1.1, 1, far.back);
    hill(c, v, along * 0.12, horizon - u * 0.1, u * 0.8, 4, far.front);
  }

  // The land close by.
  const midShift = along * look.midThings.depth;
  if (far.shape === 'sea') {
    things(c, v, look.midThings, midShift, () => rail - u * 1.7, 51, time);
  } else {
    const top = hill(c, v, midShift, rail - u * 1.9, u * 0.42, 8, look.mid);
    things(c, v, look.midThings, midShift, top, 51, time);
  }
  const nearShift = along * look.nearThings.depth;
  const nearTop = hill(c, v, nearShift, rail - u * 0.95, u * 0.2, 12, look.near);
  things(c, v, look.nearThings, nearShift, nearTop, 71, time);
}

/** Snow, bats, rain, embers or wisps of light, in front of the land. */
export function drawWeather(c: Ctx, v: View, look: SceneLook, along: number, time: number): void {
  const { w, h, u, rail } = v;
  const wrap = (x: number, size: number) => ((x % size) + size) % size;
  switch (look.weather) {
    case 'snow':
      c.fillStyle = 'rgba(255, 255, 255, 0.92)';
      for (let i = 0; i < 90; i++) {
        const depth = 0.3 + rnd(i, 1) * 0.9;
        const x = wrap(rnd(i, 2) * w * 1.2 - along * depth * 0.6 + Math.sin(time + i) * u * 0.4, w + 20) - 10;
        const y = wrap(rnd(i, 3) * h + time * u * (1 + depth * 1.6), h + 10) - 5;
        blob(c, x, y, u * 0.035 + depth * u * 0.055);
      }
      break;
    case 'bats':
      c.fillStyle = 'rgba(12, 6, 26, 0.88)';
      for (let i = 0; i < 9; i++) {
        const s = u * (0.22 + rnd(i, 8) * 0.24);
        const x = wrap(rnd(i, 5) * w * 1.6 + time * u * (1 + rnd(i, 6) * 1.4) - along * 0.1, w * 1.4) - w * 0.2;
        const y = rail * (0.12 + rnd(i, 7) * 0.32) + Math.sin(time * 1.7 + i * 2) * u * 0.6;
        const flap = Math.sin(time * 13 + i * 2) * s * 0.7;
        poly(
          c,
          ...[x, y - s * 0.12, x + s * 0.5, y - s * 0.4 - flap, x + s * 1.3, y - s * 0.1 - flap, x + s * 0.8, y],
          ...[x + s * 0.45, y - s * 0.02, x, y + s * 0.4, x - s * 0.45, y - s * 0.02, x - s * 0.8, y],
          ...[x - s * 1.3, y - s * 0.1 - flap, x - s * 0.5, y - s * 0.4 - flap],
        );
        poly(
          c,
          x - s * 0.16,
          y,
          x - s * 0.13,
          y - s * 0.36,
          x,
          y - s * 0.12,
          x + s * 0.13,
          y - s * 0.36,
          x + s * 0.16,
          y,
        );
      }
      break;
    case 'rain':
      c.strokeStyle = 'rgba(190, 220, 255, 0.34)';
      c.lineWidth = Math.max(1, u * 0.03);
      c.beginPath();
      for (let i = 0; i < 80; i++) {
        const fast = 14 + rnd(i, 1) * 9;
        const x = wrap(rnd(i, 2) * w * 1.3 - along * 0.8 - time * u * 2, w + u * 2) - u;
        const y = wrap(rnd(i, 3) * h + time * u * fast, h + u * 2) - u;
        c.moveTo(x, y);
        c.lineTo(x - u * 0.16, y + u * (0.4 + rnd(i, 4) * 0.5));
      }
      c.stroke();
      break;
    case 'embers':
      for (let i = 0; i < 40; i++) {
        const x =
          wrap(rnd(i, 2) * w - along * (0.4 + rnd(i, 1) * 0.6) + Math.sin(time * 1.4 + i) * u * 0.3, w + 20) - 10;
        const y = rail - wrap(rnd(i, 3) * rail + time * u * (0.4 + rnd(i, 5)), rail);
        c.fillStyle = `rgba(255, ${150 + Math.floor(rnd(i, 6) * 90)}, 80, ${0.45 + 0.4 * Math.sin(time * 5 + i * 3)})`;
        blob(c, x, y, u * (0.03 + rnd(i, 4) * 0.05));
      }
      break;
    case 'wisps':
      for (let i = 0; i < 18; i++) {
        const x = wrap(rnd(i, 2) * w - along * 0.7 + Math.sin(time * 0.7 + i) * u, w + 20) - 10;
        const y = rail - u * (0.4 + rnd(i, 3) * 4) + Math.sin(time * 1.1 + i * 3) * u * 0.4;
        const glow = Math.max(0, Math.sin(time * 1.6 + i * 1.9));
        c.fillStyle = `rgba(110, 255, 190, ${0.16 * glow})`;
        blob(c, x, y, u * 0.34);
        c.fillStyle = `rgba(215, 255, 235, ${0.9 * glow})`;
        blob(c, x, y, u * 0.07);
      }
  }
}
