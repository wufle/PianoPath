/**
 * The countryside for Train Driver: one look per journey, drawn in layers that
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

function poly(c: Ctx, ...points: number[]): void {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
  c.closePath();
  c.fill();
}

/* ---------------- Things in the fields ---------------- */

const roundTree =
  (leaf: readonly string[], light: string, trunk = '#7A5236'): Painter =>
  (c, s, r) => {
    c.fillStyle = trunk;
    box(c, -s * 0.05, -s * 0.42, s * 0.1, s * 0.42, s * 0.03);
    c.fillStyle = pick(leaf, r);
    blob(c, 0, -s * 0.66, s * 0.3, s * 0.32);
    blob(c, -s * 0.18, -s * 0.52, s * 0.19);
    blob(c, s * 0.19, -s * 0.5, s * 0.18);
    c.fillStyle = light;
    blob(c, -s * 0.09, -s * 0.77, s * 0.13, s * 0.1);
  };

const pine =
  (dark: string, light: string, snow = false): Painter =>
  (c, s, r) => {
    const w = 0.26 + r * 0.08;
    c.fillStyle = '#5E4230';
    box(c, -s * 0.04, -s * 0.16, s * 0.08, s * 0.16);
    for (let i = 0; i < 3; i++) {
      const y = -s * (0.12 + i * 0.25);
      const half = s * w * (1 - i * 0.24);
      c.fillStyle = i % 2 ? light : dark;
      poly(c, -half, y, half, y, 0, y - s * 0.42);
      if (snow) {
        c.fillStyle = '#FFFFFF';
        poly(c, -half * 0.52, y - s * 0.2, half * 0.52, y - s * 0.2, 0, y - s * 0.42);
      }
    }
  };

const cypress =
  (colour: string): Painter =>
  (c, s) => {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(0, -s);
    c.quadraticCurveTo(s * 0.17, -s * 0.4, s * 0.08, 0);
    c.lineTo(-s * 0.08, 0);
    c.quadraticCurveTo(-s * 0.17, -s * 0.4, 0, -s);
    c.fill();
  };

const willow: Painter = (c, s, r, time) => {
  c.fillStyle = '#5D5A4C';
  box(c, -s * 0.05, -s * 0.6, s * 0.1, s * 0.6, s * 0.03);
  c.fillStyle = '#7FA38C';
  blob(c, 0, -s * 0.72, s * 0.36, s * 0.24);
  c.strokeStyle = '#8FB39B';
  c.lineWidth = s * 0.045;
  c.lineCap = 'round';
  for (let i = -4; i <= 4; i++) {
    const x = (i / 4) * s * 0.33;
    const sway = Math.sin(time * 0.9 + i + r * 9) * s * 0.02;
    c.beginPath();
    c.moveTo(x, -s * (0.74 - Math.abs(i) * 0.02));
    c.quadraticCurveTo(x * 1.25, -s * 0.5, x * 1.2 + sway, -s * (0.16 + rnd(i, 3) * 0.16));
    c.stroke();
  }
};

const bush =
  (colour: string, berries?: string): Painter =>
  (c, s, r) => {
    c.fillStyle = colour;
    blob(c, 0, -s * 0.2, s * 0.34, s * 0.24);
    blob(c, -s * 0.28, -s * 0.13, s * 0.2, s * 0.16);
    blob(c, s * 0.27, -s * 0.14, s * 0.21, s * 0.17);
    if (!berries) return;
    c.fillStyle = berries;
    for (let i = 0; i < 6; i++) blob(c, (rnd(i, r * 99) - 0.5) * s * 0.75, -s * (0.1 + rnd(i, 5) * 0.24), s * 0.035);
  };

const house =
  (walls: readonly string[], roofs: readonly string[], lit = false, snow = false): Painter =>
  (c, s, r) => {
    const w = s * (0.8 + r * 0.25);
    c.fillStyle = pick(walls, r);
    box(c, -w / 2, -s * 0.52, w, s * 0.52);
    // Chimney, then the roof over it.
    c.fillStyle = '#9A5B4A';
    box(c, w * 0.2, -s * 0.98, s * 0.11, s * 0.3);
    c.fillStyle = pick(roofs, rnd(Math.floor(r * 999), 2));
    poly(c, -w * 0.6, -s * 0.5, w * 0.6, -s * 0.5, w * 0.36, -s * 0.9, -w * 0.36, -s * 0.9);
    if (snow) {
      c.fillStyle = '#FFFFFF';
      poly(c, -w * 0.52, -s * 0.63, w * 0.52, -s * 0.63, w * 0.36, -s * 0.92, -w * 0.36, -s * 0.92);
    }
    c.fillStyle = lit ? '#FFD977' : '#DDF1FF';
    for (const x of [-0.32, 0.14]) box(c, w * x, -s * 0.4, w * 0.18, s * 0.17, s * 0.02);
    c.fillStyle = 'rgba(60, 35, 30, 0.75)';
    box(c, -w * 0.07, -s * 0.28, w * 0.14, s * 0.28, s * 0.03);
  };

