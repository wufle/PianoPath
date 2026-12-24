/** Small canvas helpers shared by the Chord Chef pictures. */
import type { Role } from '../../music/chef';

export const INK = '#1B1F3B';
export const FONT = "'Bricolage Grotesque', 'Figtree', system-ui, sans-serif";

/** The chord-tone colours from the Chord finder, the same in every skin. */
export const ROLE_COLOURS: Record<Role, string> = {
  root: '#F2B544',
  third: '#3FAE9A',
  fifth: '#9283E6',
  seventh: '#EC7489',
};

/** Mix two #rrggbb colours: 0 = all `a`, 1 = all `b`. */
export function mix(a: string, b: string, t: number): string {
  const n = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  const part = (i: number) =>
    Math.round(n(a, i) + (n(b, i) - n(a, i)) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${part(0)}${part(1)}${part(2)}`;
}
export const lighter = (c: string, t: number) => mix(c, '#ffffff', t);
export const darker = (c: string, t: number) => mix(c, INK, t);

export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeOut = (t: number) => 1 - (1 - clamp(t)) ** 3;
export const easeInOut = (t: number) => {
  const x = clamp(t);
  return x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2;
};
/** Overshoots a little, then settles. */
export const easeBack = (t: number) => {
  const x = clamp(t) - 1;
  return 1 + 2.7 * x ** 3 + 1.7 * x ** 2;
};

type Ctx = CanvasRenderingContext2D;

export function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0): void {
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

export function box(c: Ctx, x: number, y: number, w: number, h: number, r: number | number[], fill: string): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}

/** Fill an SVG-style path. */
export function shape(c: Ctx, d: string, fill: string): void {
  c.fillStyle = fill;
  c.fill(path(d));
}

export function stroke(c: Ctx, d: string, colour: string, width: number): void {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.stroke(path(d));
}

const paths = new Map<string, Path2D>();
function path(d: string): Path2D {
  let p = paths.get(d);
  // Only fixed drawings are worth keeping; moving ones would fill the map up.
  if (!p) {
    p = new Path2D(d);
    if (paths.size < 400) paths.set(d, p);
  }
  return p;
}

export function star(c: Ctx, x: number, y: number, r: number, fill: string, rot = 0): void {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i * Math.PI) / 4;
    const d = i % 2 === 0 ? r : r * 0.32;
    c.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

export function heart(c: Ctx, x: number, y: number, r: number, fill: string): void {
  c.beginPath();
  c.moveTo(x, y + r * 0.9);
  c.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.8, y - r * 1.2, x, y - r * 0.4);
  c.bezierCurveTo(x + r * 0.8, y - r * 1.2, x + r * 1.5, y - r * 0.1, x, y + r * 0.9);
  c.fillStyle = fill;
  c.fill();
}

export function sun(c: Ctx, x: number, y: number, r: number, spin = 0): void {
  c.strokeStyle = '#FFB020';
  c.lineWidth = r * 0.28;
  c.lineCap = 'round';
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = spin + (i * Math.PI) / 4;
    c.moveTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95);
    c.lineTo(x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 1.25);
  }
  c.stroke();
  oval(c, x, y, r * 0.66, r * 0.66, '#FFC23D');
}

export function rainCloud(c: Ctx, x: number, y: number, r: number): void {
  c.strokeStyle = '#5AB8FF';
  c.lineWidth = r * 0.24;
  c.lineCap = 'round';
  c.beginPath();
  for (const dx of [-0.5, 0.05, 0.6]) {
    c.moveTo(x + dx * r, y + r * 0.62);
    c.lineTo(x + (dx - 0.14) * r, y + r * 1.05);
  }
  c.stroke();
  const grey = '#8FA3C4';
  oval(c, x - r * 0.5, y + r * 0.05, r * 0.5, r * 0.42, grey);
  oval(c, x + r * 0.55, y + r * 0.08, r * 0.48, r * 0.4, grey);
  oval(c, x, y - r * 0.3, r * 0.6, r * 0.58, grey);
  box(c, x - r * 0.6, y - r * 0.05, r * 1.25, r * 0.52, r * 0.24, grey);
}

export function musicNote(c: Ctx, x: number, y: number, r: number, fill: string): void {
  oval(c, x - r * 0.3, y + r * 0.6, r * 0.42, r * 0.32, fill, -0.35);
  c.fillStyle = fill;
  c.fillRect(x + r * 0.0, y - r * 0.8, r * 0.16, r * 1.4);
  c.beginPath();
  c.moveTo(x, y - r * 0.8);
  c.quadraticCurveTo(x + r * 0.75, y - r * 0.55, x + r * 0.6, y + r * 0.1);
  c.quadraticCurveTo(x + r * 0.5, y - r * 0.3, x, y - r * 0.35);
  c.fill();
}
