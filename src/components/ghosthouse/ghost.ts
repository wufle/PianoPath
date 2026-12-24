/** Draws the ghosts of Ghost House onto a canvas: one ragged body, many moods and residents. */
import type { Hat } from '../../music/ghosthouse';

export type GhostMood = 'sleep' | 'peek' | 'awake' | 'grump' | 'giggle' | 'shock' | 'cry' | 'drowsy' | 'happy';

export interface GhostPose {
  x: number;
  y: number;
  /** Half its width, in pixels. */
  r: number;
  /** Seconds, for the wobble (offset it per ghost so they don't move together). */
  t: number;
  mood: GhostMood;
  hat?: Hat | 'beanie';
  /** Colour of the glow, the eyes and the shaded side. */
  tint?: string;
  alpha?: number;
  /** Where it looks: -1 left, 1 right. */
  look?: number;
  /** Stretch: above 1 is tall and thin, below 1 is squashed. */
  stretch?: number;
  /** Lean in radians. */
  lean?: number;
  /** Arms: 0 down, 1 up in the air. */
  arms?: number;
  /** One, two or three. */
  eyes?: 1 | 2 | 3;
  horns?: boolean;
}

const VOID = '#0A0714';
const TOOTH = '#F1F6E4';
const TAU = Math.PI * 2;

/** Mix a #rrggbb colour with white (amount 0–1) or, with a negative amount, with near-black. */
export function tone(hex: string, amount: number, alpha = 1): string {
  const n = parseInt(hex.slice(1), 16);
  const to = amount >= 0 ? [255, 255, 255] : [10, 7, 20];
  const a = Math.abs(amount);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (to[i]! - v) * a));
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;
}

/** The body: a narrow skull running down into torn, drifting strips. Around (0, 0), half-width 1. */
function shroud(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.beginPath();
  ctx.moveTo(-0.92, 0.95);
  ctx.bezierCurveTo(-1.0, 0.45, -0.72, 0.2, -0.76, -0.3);
  ctx.bezierCurveTo(-0.8, -0.95, -0.42, -1.24, 0, -1.24);
  ctx.bezierCurveTo(0.42, -1.24, 0.8, -0.95, 0.76, -0.3);
  ctx.bezierCurveTo(0.72, 0.2, 1.0, 0.45, 0.92, 0.95);
  const strips = 5;
  const w = 1.84 / strips;
  for (let i = 0; i < strips; i++) {
    const x = 0.92 - i * w;
    const sway = Math.sin(t * 2.1 + i * 1.7) * 0.1;
    const long = 1.5 + ((i * 37) % 5) * 0.09;
    ctx.quadraticCurveTo(x - w * 0.1 + sway * 0.5, 1.2, x - w * 0.4 + sway, long);
    ctx.quadraticCurveTo(x - w * 0.62, 1.15, x - w, i === strips - 1 ? 0.95 : 1.02);
  }
  ctx.closePath();
}