const windmill: Painter = (c, s, r, time) => {
  c.fillStyle = '#FFF6E6';
  poly(c, -s * 0.17, 0, s * 0.17, 0, s * 0.1, -s * 0.66, -s * 0.1, -s * 0.66);
  c.fillStyle = '#C2553F';
  c.beginPath();
  c.arc(0, -s * 0.66, s * 0.12, Math.PI, 0);
  c.fill();
  c.fillStyle = '#7A4B3A';
  box(c, -s * 0.045, -s * 0.16, s * 0.09, s * 0.16, s * 0.03);
  blob(c, 0, -s * 0.42, s * 0.035);
  c.save();
  c.translate(0, -s * 0.66);
  c.rotate(time * 0.55 + r * 6);
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    c.fillStyle = '#8A5A44';
    box(c, -s * 0.012, 0, s * 0.024, s * 0.44);
    c.fillStyle = 'rgba(255, 255, 255, 0.92)';
    box(c, s * 0.01, s * 0.1, s * 0.1, s * 0.33, s * 0.01);
  }
  c.restore();
  c.fillStyle = '#5E3B2C';
  blob(c, 0, -s * 0.66, s * 0.03);
};

const cow: Painter = (c, s, r, time) => {
  const flip = r > 0.5 ? 1 : -1;
  c.scale(flip, 1);
  c.fillStyle = '#4A4038';
  for (const x of [-0.3, -0.18, 0.14, 0.26]) box(c, s * x, -s * 0.28, s * 0.08, s * 0.28, s * 0.02);
  c.fillStyle = '#FFFFFF';
  box(c, -s * 0.38, -s * 0.66, s * 0.76, s * 0.44, s * 0.16);
  c.fillStyle = r > 0.4 ? '#8B5A3C' : '#3B3B45';
  blob(c, -s * 0.12, -s * 0.52, s * 0.14, s * 0.1);
  blob(c, s * 0.2, -s * 0.36, s * 0.1, s * 0.08);
  // Grazing: the head goes down and up slowly.
  const nod = (Math.sin(time * 0.7 + r * 20) * 0.5 + 0.5) * s * 0.2;
  c.save();
  c.translate(s * 0.46, -s * 0.66 + nod);
  c.fillStyle = '#FFFFFF';
  box(c, -s * 0.12, -s * 0.13, s * 0.27, s * 0.26, s * 0.09);
  c.fillStyle = '#F3B3B0';
  box(c, s * 0.04, -s * 0.02, s * 0.14, s * 0.15, s * 0.06);
  c.fillStyle = '#2B2B35';
  blob(c, s * 0.03, -s * 0.05, s * 0.022);
  c.fillStyle = '#8B5A3C';
  blob(c, -s * 0.13, -s * 0.09, s * 0.07, s * 0.04);
  c.restore();
  c.strokeStyle = '#4A4038';
  c.lineWidth = s * 0.025;
  c.beginPath();
  c.moveTo(-s * 0.37, -s * 0.58);
  c.quadraticCurveTo(-s * (0.5 + Math.sin(time * 2 + r * 9) * 0.05), -s * 0.45, -s * 0.43, -s * 0.3);
  c.stroke();
};

const sheep: Painter = (c, s, r) => {
  c.scale(r > 0.5 ? 0.8 : -0.8, 0.8);
  c.fillStyle = '#3E3A42';
  for (const x of [-0.2, 0.12]) box(c, s * x, -s * 0.22, s * 0.07, s * 0.22);
  c.fillStyle = '#FFFFFF';
  for (const [x, y, q] of [
    [-0.2, 0.36, 0.17],
    [0, 0.42, 0.2],
    [0.19, 0.36, 0.17],
    [0, 0.28, 0.2],
  ] as const)
    blob(c, s * x, -s * y, s * q);
  c.fillStyle = '#3E3A42';
  blob(c, s * 0.36, -s * 0.42, s * 0.1, s * 0.12);
  c.fillStyle = '#FFFFFF';
  blob(c, s * 0.39, -s * 0.45, s * 0.025);
  blob(c, s * 0.32, -s * 0.52, s * 0.08, s * 0.05);
};

