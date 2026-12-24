/**
 * Draws a frog on a canvas, with a pose for every moment of the game: sitting,
 * leaping, squashed on landing, singing (throat puffed out), blinking.
 */
export interface FrogColours {
  light: string;
  body: string;
  dark: string;
  belly: string;
}

export const PIP: FrogColours = { light: '#D3F56B', body: '#9BDB3F', dark: '#4F9A2B', belly: '#FFF6CF' };
/** The choir on the far bank. */
export const CHOIR_COLOURS: readonly FrogColours[] = [
  { light: '#FFD08A', body: '#FF9F45', dark: '#C4632A', belly: '#FFF1D6' },
  { light: '#9BE7F2', body: '#4FBFDA', dark: '#23809F', belly: '#EAFBFF' },
  { light: '#FFF0A0', body: '#F2CF3E', dark: '#B08A1C', belly: '#FFFBE6' },
  { light: '#F3B5E6', body: '#D77BCB', dark: '#944A92', belly: '#FFECFA' },
];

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
  mouth: 'smile' | 'open' | 'oh';
  /** 0–1: throat puffed out for a croak. */
  throat: number;
}

export const SITTING: FrogPose = {
  stretch: 0,
  legs: 0,
  lean: 0,
  lookX: 0,
  lookY: -0.4,
  blink: 0,
  mouth: 'smile',
  throat: 0,
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** `x`, `y` is the ground between the feet; `s` is half the frog's width. The frog is about 1.8 `s` tall. */
export function drawFrog(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  pose: FrogPose,
  c: FrogColours = PIP,
): void {
  const e = Math.max(0, Math.min(1, pose.legs));
  ctx.save();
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
  // Shine and spots on the head.
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  oval(ctx, -0.12, -1.33, 0.3, 0.07);
  ctx.fillStyle = c.dark;
  ctx.globalAlpha = 0.35;
  oval(ctx, 0.76, -0.5, 0.1, 0.07);
  oval(ctx, 0.68, -0.32, 0.07, 0.05);
  oval(ctx, -0.74, -0.46, 0.09, 0.07);
  ctx.globalAlpha = 1;
  ctx.restore();

  // Throat, puffed out to sing.
  if (pose.throat > 0.02) {
    const t = pose.throat;
    const tg = ctx.createRadialGradient(-0.1, -0.74, 0.05, 0, -0.62, 0.55);
    tg.addColorStop(0, '#FFFFFF');
    tg.addColorStop(1, c.belly);
    ctx.fillStyle = tg;
    oval(ctx, 0, -0.62 + 0.04 * t, 0.36 + 0.24 * t, 0.12 + 0.28 * t);
    ctx.strokeStyle = c.dark;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 0.03;
    ctx.stroke();
    ctx.globalAlpha = 1;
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
  ctx.fillStyle = '#FF8E8E';
  ctx.globalAlpha = 0.45;
  oval(ctx, -0.68, -0.86, 0.14, 0.09);
  oval(ctx, 0.68, -0.86, 0.14, 0.09);
  ctx.globalAlpha = 1;
  const ink = '#23351A';
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 0.055;
  if (pose.mouth === 'smile') {
    ctx.beginPath();
    ctx.moveTo(-0.52, -0.98);
    ctx.quadraticCurveTo(0, -0.66, 0.52, -0.98);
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
    ctx.fillStyle = c.light;
    ctx.globalAlpha = 0.7;
    oval(ctx, ex, ey - 0.1, 0.24, 0.18);
    ctx.globalAlpha = 1;
    if (pose.blink > 0.6) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.06;
      ctx.beginPath();
      ctx.arc(ex, ey - 0.06, 0.2, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = '#FFFFFF';
    oval(ctx, ex, ey, 0.255, 0.255);
    const px = ex + pose.lookX * 0.08;
    const py = ey + pose.lookY * 0.07;
    ctx.fillStyle = '#1B1F3B';
    oval(ctx, px, py, 0.17, 0.18);
    ctx.fillStyle = '#FFFFFF';
    oval(ctx, px - 0.06, py - 0.07, 0.06, 0.06);
    oval(ctx, px + 0.06, py + 0.06, 0.028, 0.028);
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
