/**
 * Draws the frogs: poison dart frogs with heavy eyelids and an attitude, in a
 * pose for every moment (sitting, leaping, squashed on landing, croaking).
 */
import type { FrogSkinId } from '../../music/frog';

export interface FrogLook {
  light: string;
  body: string;
  dark: string;
  belly: string;
  /** The markings. */
  spots: string;
  iris: string;
  /** What this one glows like, as "r, g, b". */
  glow: string;
  wears?: 'headband' | 'shades' | 'horns';
  /** See-through, 0–1. */
  ghost?: number;
}

export const LOOKS: Record<FrogSkinId, FrogLook> = {
  volt: {
    light: '#6FD6FF',
    body: '#1E8BFF',
    dark: '#0B3FA8',
    belly: '#123A86',
    spots: '#0A1230',
    iris: '#FFD23D',
    glow: '80, 180, 255',
  },
  toxic: {
    light: '#D8FF5E',
    body: '#86E01E',
    dark: '#2F7A12',
    belly: '#2B5C12',
    spots: '#0F1A08',
    iris: '#FF4D6D',
    glow: '170, 255, 60',
  },
  ninja: {
    light: '#5A6078',
    body: '#2E3246',
    dark: '#151827',
    belly: '#454B63',
    spots: '#1B1E2E',
    iris: '#FF5A4D',
    glow: '255, 80, 80',
    wears: 'headband',
  },
  lava: {
    light: '#5A2A2A',
    body: '#2A1218',
    dark: '#12070B',
    belly: '#4A1A14',
    spots: '#FF6A1F',
    iris: '#FFE14D',
    glow: '255, 110, 30',
    wears: 'horns',
  },
  phantom: {
    light: '#F2E9FF',
    body: '#B9A2FF',
    dark: '#6A4FD0',
    belly: '#8F78E8',
    spots: '#E9DDFF',
    iris: '#4DF0FF',
    glow: '190, 160, 255',
    ghost: 0.72,
  },
  boss: {
    light: '#FFE58A',
    body: '#F0AE1E',
    dark: '#94600A',
    belly: '#A06A10',
    spots: '#1A1420',
    iris: '#FFFFFF',
    glow: '255, 200, 60',
    wears: 'shades',
  },
};

export interface FrogPose {
  /** -1 squashed flat, 0 sitting, 1 stretched out. */
  stretch: number;
  /** 0 folded for sitting, 1 legs flung out behind. */
  legs: number;
  /** Radians; leans into sideways hops. */
  lean: number;
  /** Where the eyes look, each -1 to 1. */
  lookX: number;
  lookY: number;
  /** 1 = eyes shut. */
  blink: number;
  mouth: 'smirk' | 'open' | 'oh';
  /** 0–1: throat puffed out for a croak. */
  throat: number;
  /** 0 = half-shut, unimpressed eyes; 1 = wide open (danger). */
  alarm: number;
}