const pond: Painter = (c, s, r, time) => {
  c.fillStyle = '#6FC1E8';
  blob(c, 0, -s * 0.06, s * 0.75, s * 0.14);
  c.fillStyle = 'rgba(255, 255, 255, 0.35)';
  blob(c, -s * 0.2, -s * 0.09, s * 0.3, s * 0.03);
  for (let i = 0; i < 2; i++) {
    const x = Math.sin(time * 0.35 + i * 2.2 + r * 7) * s * 0.35;
    const way = Math.cos(time * 0.35 + i * 2.2 + r * 7) > 0 ? 1 : -1;
    c.save();
    c.translate(x, -s * (0.08 + i * 0.03));
    c.scale(way, 1);
    c.fillStyle = i ? '#FFFFFF' : '#FFD34F';
    blob(c, 0, -s * 0.05, s * 0.11, s * 0.065);
    blob(c, s * 0.09, -s * 0.14, s * 0.055);
    c.fillStyle = '#FF8A3D';
    box(c, s * 0.13, -s * 0.145, s * 0.05, s * 0.025);
    c.restore();
  }
};

const flowers =
  (colours: readonly string[]): Painter =>
  (c, s, r) => {
    for (let i = 0; i < 9; i++) {
      const x = (rnd(i, r * 777) - 0.5) * s * 1.5;
      const y = -rnd(i, 8) * s * 0.16;
      c.fillStyle = '#5C9A45';
      box(c, x - s * 0.01, y - s * 0.12, s * 0.02, s * 0.12);
      c.fillStyle = pick(colours, rnd(i, r * 55));
      blob(c, x, y - s * 0.14, s * 0.045);
      c.fillStyle = '#FFF3B8';
      blob(c, x, y - s * 0.14, s * 0.017);
    }
  };

const snowman: Painter = (c, s) => {
  c.fillStyle = '#FFFFFF';
  blob(c, 0, -s * 0.2, s * 0.24);
  blob(c, 0, -s * 0.52, s * 0.17);
  blob(c, 0, -s * 0.77, s * 0.125);
  c.fillStyle = 'rgba(120, 160, 210, 0.25)';
  blob(c, s * 0.08, -s * 0.17, s * 0.14, s * 0.18);
  c.fillStyle = '#E4504F';
  box(c, -s * 0.14, -s * 0.69, s * 0.28, s * 0.06, s * 0.03);
  box(c, s * 0.05, -s * 0.68, s * 0.06, s * 0.2, s * 0.02);
  c.fillStyle = '#2C3050';
  box(c, -s * 0.12, -s * 0.9, s * 0.24, s * 0.03);
  box(c, -s * 0.08, -s * 1.05, s * 0.16, s * 0.16, s * 0.01);
  blob(c, -s * 0.045, -s * 0.8, s * 0.016);
  blob(c, s * 0.045, -s * 0.8, s * 0.016);
  c.fillStyle = '#FF8A3D';
  poly(c, 0, -s * 0.78, 0, -s * 0.74, s * 0.13, -s * 0.75);
};

const boat: Painter = (c, s, r, time) => {
  c.translate(0, Math.sin(time * 1.1 + r * 20) * s * 0.03);
  c.rotate(Math.sin(time * 0.8 + r * 20) * 0.04);
  c.fillStyle = '#6E4A35';
  box(c, -s * 0.02, -s * 0.95, s * 0.04, s * 0.8);
  c.fillStyle = pick(['#FFFFFF', '#FF7A66', '#FFD166'], r);
  poly(c, s * 0.05, -s * 0.92, s * 0.05, -s * 0.24, s * 0.46, -s * 0.24);
  c.fillStyle = 'rgba(255, 255, 255, 0.85)';
  poly(c, -s * 0.05, -s * 0.82, -s * 0.05, -s * 0.24, -s * 0.34, -s * 0.24);
  c.fillStyle = pick(['#2F6DA8', '#C8453E', '#2A8C7E'], rnd(Math.floor(r * 997), 4));
  poly(c, -s * 0.48, -s * 0.19, s * 0.52, -s * 0.19, s * 0.36, 0, -s * 0.34, 0);
};

const lighthouse: Painter = (c, s, _r, time) => {
  c.fillStyle = '#8D8478';
  blob(c, 0, 0, s * 0.42, s * 0.1);
  c.fillStyle = '#FFFFFF';
  poly(c, -s * 0.13, 0, s * 0.13, 0, s * 0.085, -s * 0.74, -s * 0.085, -s * 0.74);
  c.fillStyle = '#E2574C';
  for (const y of [0.1, 0.4]) {
    const a = 0.13 - y * 0.061;
    const b = 0.13 - (y + 0.15) * 0.061;
    poly(c, -s * a, -s * y, s * a, -s * y, s * b, -s * (y + 0.15), -s * b, -s * (y + 0.15));
  }
  const flash = Math.max(0, Math.sin(time * 1.3));
  c.fillStyle = `rgba(255, 236, 160, ${0.16 * flash})`;
  poly(c, 0, -s * 0.81, -s * 1.5, -s * 1.05, -s * 1.5, -s * 0.62);
  poly(c, 0, -s * 0.81, s * 1.5, -s * 1.05, s * 1.5, -s * 0.62);
  c.fillStyle = '#FFE48F';
  box(c, -s * 0.06, -s * 0.87, s * 0.12, s * 0.13);
  c.fillStyle = '#3B4568';
  box(c, -s * 0.11, -s * 0.76, s * 0.22, s * 0.03);
  poly(c, -s * 0.09, -s * 0.86, s * 0.09, -s * 0.86, 0, -s * 0.98);
};