/** A thin arm ending in claws. */
function arm(ctx: CanvasRenderingContext2D, side: number, up: number, t: number, colour: string): void {
  ctx.save();
  ctx.translate(side * 0.68, 0.12);
  ctx.rotate(side * (0.75 - up * 1.75) + Math.sin(t * 2.6 + side) * 0.07);
  ctx.strokeStyle = colour;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.17;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(side * 0.38, 0.12, side * 0.66, -0.06);
  ctx.stroke();
  ctx.lineWidth = 0.07;
  for (let k = -1; k <= 1; k++) {
    const twitch = Math.sin(t * 5 + k * 2 + side) * 0.03;
    ctx.beginPath();
    ctx.moveTo(side * 0.66, -0.06);
    ctx.lineTo(side * 0.86, -0.06 + k * 0.13 + twitch);
    ctx.lineTo(side * 1.0, 0.03 + k * 0.17 + twitch);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawGhost(ctx: CanvasRenderingContext2D, g: GhostPose): void {
  const { r, t, mood } = g;
  const tint = g.tint ?? '#8FE3C8';
  const look = g.look ?? 0;
  const stretch = g.stretch ?? 1;
  const alpha = g.alpha ?? 1;
  if (alpha <= 0.01) return;
  const angry = mood === 'grump' || mood === 'shock' || mood === 'cry';
  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.rotate(g.lean ?? 0);
  ctx.scale(r / Math.sqrt(stretch), r * stretch);
  ctx.globalAlpha *= alpha;

  // Cold light around it.
  const halo = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 2.1);
  halo.addColorStop(0, tone(tint, 0, angry ? 0.42 : 0.24));
  halo.addColorStop(1, tone(tint, 0, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(-2.2, -2.2, 4.4, 4.4);

  const arms = g.arms ?? (mood === 'shock' ? 1 : mood === 'grump' ? 0.8 : 0.08);
  for (const side of [-1, 1]) arm(ctx, side, arms, t, tone(tint, 0.15, 0.9));

  if (g.horns)
    for (const s of [-1, 1]) {
      ctx.fillStyle = tone(tint, -0.55);
      ctx.beginPath();
      ctx.moveTo(s * 0.62, -0.78);
      ctx.quadraticCurveTo(s * 1.12, -1.2, s * 0.86, -1.82);
      ctx.quadraticCurveTo(s * 0.72, -1.3, s * 0.22, -1.14);
      ctx.fill();
    }

  shroud(ctx, t);
  const body = ctx.createLinearGradient(0, -1.24, 0, 1.75);
  body.addColorStop(0, tone(tint, 0.62));
  body.addColorStop(0.4, tone(tint, 0.18, 0.96));
  body.addColorStop(0.75, tone(tint, -0.38, 0.85));
  body.addColorStop(1, tone(tint, -0.6, 0.05));
  ctx.fillStyle = body;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Folds, a sunken chest, and a lit edge.
  ctx.strokeStyle = tone(tint, -0.55, 0.45);
  ctx.lineWidth = 0.06;
  for (const x of [-0.5, -0.12, 0.3, 0.58]) {
    ctx.beginPath();
    ctx.moveTo(x * 0.8, 0.42);
    ctx.quadraticCurveTo(x * 1.1 + Math.sin(t * 1.8 + x * 5) * 0.06, 0.9, x * 1.25, 1.6);
    ctx.stroke();
  }
  const shade = ctx.createLinearGradient(-0.9, 0, 0.9, 0);
  shade.addColorStop(0, tone(tint, 0.6, 0.35));
  shade.addColorStop(0.35, tone(tint, 0, 0));
  shade.addColorStop(1, tone(tint, -0.8, 0.5));
  ctx.fillStyle = shade;
  ctx.fillRect(-1.1, -1.3, 2.2, 3.2);
  ctx.restore();

  face(ctx, mood, t, look, tint, g.eyes ?? 2, g.hat === 'doll');
  if (g.hat && g.hat !== 'none') hat(ctx, g.hat, t);
  ctx.restore();
}

/** A row of uneven teeth along a curve: `y(x)` for x from -1 to 1. */
function teeth(ctx: CanvasRenderingContext2D, x: number, w: number, y: (k: number) => number, len: number, n: number) {
  ctx.fillStyle = TOOTH;
  for (let i = 0; i < n; i++) {
    const a = -1 + (i / n) * 2;
    const b = -1 + ((i + 1) / n) * 2;
    const m = (a + b) / 2;
    const l = len * (0.75 + ((i * 13) % 4) * 0.14) * (1 - Math.abs(m) * 0.35);
    ctx.beginPath();
    ctx.moveTo(x + a * w, y(a));
    ctx.lineTo(x + m * w, y(m) + l);
    ctx.lineTo(x + b * w, y(b));
    ctx.fill();
  }
}

function face(
  ctx: CanvasRenderingContext2D,
  mood: GhostMood,
  t: number,
  look: number,
  tint: string,
  eyes: 1 | 2 | 3,
  doll: boolean,
): void {
  const fx = look * 0.13;
  const ey = -0.42;
  const spots: [number, number, number][] =
    eyes === 1
      ? [[0, -0.02, 1.5]]
      : eyes === 3
        ? [
            [-0.34, 0.06, 0.85],
            [0.34, 0.06, 0.85],
            [0, -0.34, 0.8],
          ]
        : [
            [-0.33, 0, 1],
            [0.33, 0, 1],
          ];
  const glow = mood === 'grump' || mood === 'cry' ? '#FF4B3A' : mood === 'shock' ? '#FF4B3A' : tone(tint, 0.5);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  /** A dark hollow, with something lit at the back of it. */
  const socket = (i: number, rx: number, ry: number, pupil: number) => {
    const [dx, dy, k] = spots[i]!;
    const x = fx + dx;
    const y = ey + dy;
    ctx.fillStyle = VOID;
    ctx.beginPath();
    ctx.ellipse(x, y, rx * k, ry * k, dx * 0.35, 0, TAU);
    ctx.fill();
    if (doll && i === 1) {
      // Dolly's other eye is a button.
      ctx.fillStyle = '#B5303C';
      ctx.beginPath();
      ctx.arc(x, y, 0.17, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = VOID;
      ctx.lineWidth = 0.035;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x - 0.07, y - 0.07 * s);
        ctx.lineTo(x + 0.07, y + 0.07 * s);
        ctx.stroke();
      }
      return;
    }
    if (!pupil) return;
    const px = x + look * 0.06;
    const flick = 1 + Math.sin(t * 9 + i) * 0.06;
    ctx.save();
    ctx.globalAlpha *= 0.35;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, y, pupil * 1.9 * k * flick, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, y, pupil * k * flick, 0, TAU);
    ctx.fill();
  };
  /** Shut: a hollow with a heavy lid. */
  const shut = (i: number) => {
    const [dx, dy, k] = spots[i]!;
    ctx.fillStyle = tone(tint, -0.5, 0.6);
    ctx.beginPath();
    ctx.ellipse(fx + dx, ey + dy, 0.21 * k, 0.17 * k, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = VOID;
    ctx.lineWidth = 0.065;
    ctx.beginPath();
    ctx.moveTo(fx + dx - 0.19 * k, ey + dy + 0.03);
    ctx.quadraticCurveTo(fx + dx, ey + dy + 0.13 * k, fx + dx + 0.19 * k, ey + dy + 0.03);
    ctx.stroke();
  };
  const all = (f: (i: number) => void) => spots.forEach((_, i) => f(i));
  /** Scowl: the lid cuts across the top of the eye. */
  const scowl = () => {
    if (eyes === 1) return;
    ctx.fillStyle = tone(tint, 0.3);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(fx + s * 0.66, ey - 0.44);
      ctx.lineTo(fx + s * 0.62, ey - 0.16);
      ctx.lineTo(fx + s * 0.06, ey + 0.02);
      ctx.lineTo(fx + s * 0.08, ey - 0.36);
      ctx.fill();
    }
  };
  /** A grin that's much too wide. */
  const grin = (w: number, open: number, n: number) => {
    const y = ey + 0.42;
    const upper = (k: number) => y + (1 - k * k) * 0.12;
    const lower = (k: number) => y + (1 - k * k) * (0.12 + open);
    ctx.fillStyle = VOID;
    ctx.beginPath();
    ctx.moveTo(fx - w, y);
    ctx.quadraticCurveTo(fx, y + 0.24, fx + w, y);
    ctx.quadraticCurveTo(fx, y + 0.24 + open * 2, fx - w, y);
    ctx.fill();
    teeth(ctx, fx, w * 0.94, upper, open * 0.52, n);
    teeth(ctx, fx, w * 0.8, (k) => lower(k) - 0.02, -open * 0.45, n - 1);
  };

  switch (mood) {
    case 'sleep': {
      all(shut);
      // Stitched up, mostly. It still snores.
      const breath = 0.5 + 0.5 * Math.sin(t * 1.6);
      ctx.fillStyle = VOID;
      ctx.beginPath();
      ctx.ellipse(fx, ey + 0.55, 0.2 + breath * 0.03, 0.05 + breath * 0.09, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = tone(tint, 0.35);
      ctx.lineWidth = 0.035;
      for (const k of [-0.12, 0, 0.12]) {
        ctx.beginPath();
        ctx.moveTo(fx + k, ey + 0.42);
        ctx.lineTo(fx + k + 0.02, ey + 0.7);
        ctx.stroke();
      }
      break;
    }
    case 'peek':
      shut(0);
      if (spots[1]) socket(1, 0.22, 0.24, 0.07);
      ctx.strokeStyle = VOID;
      ctx.lineWidth = 0.06;
      ctx.beginPath();
      ctx.moveTo(fx - 0.2, ey + 0.56);
      ctx.lineTo(fx + 0.2, ey + 0.52);
      ctx.stroke();
      break;
    case 'drowsy':
      all((i) => socket(i, 0.2, 0.1, 0.05));
      ctx.fillStyle = VOID;
      ctx.beginPath();
      ctx.ellipse(fx, ey + 0.56, 0.12, 0.1, 0, 0, TAU);
      ctx.fill();
      break;
    case 'awake':
      all((i) => socket(i, 0.21, 0.27, 0.07));
      ctx.fillStyle = VOID;
      ctx.beginPath();
      ctx.ellipse(fx, ey + 0.6, 0.13, 0.17, 0, 0, TAU);
      ctx.fill();
      break;
    case 'grump':
      all((i) => socket(i, 0.25, 0.28, 0.09));
      scowl();
      grin(0.58, 0.32 + Math.sin(t * 3) * 0.05, 7);
      break;
    case 'giggle':
      all((i) => socket(i, 0.23, 0.13, 0.055));
      grin(0.6, 0.2 + Math.abs(Math.sin(t * 13)) * 0.16, 8);
      break;
    case 'shock':
      all((i) => socket(i, 0.25, 0.36, 0.045));
      ctx.fillStyle = VOID;
      ctx.beginPath();
      ctx.ellipse(fx, ey + 0.8, 0.38, 0.44, 0, 0, TAU);
      ctx.fill();
      // Far too many teeth.
      teeth(ctx, fx, 0.33, (k) => ey + 0.8 - 0.42 * Math.sqrt(1 - k * k * 0.72), 0.2, 7);
      teeth(ctx, fx, 0.33, (k) => ey + 0.8 + 0.42 * Math.sqrt(1 - k * k * 0.72), -0.2, 6);
      break;
    case 'cry': {
      // Screaming, with black running from its eyes.
      all((i) => socket(i, 0.23, 0.26, 0.06));
      ctx.strokeStyle = VOID;
      for (const [dx] of spots)
        for (const q of [-0.09, 0.07]) {
          const len = 0.55 + 0.2 * Math.sin(t * 1.7 + dx * 4 + q * 20);
          ctx.lineWidth = 0.07;
          ctx.beginPath();
          ctx.moveTo(fx + dx + q, ey + 0.1);
          ctx.quadraticCurveTo(fx + dx * 1.2 + q, ey + 0.35, fx + dx * 1.15 + q, ey + 0.2 + len);
          ctx.stroke();
        }
      const m = 0.36 + Math.sin(t * 21) * 0.04;
      ctx.fillStyle = VOID;
      ctx.beginPath();
      ctx.ellipse(fx, ey + 0.72, 0.29, m, 0, 0, TAU);
      ctx.fill();
      teeth(ctx, fx, 0.23, () => ey + 0.72 - m * 0.75, 0.12, 5);
      teeth(ctx, fx, 0.2, () => ey + 0.72 + m * 0.8, -0.1, 4);
      break;
    }
    case 'happy':
      // As friendly as it gets: half-shut eyes and a grin that knows something.
      all((i) => socket(i, 0.23, 0.24, 0.075));
      ctx.fillStyle = tone(tint, 0.42);
      for (const [dx, dy, k] of spots) {
        ctx.beginPath();
        ctx.moveTo(fx + dx - 0.27 * k, ey + dy - 0.28 * k);
        ctx.lineTo(fx + dx + 0.27 * k, ey + dy - 0.28 * k);
        ctx.lineTo(fx + dx + 0.27 * k, ey + dy - (dx > 0 ? 0.1 : 0.01));
        ctx.lineTo(fx + dx - 0.27 * k, ey + dy - (dx > 0 ? 0.01 : 0.1));
        ctx.fill();
      }
      ctx.save();
      ctx.translate(fx, ey + 0.55);
      ctx.rotate(-0.1);
      ctx.translate(-fx, -ey - 0.55);
      grin(0.46, 0.15, 7);
      ctx.restore();
      break;
  }
}

function hat(ctx: CanvasRenderingContext2D, kind: Exclude<GhostPose['hat'], 'none' | undefined>, t: number): void {
  const fill = (c: string) => {
    ctx.fillStyle = c;
    ctx.fill();
  };
  const oval = (x: number, y: number, rx: number, ry: number, c: string, rot = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
    fill(c);
  };
  switch (kind) {
    case 'beanie':
      ctx.beginPath();
      ctx.moveTo(-0.74, -0.78);
      ctx.bezierCurveTo(-0.8, -1.55, 0.8, -1.55, 0.74, -0.78);
      ctx.closePath();
      fill('#3A3F55');
      ctx.beginPath();
      ctx.roundRect(-0.8, -0.96, 1.6, 0.28, 0.1);
      fill('#59607D');
      break;
    case 'chandelier':
      // Still wearing it.
      ctx.strokeStyle = '#C98B3A';
      ctx.lineWidth = 0.09;
      ctx.beginPath();
      ctx.ellipse(0, -1.02, 1.0, 0.2, -0.1, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-0.7, -1.1);
      ctx.lineTo(-0.05, -1.75);
      ctx.lineTo(0.7, -1.22);
      ctx.stroke();
      for (const [x, y] of [
        [-0.96, -0.95],
        [-0.42, -0.82],
        [0.35, -0.86],
        [0.97, -1.12],
      ] as const) {
        const f = Math.sin(t * 12 + x * 9) * 0.03;
        ctx.beginPath();
        ctx.roundRect(x - 0.07, y - 0.36, 0.14, 0.34, 0.03);
        fill('#EDE3C8');
        oval(x, y - 0.46 - f, 0.07, 0.13 + f, '#FFB547');
        ctx.beginPath();
        ctx.moveTo(x - 0.06, y + 0.06);
        ctx.lineTo(x, y + 0.28);
        ctx.lineTo(x + 0.06, y + 0.06);
        fill('#BFE8F5');
      }
      break;
    case 'cap':
      ctx.beginPath();
      ctx.moveTo(-0.52, -1.02);
      ctx.lineTo(-0.48, -1.28);
      ctx.lineTo(0.48, -1.28);
      ctx.lineTo(0.52, -1.02);
      ctx.quadraticCurveTo(0, -1.2, -0.52, -1.02);
      fill('#2B2F63');
      ctx.beginPath();
      ctx.moveTo(-0.95, -1.34);
      ctx.lineTo(0, -1.62);
      ctx.lineTo(0.95, -1.34);
      ctx.lineTo(0, -1.08);
      ctx.closePath();
      fill('#3D4387');
      ctx.strokeStyle = '#FFC23D';
      ctx.lineWidth = 0.06;
      ctx.beginPath();
      ctx.moveTo(0, -1.35);
      ctx.lineTo(0.7, -1.28);
      ctx.lineTo(0.72 + Math.sin(t * 2) * 0.05, -0.85);
      ctx.stroke();
      // Round spectacles.
      ctx.strokeStyle = '#C98B3A';
      ctx.lineWidth = 0.05;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(s * 0.33, -0.42, 0.28, 0, TAU);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-0.07, -0.42);
      ctx.lineTo(0.07, -0.42);
      ctx.stroke();
      // One lens is cracked.
      ctx.lineWidth = 0.025;
      ctx.beginPath();
      ctx.moveTo(0.5, -0.64);
      ctx.lineTo(0.34, -0.46);
      ctx.lineTo(0.42, -0.34);
      ctx.lineTo(0.22, -0.2);
      ctx.stroke();
      break;
    case 'chef':
      for (const [x, y, q] of [
        [-0.42, -1.52, 0.3],
        [0.42, -1.52, 0.3],
        [0, -1.68, 0.38],
      ] as const)
        oval(x, y, q, q, '#E8E6DE');
      ctx.beginPath();
      ctx.moveTo(-0.5, -1.5);
      ctx.lineTo(0.5, -1.5);
      ctx.lineTo(0.54, -1.0);
      ctx.quadraticCurveTo(0, -1.14, -0.54, -1.0);
      ctx.closePath();
      fill('#D8D6CE');
      // Whatever was in the soup.
      oval(-0.36, -1.62, 0.22, 0.15, '#7FA83A');
      oval(0.3, -1.2, 0.13, 0.17, '#7FA83A');
      ctx.beginPath();
      ctx.roundRect(-0.42, -1.6, 0.11, 0.42, 0.05);
      fill('#7FA83A');
      break;
    case 'bulb': {
      // Hair on end, and one idea too many.
      ctx.strokeStyle = '#D8E8E4';
      ctx.lineWidth = 0.07;
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (1.12 + (i / 8) * 0.76);
        const q = 1.5 + (i % 2) * 0.28 + Math.sin(t * 14 + i * 2) * 0.03;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 0.72, -0.35 + Math.sin(a) * 0.82);
        ctx.lineTo(Math.cos(a + 0.09) * q * 0.62, -0.35 + Math.sin(a) * q * 0.7);
        ctx.lineTo(Math.cos(a) * q * 0.82, -0.35 + Math.sin(a) * q);
        ctx.stroke();
      }
      const on = Math.sin(t * 7) + Math.sin(t * 17.3) > -0.9;
      oval(0, -1.72, 0.25, 0.27, on ? '#FFE56B' : '#4D4A58');
      ctx.beginPath();
      ctx.roundRect(-0.12, -1.5, 0.24, 0.24, 0.04);
      fill('#7D8296');
      break;
    }
    case 'doll':
      // Ringlets, a dead bow and a cracked china face.
      for (const s of [-1, 1])
        for (let k = 0; k < 3; k++) oval(s * (0.86 - (k % 2) * 0.05), -0.62 + k * 0.32, 0.19, 0.22, '#3B2430');
      ctx.beginPath();
      ctx.moveTo(-0.92, -0.5);
      ctx.bezierCurveTo(-0.95, -1.55, 0.95, -1.55, 0.92, -0.5);
      ctx.bezierCurveTo(0.6, -1.0, -0.6, -1.0, -0.92, -0.5);
      fill('#4A2C3A');
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, -1.28);
        ctx.lineTo(s * 0.52, -1.58);
        ctx.lineTo(s * 0.46, -1.06);
        fill('#B5303C');
      }
      oval(0, -1.29, 0.12, 0.12, '#7E1D2A');
      ctx.strokeStyle = VOID;
      ctx.lineWidth = 0.035;
      ctx.beginPath();
      ctx.moveTo(-0.6, -0.72);
      ctx.lineTo(-0.44, -0.6);
      ctx.lineTo(-0.52, -0.42);
      ctx.lineTo(-0.4, -0.2);
      ctx.lineTo(-0.5, 0.02);
      ctx.moveTo(-0.52, -0.42);
      ctx.lineTo(-0.7, -0.34);
      ctx.stroke();
      break;
    case 'wig':
      for (const s of [-1, 1])
        for (let k = 0; k < 3; k++) oval(s * (0.84 + (k === 1 ? 0.05 : 0)), -0.62 + k * 0.26, 0.21, 0.15, '#E7E1F2');
      ctx.beginPath();
      ctx.moveTo(-0.9, -0.62);
      ctx.bezierCurveTo(-0.9, -1.68, 0.9, -1.68, 0.9, -0.62);
      ctx.bezierCurveTo(0.6, -1.02, -0.6, -1.02, -0.9, -0.62);
      fill('#F5F1FB');
      ctx.strokeStyle = '#D3CAE6';
      ctx.lineWidth = 0.045;
      for (const k of [-0.45, 0, 0.45]) {
        ctx.beginPath();
        ctx.moveTo(k * 0.7, -1.38);
        ctx.quadraticCurveTo(k * 1.1, -1.15, k * 1.4, -0.9);
        ctx.stroke();
      }
      break;
    case 'witch':
      ctx.beginPath();
      ctx.moveTo(-0.56, -1.0);
      ctx.quadraticCurveTo(-0.2, -1.6, 0.0, -2.1);
      ctx.quadraticCurveTo(0.3, -2.3, 0.46, -2.0);
      ctx.quadraticCurveTo(0.26, -2.0, 0.3, -1.7);
      ctx.quadraticCurveTo(0.42, -1.3, 0.56, -1.0);
      ctx.closePath();
      fill('#2C2440');
      ctx.beginPath();
      ctx.moveTo(-0.5, -1.12);
      ctx.lineTo(0.5, -1.12);
      ctx.lineTo(0.42, -1.32);
      ctx.lineTo(-0.38, -1.32);
      ctx.closePath();
      fill('#8CFF5A');
      oval(0, -1.0, 1.02, 0.17, '#1E182E');
      break;
    case 'crown':
      ctx.beginPath();
      ctx.moveTo(-0.62, -0.96);
      ctx.lineTo(-0.74, -1.62);
      ctx.lineTo(-0.34, -1.3);
      ctx.lineTo(0, -1.78);
      ctx.lineTo(0.34, -1.3);
      ctx.lineTo(0.74, -1.62);
      ctx.lineTo(0.62, -0.96);
      ctx.quadraticCurveTo(0, -1.16, -0.62, -0.96);
      fill('#B98A2B');
      ctx.strokeStyle = '#6E4C12';
      ctx.lineWidth = 0.05;
      ctx.stroke();
      for (const [x, y, c] of [
        [-0.74, -1.66, '#D42B3A'],
        [0, -1.82, '#D42B3A'],
        [0.74, -1.66, '#D42B3A'],
      ] as const)
        oval(x, y, 0.09, 0.09, c);
      break;
  }
}