export const SITTING: FrogPose = {
  stretch: 0,
  legs: 0,
  lean: 0,
  lookX: 0,
  lookY: -0.4,
  blink: 0,
  mouth: 'smirk',
  throat: 0,
  alarm: 0,
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** `x`, `y` is the ground between the feet; `s` is half the frog's width. The frog is about 1.8 `s` tall. */
export function drawFrog(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  pose: FrogPose,
  c: FrogLook = LOOKS.volt,
): void {
  const e = Math.max(0, Math.min(1, pose.legs));
  ctx.save();
  if (c.ghost) ctx.globalAlpha *= c.ghost;
  const full = ctx.globalAlpha;
  ctx.translate(x, y);
  ctx.rotate(pose.lean);
  ctx.scale(s * (1 - pose.stretch * 0.16), s * (1 + pose.stretch * 0.24));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Back legs: folded beside the body, or flung out behind in a leap.
  for (const d of [-1, 1]) {
    const hip = [d * 0.55, -0.32] as const;
    const knee = [d * mix(1.0, 0.98, e), mix(-0.42, 0.12, e)] as const;
    const foot = [d * mix(0.86, 0.72, e), mix(-0.04, 0.82, e)] as const;
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = 0.2;
    line(ctx, knee, foot);
    toes(ctx, foot[0], foot[1], d, mix(0, 1.3, e), c.dark);
    ctx.lineWidth = 0.5;
    line(ctx, hip, knee);
    ctx.strokeStyle = c.body;
    ctx.lineWidth = 0.4;
    line(ctx, hip, knee);
  }

  // Body and head in one soft shape.
  const g = ctx.createLinearGradient(0, -1.45, 0, 0);
  g.addColorStop(0, c.light);
  g.addColorStop(0.45, c.body);
  g.addColorStop(1, c.dark);
  ctx.beginPath();
  ctx.moveTo(0, 0.02);
  ctx.bezierCurveTo(0.72, 0.02, 0.92, -0.28, 0.86, -0.62);
  ctx.bezierCurveTo(1.0, -0.78, 1.0, -1.06, 0.82, -1.22);
  ctx.bezierCurveTo(0.62, -1.4, 0.3, -1.42, 0, -1.42);
  ctx.bezierCurveTo(-0.3, -1.42, -0.62, -1.4, -0.82, -1.22);
  ctx.bezierCurveTo(-1.0, -1.06, -1.0, -0.78, -0.86, -0.62);
  ctx.bezierCurveTo(-0.92, -0.28, -0.72, 0.02, 0, 0.02);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Belly.
  ctx.fillStyle = c.belly;
  oval(ctx, 0, -0.26, 0.6, 0.46);
  // Warning markings: big blotches, like a real dart frog.
  ctx.fillStyle = c.spots;
  for (const [sx, sy, rx, ry, a] of [
    [-0.12, -1.28, 0.2, 0.11, 0.3],
    [0.3, -1.18, 0.11, 0.08, -0.4],
    [0.8, -0.95, 0.13, 0.2, 0.2],
    [-0.84, -1.0, 0.12, 0.17, -0.2],
    [0.76, -0.42, 0.13, 0.2, 0.3],
    [-0.74, -0.4, 0.16, 0.13, 0.5],
    [-0.62, -0.68, 0.08, 0.06, 0],
    [0.55, -0.12, 0.1, 0.06, 0],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  oval(ctx, -0.3, -1.35, 0.2, 0.035);
  ctx.restore();

  // Throat, puffed out to sing.
  if (pose.throat > 0.02) {
    const t = pose.throat;
    const tg = ctx.createRadialGradient(-0.1, -0.74, 0.05, 0, -0.62, 0.55);
    tg.addColorStop(0, c.light);
    tg.addColorStop(1, c.body);
    ctx.fillStyle = tg;
    oval(ctx, 0, -0.62 + 0.04 * t, 0.36 + 0.24 * t, 0.12 + 0.28 * t);
    ctx.strokeStyle = c.dark;
    ctx.globalAlpha = 0.3 * full;
    ctx.lineWidth = 0.03;
    ctx.stroke();
    ctx.globalAlpha = full;
  }

  // Front legs.
  for (const d of [-1, 1]) {
    const shoulder = [d * 0.6, -0.5] as const;
    const hand = [d * mix(0.46, 1.12, e), mix(-0.02, -0.92, e)] as const;
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = 0.2;
    line(ctx, shoulder, hand);
    ctx.strokeStyle = c.body;
    ctx.lineWidth = 0.13;
    line(ctx, shoulder, hand);
    toes(ctx, hand[0], hand[1], d, e > 0.5 ? -0.9 : 0, c.dark, 0.75);
  }

  // Face.
  const ink = '#05070F';
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 0.055;
  if (pose.mouth === 'smirk') {
    // Up at one side only.
    ctx.beginPath();
    ctx.moveTo(-0.44, -0.84);
    ctx.quadraticCurveTo(0.12, -0.74, 0.54, -1.0);
    ctx.stroke();
  } else if (pose.mouth === 'open') {
    ctx.beginPath();
    ctx.moveTo(-0.5, -1);
    ctx.quadraticCurveTo(0, -0.94, 0.5, -1);
    ctx.quadraticCurveTo(0.34, -0.56, 0, -0.56);
    ctx.quadraticCurveTo(-0.34, -0.56, -0.5, -1);
    ctx.fillStyle = '#7A2B3A';
    ctx.fill();
    ctx.fillStyle = '#FF8E9B';
    oval(ctx, 0, -0.65, 0.2, 0.08);
  } else {
    ctx.fillStyle = '#7A2B3A';
    oval(ctx, 0, -0.84, 0.13, 0.12);
  }
  ctx.fillStyle = ink;
  oval(ctx, -0.09, -1.1, 0.025, 0.02);
  oval(ctx, 0.09, -1.1, 0.025, 0.02);

  // Eyes on top of the head.
  for (const d of [-1, 1]) {
    const ex = d * 0.5;
    const ey = -1.42;
    ctx.fillStyle = c.body;
    oval(ctx, ex, ey, 0.34, 0.33);
    ctx.fillStyle = c.iris;
    oval(ctx, ex, ey, 0.25, 0.25);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#05070F';
    // A frog's pupil lies on its side; wide awake, it fills out.
    oval(ctx, ex + pose.lookX * 0.08, ey + 0.02 + pose.lookY * 0.04, 0.16, 0.08 + 0.08 * pose.alarm);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    oval(ctx, ex - 0.08, ey - 0.05, 0.045, 0.045);
    ctx.restore();
    // Heavy lids, slanting in: not impressed.
    const lid = pose.blink > 0.6 ? 0.3 : -0.06 - 0.2 * pose.alarm;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, ey, 0.28, 0.28, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = c.dark;
    ctx.beginPath();
    ctx.moveTo(ex - 0.4, ey - 0.5);
    ctx.lineTo(ex + 0.4, ey - 0.5);
    ctx.lineTo(ex + 0.3, ey + lid + (d > 0 ? -0.05 : 0.07));
    ctx.lineTo(ex - 0.3, ey + lid + (d > 0 ? 0.07 : -0.05));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (c.wears === 'headband') {
    ctx.strokeStyle = '#E5323E';
    ctx.lineWidth = 0.15;
    ctx.beginPath();
    ctx.moveTo(-0.9, -1.1);
    ctx.quadraticCurveTo(0, -1.3, 0.9, -1.1);
    ctx.stroke();
    ctx.lineWidth = 0.1;
    ctx.beginPath();
    ctx.moveTo(0.88, -1.1);
    ctx.quadraticCurveTo(1.2, -1.2, 1.42, -1.0 - pose.stretch * 0.4);
    ctx.moveTo(0.88, -1.08);
    ctx.quadraticCurveTo(1.15, -1.0, 1.3, -0.78 - pose.stretch * 0.4);
    ctx.stroke();
  } else if (c.wears === 'shades') {
    ctx.fillStyle = '#0B0D18';
    ctx.strokeStyle = '#0B0D18';
    ctx.lineWidth = 0.08;
    line(ctx, [-0.2, -1.46], [0.2, -1.46]);
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(d * 0.18, -1.58);
      ctx.lineTo(d * 0.86, -1.6);
      ctx.quadraticCurveTo(d * 0.84, -1.2, d * 0.5, -1.2);
      ctx.quadraticCurveTo(d * 0.22, -1.22, d * 0.18, -1.58);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 0.05;
    line(ctx, [-0.68, -1.48], [-0.5, -1.32]);
    line(ctx, [0.36, -1.48], [0.54, -1.32]);
  } else if (c.wears === 'horns') {
    ctx.fillStyle = '#FFB35C';
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(d * 0.1, -1.36);
      ctx.quadraticCurveTo(d * 0.12, -1.72, d * 0.3, -1.86);
      ctx.quadraticCurveTo(d * 0.3, -1.6, d * 0.32, -1.38);
      ctx.fill();
    }
  }
  ctx.restore();
}

function line(ctx: CanvasRenderingContext2D, a: readonly [number, number], b: readonly [number, number]) {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Three round toes, pointing outwards (turned by `turn`). */
function toes(ctx: CanvasRenderingContext2D, x: number, y: number, d: number, turn: number, colour: string, size = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(d * size, size);
  ctx.rotate(turn);
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = 0.08;
  for (const a of [-0.25, 0.2, 0.7]) {
    const tx = Math.cos(a) * 0.24;
    const ty = Math.sin(a) * 0.13;
    line(ctx, [0, 0], [tx, ty]);
    oval(ctx, tx, ty, 0.06, 0.055);
  }
  ctx.restore();
}