const palm: Painter = (c, s, r, time) => {
  const lean = (r - 0.5) * s * 0.3;
  c.strokeStyle = '#A9764B';
  c.lineWidth = s * 0.06;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(lean * 0.2, -s * 0.5, lean, -s * 0.78);
  c.stroke();
  c.lineWidth = s * 0.055;
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * (0.02 + (i / 5) * 0.96) + Math.sin(time + i + r * 8) * 0.04;
    c.strokeStyle = i % 2 ? '#3E9B63' : '#56B873';
    c.beginPath();
    c.moveTo(lean, -s * 0.78);
    c.quadraticCurveTo(
      lean + Math.cos(a) * s * 0.24,
      -s * 0.86 + Math.sin(a) * s * 0.22,
      lean + Math.cos(a) * s * 0.42,
      -s * 0.7 + Math.sin(a) * s * 0.14,
    );
    c.stroke();
  }
};

const cactus: Painter = (c, s, r) => {
  c.strokeStyle = r > 0.5 ? '#4F8F5B' : '#5E9F62';
  c.lineCap = 'round';
  c.lineJoin = 'round';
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
  c.fillStyle = '#FF7AA2';
  blob(c, 0, -s * 0.9, s * 0.05);
};

const rock =
  (light: string, dark: string): Painter =>
  (c, s, r) => {
    c.fillStyle = dark;
    poly(c, -s * 0.4, 0, -s * 0.3, -s * (0.2 + r * 0.14), s * 0.02, -s * 0.38, s * 0.32, -s * 0.2, s * 0.42, 0);
    c.fillStyle = light;
    poly(c, -s * 0.3, -s * (0.2 + r * 0.14), s * 0.02, -s * 0.38, s * 0.08, -s * 0.14, -s * 0.14, -s * 0.08);
  };

const chalet: Painter = (c, s, r) => {
  c.fillStyle = '#F6E7D0';
  box(c, -s * 0.42, -s * 0.24, s * 0.84, s * 0.24);
  c.fillStyle = '#9C6238';
  box(c, -s * 0.42, -s * 0.52, s * 0.84, s * 0.3);
  c.fillStyle = '#6A3F28';
  poly(
    c,
    -s * 0.6,
    -s * 0.46,
    0,
    -s * 0.9,
    s * 0.6,
    -s * 0.46,
    s * 0.52,
    -s * 0.42,
    0,
    -s * 0.78,
    -s * 0.52,
    -s * 0.42,
  );
  c.fillStyle = '#9C6238';
  poly(c, -s * 0.4, -s * 0.5, 0, -s * 0.78, s * 0.4, -s * 0.5);
  c.fillStyle = '#FFE7A3';
  for (const x of [-0.28, 0.12]) box(c, s * x, -s * 0.45, s * 0.16, s * 0.15);
  c.fillStyle = r > 0.5 ? '#F2545B' : '#FF8FB0';
  for (const x of [-0.26, -0.2, -0.14, 0.14, 0.2, 0.26]) blob(c, s * x, -s * 0.28, s * 0.035);
};

const goat: Painter = (c, s, r, time) => {
  c.scale(r > 0.5 ? 0.75 : -0.75, 0.75);
  c.fillStyle = '#EDE6DA';
  for (const x of [-0.24, -0.12, 0.1, 0.2]) box(c, s * x, -s * 0.3, s * 0.05, s * 0.3);
  box(c, -s * 0.28, -s * 0.56, s * 0.56, s * 0.3, s * 0.12);
  const up = Math.max(0, Math.sin(time * 0.9 + r * 30)) * s * 0.05;
  box(c, s * 0.2, -s * 0.78 - up, s * 0.15, s * 0.32, s * 0.06);
  box(c, s * 0.22, -s * 0.84 - up, s * 0.24, s * 0.14, s * 0.06);
  c.strokeStyle = '#7C6A58';
  c.lineWidth = s * 0.035;
  c.beginPath();
  c.moveTo(s * 0.26, -s * 0.82 - up);
  c.quadraticCurveTo(s * 0.2, -s - up, s * 0.08, -s * 0.98 - up);
  c.stroke();
  c.fillStyle = '#2B2B35';
  blob(c, s * 0.34, -s * 0.79 - up, s * 0.017);
};

const reeds: Painter = (c, s, r, time) => {
  c.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * s * 0.09;
    const top = -s * (0.45 + rnd(i, r * 88) * 0.35);
    const sway = Math.sin(time * 1.2 + i * 0.6 + r * 5) * s * 0.03;
    c.strokeStyle = '#6E8F78';
    c.lineWidth = s * 0.022;
    c.beginPath();
    c.moveTo(x, 0);
    c.quadraticCurveTo(x, top * 0.5, x + sway, top);
    c.stroke();
    if (i % 2) continue;
    c.strokeStyle = '#7A5B46';
    c.lineWidth = s * 0.055;
    c.beginPath();
    c.moveTo(x + sway, top);
    c.lineTo(x + sway, top + s * 0.12);
    c.stroke();
  }
};

const tower: Painter = (c, s, r) => {
  const w = s * (0.3 + rnd(Math.floor(r * 991), 1) * 0.25);
  const h = s * (0.55 + r * 0.45);
  c.fillStyle = pick(['#232B57', '#2B3468', '#1E2550'], r);
  box(c, -w / 2, -h, w, h, s * 0.02);
  if (r > 0.6) poly(c, -w / 2, -h, w / 2, -h, 0, -h - s * 0.16);
  const cols = 3;
  const rows = Math.floor(h / (s * 0.12));
  for (let x = 0; x < cols; x++)
    for (let y = 0; y < rows; y++) {
      const q = rnd(x * 31 + y * 7, r * 4096);
      if (q < 0.45) continue;
      c.fillStyle = q > 0.86 ? '#8FD3FF' : '#FFD67A';
      box(c, -w / 2 + w * (0.14 + x * 0.28), -h + s * (0.05 + y * 0.12), w * 0.16, s * 0.06);
    }
};

const streetLamp: Painter = (c, s) => {
  c.fillStyle = '#141A38';
  box(c, -s * 0.015, -s * 0.8, s * 0.03, s * 0.8);
  c.fillStyle = 'rgba(255, 214, 122, 0.18)';
  blob(c, 0, -s * 0.84, s * 0.3);
  c.fillStyle = '#FFE3A0';
  blob(c, 0, -s * 0.84, s * 0.065);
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
  light: { x: number; y: number; r: number; colour: string; glow: string; moon?: boolean } | null;
  stars?: boolean;
  clouds: string | null;
  far: { shape: 'hills' | 'peaks' | 'mesas' | 'sea' | 'city'; back: string; front: string; cap?: string };
  mid: string;
  near: string;
  ground: string;
  groundDark: string;
  ballast: string;
  rock: string;
  rockDark: string;
  midThings: PropLayer;
  nearThings: PropLayer;
  weather?: 'snow' | 'fireflies' | 'birds' | 'petals' | 'dust';
  /** Colour laid over the train and the land so they belong in this light. */
  tint?: string;
  /** Lamps and windows glow. */
  dark?: boolean;
}

const COTTAGES = ['#FFF3DC', '#FBE3C4', '#F7F1E8'];
const ROOFS = ['#D9694F', '#C2553F', '#B8664A'];

export const LOOKS: Record<TrainScene, SceneLook> = {
  meadow: {
    sky: ['#6EC3F4', '#A9DEF9', '#E8F7F2'],
    light: { x: 0.8, y: 0.2, r: 1.5, colour: '#FFE27A', glow: 'rgba(255, 238, 160, 0.55)' },
    clouds: '#FFFFFF',
    far: { shape: 'hills', back: '#A8D8C0', front: '#8CCB9B' },
    mid: '#7CC46C',
    near: '#67B656',
    ground: '#58A548',
    groundDark: '#46903A',
    ballast: '#B7A48C',
    rock: '#8E9A78',
    rockDark: '#6C795A',
    midThings: {
      depth: 0.42,
      gap: 3.4,
      size: [2, 3.2],
      things: [
        roundTree(['#4F9F4A', '#5DAF52', '#6FBB58'], '#8BD071'),
        roundTree(['#5DAF52', '#74BF5C'], '#97D67B'),
        house(COTTAGES, ROOFS),
        cow,
        nothing,
        roundTree(['#4F9F4A', '#5DAF52'], '#8BD071'),
      ],
    },
    nearThings: {
      depth: 0.75,
      gap: 3.1,
      size: [1.5, 2.2],
      things: [
        flowers(['#FF7AA2', '#FFD34F', '#FFFFFF', '#B79CFF']),
        cow,
        bush('#4C9A45', '#FF6F7F'),
        pond,
        flowers(['#FFFFFF', '#FFD34F']),
        sheep,
      ],
    },
    weather: 'birds',
  },
  hills: {
    sky: ['#57B0EE', '#9BD6F5', '#FDF2D8'],
    light: { x: 0.2, y: 0.24, r: 1.4, colour: '#FFE07A', glow: 'rgba(255, 232, 150, 0.5)' },
    clouds: '#FFFFFF',
    far: { shape: 'peaks', back: '#9FBFD8', front: '#7FB59B', cap: '#F6FBFF' },
    mid: '#8CC25A',
    near: '#74B04A',
    ground: '#649F3F',
    groundDark: '#528A33',
    ballast: '#B9A58B',
    rock: '#A08D74',
    rockDark: '#7B6A54',
    midThings: {
      depth: 0.4,
      gap: 3.8,
      size: [2.2, 3.8],
      things: [
        windmill,
        pine('#3F8455', '#4F9A62'),
        roundTree(['#7DB148', '#5E9D45'], '#A5CF66'),
        pine('#3F8455', '#4F9A62'),
        house(COTTAGES, ROOFS),
        nothing,
      ],
    },
    nearThings: {
      depth: 0.75,
      gap: 3,
      size: [1.5, 2.3],
      things: [sheep, bush('#5B9A3E'), flowers(['#FF8A3D', '#FFD34F', '#FFFFFF']), sheep, rock('#C9BBA4', '#A08D74')],
    },
    weather: 'birds',
  },
  snow: {
    sky: ['#8FB7E3', '#C6DBF2', '#F7E9EC'],
    light: { x: 0.74, y: 0.3, r: 1.2, colour: '#FFF4DB', glow: 'rgba(255, 244, 220, 0.6)' },
    clouds: '#F6FAFF',
    far: { shape: 'peaks', back: '#B4C9E4', front: '#CBDCF0', cap: '#FFFFFF' },
    mid: '#E3EDF8',
    near: '#F1F6FC',
    ground: '#FFFFFF',
    groundDark: '#D7E4F2',
    ballast: '#C3CEDD',
    rock: '#A9BBD2',
    rockDark: '#8298B5',
    midThings: {
      depth: 0.42,
      gap: 2.5,
      size: [2.4, 4],
      things: [
        pine('#3E7466', '#4C8776', true),
        pine('#3E7466', '#4C8776', true),
        house(['#C9705A', '#B8604E', '#D99A6C'], ['#7A5A50'], true, true),
        pine('#467C6D', '#56927F', true),
        nothing,
      ],
    },
    nearThings: {
      depth: 0.75,
      gap: 4.2,
      size: [1.5, 2.3],
      things: [snowman, bush('#E8F0F9'), nothing, pine('#3E7466', '#4C8776', true), rock('#FFFFFF', '#B9C9DE')],
    },
    weather: 'snow',
  },
  harbour: {
    sky: ['#5A6FC0', '#F29E86', '#FFD9A0'],
    light: { x: 0.68, y: 0.5, r: 1.9, colour: '#FFE9A8', glow: 'rgba(255, 205, 130, 0.65)' },
    clouds: '#FFC2A8',
    far: { shape: 'sea', back: '#5E8FC4', front: '#4478B0' },
    mid: '#4E86BC',
    near: '#E9C894',
    ground: '#DDB67C',
    groundDark: '#C79C62',
    ballast: '#B08F6C',
    rock: '#B98A68',
    rockDark: '#8E654B',
    midThings: {
      depth: 0.3,
      gap: 5,
      size: [1.7, 3.1],
      things: [boat, boat, lighthouse, boat, nothing],
    },
    nearThings: {
      depth: 0.75,
      gap: 3.7,
      size: [1.8, 3.6],
      things: [
        palm,
        house(['#FFB4A2', '#FFE0A3', '#A7D8DE'], ['#C25B4A', '#4C6A9A']),
        palm,
        rock('#D9B48C', '#B98A68'),
        bush('#6FA36B'),
      ],
    },
    weather: 'birds',
    tint: 'rgba(255, 170, 120, 0.13)',
  },
  alps: {
    sky: ['#3F8FE0', '#8CC8F3', '#DDF2FB'],
    light: { x: 0.3, y: 0.18, r: 1.3, colour: '#FFF1A8', glow: 'rgba(255, 246, 190, 0.5)' },
    clouds: '#FFFFFF',
    far: { shape: 'peaks', back: '#8FA9D2', front: '#6E8FC0', cap: '#FFFFFF' },
    mid: '#5FAE6A',
    near: '#6DBE63',
    ground: '#5CAB52',
    groundDark: '#499444',
    ballast: '#A9A9B4',
    rock: '#8D95A8',
    rockDark: '#6A7287',
    midThings: {
      depth: 0.4,
      gap: 3.1,
      size: [2, 3.7],
      things: [
        pine('#2F6F52', '#3C8462'),
        chalet,
        pine('#2F6F52', '#3C8462'),
        nothing,
        pine('#377A5A', '#47916C'),
        chalet,
      ],
    },
    nearThings: {
      depth: 0.75,
      gap: 3.2,
      size: [1.5, 2.4],
      things: [
        goat,
        flowers(['#FFFFFF', '#6E8BFF', '#FFD34F']),
        rock('#C6CCD9', '#8D95A8'),
        cow,
        flowers(['#FF7AA2', '#FFFFFF']),
      ],
    },
    weather: 'petals',
  },
  mist: {
    sky: ['#9FB4C6', '#C9D6DA', '#F0E8DC'],
    light: { x: 0.62, y: 0.3, r: 1.3, colour: '#FFF6E0', glow: 'rgba(255, 246, 224, 0.7)' },
    clouds: '#E9EFF0',
    far: { shape: 'hills', back: '#B7C8CE', front: '#A3BAB9' },
    mid: '#93AFA4',
    near: '#83A390',
    ground: '#77967F',
    groundDark: '#63826D',
    ballast: '#A7A096',
    rock: '#8B9890',
    rockDark: '#6B7A73',
    midThings: {
      depth: 0.4,
      gap: 3.6,
      size: [2.4, 3.8],
      things: [willow, cypress('#6F917F'), nothing, willow, cypress('#7A9B88')],
    },
    nearThings: {
      depth: 0.75,
      gap: 2.8,
      size: [1.5, 2.2],
      things: [reeds, pond, reeds, bush('#6B8C74'), nothing],
    },
  },
  canyon: {
    sky: ['#3FA0D8', '#9AD4E6', '#FFE3B8'],
    light: { x: 0.82, y: 0.22, r: 1.5, colour: '#FFF0B0', glow: 'rgba(255, 232, 160, 0.6)' },
    clouds: '#FFF6E8',
    far: { shape: 'mesas', back: '#E8A67E', front: '#D98158' },
    mid: '#E0A066',
    near: '#E9B377',
    ground: '#DFA365',
    groundDark: '#C98A4E',
    ballast: '#A98264',
    rock: '#C4704A',
    rockDark: '#984F34',
    midThings: {
      depth: 0.4,
      gap: 3.6,
      size: [1.8, 3],
      things: [cactus, rock('#E39A6E', '#B9653F'), nothing, cactus, rock('#E39A6E', '#C4704A')],
    },
    nearThings: {
      depth: 0.75,
      gap: 3.4,
      size: [1.5, 2.5],
      things: [cactus, bush('#A8A35C'), rock('#EBB487', '#C4704A'), nothing, bush('#8F9A55')],
    },
    weather: 'dust',
  },
  night: {
    sky: ['#0B1033', '#1C2459', '#45407E'],
    light: { x: 0.78, y: 0.24, r: 1.3, colour: '#FFF6D8', glow: 'rgba(200, 210, 255, 0.35)', moon: true },
    stars: true,
    clouds: '#3A4380',
    far: { shape: 'city', back: '#2A3270', front: '#1D2456' },
    mid: '#1F3357',
    near: '#1A2C4C',
    ground: '#16263F',
    groundDark: '#101D33',
    ballast: '#3C4460',
    rock: '#39406B',
    rockDark: '#262C50',
    midThings: {
      depth: 0.4,
      gap: 2.7,
      size: [1.8, 3.2],
      things: [
        house(['#33406F', '#3B4A7E'], ['#222B52'], true),
        cypress('#14233F'),
        house(['#33406F', '#2D3864'], ['#1E2649'], true),
        nothing,
        roundTree(['#17294A', '#1B3055'], '#223B66', '#141B36'),
      ],
    },
    nearThings: {
      depth: 0.75,
      gap: 4.4,
      size: [1.6, 2.8],
      things: [streetLamp, bush('#132441'), roundTree(['#122240'], '#1A2F56', '#0E1630'), bush('#132441')],
    },
    weather: 'fireflies',
    tint: 'rgba(24, 30, 92, 0.34)',
    dark: true,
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

/** The sky never changes size or colour during a ride, so its gradients are made once. */
interface Skies {
  key: string;
  sky: CanvasGradient;
  glow: CanvasGradient | null;
}
const skies = new WeakMap<Ctx, Skies>();

/** Sky, distance, hills and everything standing on them. `along` is how far the train has gone, in pixels. */
export function drawBackdrop(c: Ctx, v: View, look: SceneLook, along: number, time: number): void {
  const { w, u, rail } = v;
  const l = look.light;
  const lx = l ? l.x * w : 0;
  const ly = l ? l.y * rail : 0;
  const key = `${look.sky.join()}|${w}|${v.h}`;
  let cached = skies.get(c);
  if (cached?.key !== key) {
    const sky = c.createLinearGradient(0, 0, 0, rail - u);
    look.sky.forEach((colour, i) => sky.addColorStop(i / 2, colour));
    let glow: CanvasGradient | null = null;
    if (l) {
      glow = c.createRadialGradient(lx, ly, l.r * u * 0.6, lx, ly, l.r * u * 5);
      glow.addColorStop(0, l.glow);
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    }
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
  if (l && cached.glow) {
    c.fillStyle = cached.glow;
    c.fillRect(0, 0, w, rail);
    c.fillStyle = l.colour;
    blob(c, lx, ly, l.r * u * 0.62);
    if (l.moon) {
      c.fillStyle = 'rgba(190, 185, 170, 0.35)';
      blob(c, lx - u * 0.25, ly - u * 0.15, u * 0.16);
      blob(c, lx + u * 0.2, ly + u * 0.2, u * 0.22);
      blob(c, lx + u * 0.3, ly - u * 0.32, u * 0.1);
    }
  }
  if (look.clouds) {
    const gap = u * 9;
    const shift = along * 0.035 + time * u * 0.12;
    c.fillStyle = look.clouds;
    for (let i = Math.floor(shift / gap) - 1; i * gap - shift < w + gap; i++) {
      const x = i * gap - shift + rnd(i, 21) * gap * 0.5;
      const y = rail * (0.1 + rnd(i, 22) * 0.3);
      const s = u * (0.55 + rnd(i, 23) * 0.6);
      c.globalAlpha = 0.6 + rnd(i, 24) * 0.3;
      c.beginPath();
      c.ellipse(x, y, s * 1.9, s * 0.42, 0, 0, Math.PI * 2);
      c.ellipse(x - s * 0.6, y - s * 0.35, s * 0.7, s * 0.6, 0, 0, Math.PI * 2);
      c.ellipse(x + s * 0.35, y - s * 0.5, s * 0.85, s * 0.75, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  // Far away.
  const horizon = rail - u * 2.7;
  const { far } = look;
  if (far.shape === 'peaks') {
    peaks(c, v, along * 0.05, horizon + u, u * 5.4, 31, far.back, far.cap);
    if (far.front) hill(c, v, along * 0.12, horizon - u * 0.1, u * 0.7, 4, far.front);
  } else if (far.shape === 'mesas') {
    mesas(c, v, along * 0.05, horizon + u, u * 3.9, 33, far.back);
    mesas(c, v, along * 0.11, horizon + u, u * 2.9, 36, far.front);
  } else if (far.shape === 'sea') {
    c.fillStyle = far.back;
    c.fillRect(0, horizon - u * 0.9, w, v.h);
    c.fillStyle = far.front;
    c.fillRect(0, horizon + u * 0.6, w, v.h);
    // Sunlight on the water.
    c.fillStyle = 'rgba(255, 226, 160, 0.5)';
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

  // The fields.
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

/** Snow, birds, petals, dust or fireflies, in front of the land. */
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
    case 'birds':
      c.strokeStyle = 'rgba(40, 50, 90, 0.55)';
      c.lineWidth = Math.max(1.2, u * 0.05);
      c.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const x = wrap(rnd(i, 5) * w * 1.6 + time * u * (0.5 + rnd(i, 6) * 0.5) - along * 0.06, w * 1.4) - w * 0.2;
        const y = rail * (0.22 + rnd(i, 7) * 0.2) + Math.sin(time * 0.8 + i) * u * 0.3;
        const flap = Math.sin(time * 7 + i * 2) * u * 0.14;
        c.beginPath();
        c.moveTo(x - u * 0.3, y - flap);
        c.quadraticCurveTo(x - u * 0.1, y - u * 0.1, x, y);
        c.quadraticCurveTo(x + u * 0.1, y - u * 0.1, x + u * 0.3, y - flap);
        c.stroke();
      }
      break;
    case 'petals':
    case 'dust':
      c.fillStyle = look.weather === 'dust' ? 'rgba(255, 232, 190, 0.5)' : 'rgba(255, 255, 255, 0.8)';
      for (let i = 0; i < 26; i++) {
        const x = wrap(rnd(i, 2) * w - along * (0.5 + rnd(i, 1) * 0.5) + time * u * 0.4, w + 20) - 10;
        const y = rail * (0.35 + rnd(i, 3) * 0.62) + Math.sin(time * 1.4 + i * 2) * u * 0.35;
        blob(c, x, y, u * (0.03 + rnd(i, 4) * 0.04));
      }
      break;
    case 'fireflies':
      for (let i = 0; i < 22; i++) {
        const x = wrap(rnd(i, 2) * w - along * 0.7 + Math.sin(time * 0.7 + i) * u, w + 20) - 10;
        const y = rail - u * (0.4 + rnd(i, 3) * 2.6) + Math.sin(time * 1.1 + i * 3) * u * 0.3;
        const glow = Math.max(0, Math.sin(time * 1.6 + i * 1.9));
        c.fillStyle = `rgba(210, 255, 140, ${0.16 * glow})`;
        blob(c, x, y, u * 0.24);
        c.fillStyle = `rgba(235, 255, 180, ${0.9 * glow})`;
        blob(c, x, y, u * 0.055);
      }
  }
}
