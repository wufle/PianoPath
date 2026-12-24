/** Draws the ghosts of Ghost House onto a canvas: one body, many moods and hats. */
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
  hat?: Hat | 'nightcap';
  /** Colour of the glow and the shaded side. */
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
}

const INK = '#2A2450';
const TAU = Math.PI * 2;

/** Mix a #rrggbb colour with white (amount 0–1) or, with a negative amount, with midnight blue. */
export function tone(hex: string, amount: number, alpha = 1): string {
  const n = parseInt(hex.slice(1), 16);
  const to = amount >= 0 ? [255, 255, 255] : [16, 10, 40];
  const a = Math.abs(amount);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (to[i]! - v) * a));
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;
}

/** The sheet: a dome with a swaying, scalloped hem. Drawn around (0, 0), half-width 1. */
function sheet(ctx: CanvasRenderingContext2D, t: number): void {
  const hem = 1.12;
  ctx.beginPath();
  ctx.moveTo(-0.9, hem);
  ctx.bezierCurveTo(-1.02, 0.5, -1.0, -0.15, -0.86, -0.5);
  ctx.bezierCurveTo(-0.66, -1.06, -0.3, -1.22, 0, -1.22);
  ctx.bezierCurveTo(0.3, -1.22, 0.66, -1.06, 0.86, -0.5);
  ctx.bezierCurveTo(1.0, -0.15, 1.02, 0.5, 0.9, hem);
  const folds = 4;
  const w = 1.8 / folds;
  for (let i = 0; i < folds; i++) {
    const x = 0.9 - i * w;
    const sway = Math.sin(t * 2.4 + i * 1.3) * 0.07;
    ctx.quadraticCurveTo(x - w * 0.25 + sway, hem + 0.34 + sway, x - w * 0.5 + sway * 0.5, hem + 0.06);
    ctx.quadraticCurveTo(x - w * 0.75, hem - 0.16, x - w, hem);
  }
  ctx.closePath();
}

export function drawGhost(ctx: CanvasRenderingContext2D, g: GhostPose): void {
  const { r, t, mood } = g;
  const tint = g.tint ?? '#B9A8FF';
  const look = g.look ?? 0;
  const stretch = g.stretch ?? 1;
  const alpha = g.alpha ?? 1;
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.rotate(g.lean ?? 0);
  ctx.scale(r / Math.sqrt(stretch), r * stretch);
  ctx.globalAlpha *= alpha;

  // Halo.
  const halo = ctx.createRadialGradient(0, 0, 0.6, 0, 0, 2.1);
  halo.addColorStop(0, tone(tint, 0.3, 0.34));
  halo.addColorStop(1, tone(tint, 0.3, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(-2.2, -2.2, 4.4, 4.4);

  // Arms behind the edge of the sheet.
  const arms = g.arms ?? (mood === 'shock' ? 1 : mood === 'grump' ? 0.75 : 0.1);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 0.8, 0.12);
    ctx.rotate(side * (0.9 - arms * 1.9) + Math.sin(t * 3 + side) * 0.08);
    ctx.fillStyle = tone(tint, 0.72);
    ctx.beginPath();
    ctx.ellipse(side * 0.3, 0, 0.42, 0.2, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Body, shaded towards its tint at the hem, see-through at the very bottom.
  sheet(ctx, t);
  const body = ctx.createLinearGradient(-0.5, -1.2, 0.5, 1.4);
  body.addColorStop(0, '#FFFFFF');
  body.addColorStop(0.45, tone(tint, 0.86));
  body.addColorStop(0.85, tone(tint, 0.45, 0.94));
  body.addColorStop(1, tone(tint, 0.3, 0.72));
  ctx.fillStyle = body;
  ctx.fill();
  // Soft light from the left, and a rim on the right.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.ellipse(-0.42, -0.72, 0.2, 0.34, 0.6, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = tone(tint, 0.1, 0.5);
  ctx.lineWidth = 0.16;
  sheet(ctx, t);
  ctx.stroke();
  ctx.restore();

  face(ctx, mood, t, look);
  if (g.hat && g.hat !== 'none') hat(ctx, g.hat, t);
  ctx.restore();
}

function face(ctx: CanvasRenderingContext2D, mood: GhostMood, t: number, look: number): void {
  const fx = look * 0.14;
  const ey = -0.36;
  const ex = 0.32;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;

  // Blush.
  ctx.fillStyle = 'rgba(255, 122, 162, 0.42)';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(fx + s * 0.55, ey + 0.32, 0.15, 0.09, 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.lineWidth = 0.09;

  const arc = (x: number, y: number, w: number, down: boolean) => {
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x, y + (down ? w * 1.1 : -w * 1.3), x + w, y);
    ctx.stroke();
  };
  const eye = (s: number, rx: number, ry: number, pupil = true) => {
    const blink = Math.sin(t * 1.3 + 1) > 0.985 && mood !== 'shock';
    ctx.beginPath();
    ctx.ellipse(fx + s * ex, ey, rx, blink ? 0.03 : ry, 0, 0, TAU);
    ctx.fill();
    if (!pupil || blink) return;
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(fx + s * ex + look * 0.05 - 0.035, ey - ry * 0.38, rx * 0.38, 0, TAU);
    ctx.arc(fx + s * ex + look * 0.05 + 0.05, ey + ry * 0.35, rx * 0.18, 0, TAU);
    ctx.fill();
    ctx.restore();
  };
  const mouth = (rx: number, ry: number, y = ey + 0.46) => {
    ctx.beginPath();
    ctx.ellipse(fx, y, rx, ry, 0, 0, TAU);
    ctx.fill();
  };

  switch (mood) {
    case 'sleep': {
      arc(fx - ex, ey, 0.17, true);
      arc(fx + ex, ey, 0.17, true);
      const breath = 0.5 + 0.5 * Math.sin(t * 1.6);
      mouth(0.07 + breath * 0.04, 0.05 + breath * 0.06, ey + 0.42);
      // A snore bubble that swells and shrinks.
      const b = 0.08 + breath * 0.22;
      ctx.fillStyle = 'rgba(190, 235, 255, 0.4)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 0.03;
      ctx.beginPath();
      ctx.arc(fx + 0.1 + b * 0.8, ey + 0.48 + b * 0.35, b, 0, TAU);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'peek':
      arc(fx - ex, ey, 0.17, true);
      eye(1, 0.13, 0.13);
      arc(fx, ey + 0.46, 0.1, false);
      break;
    case 'drowsy':
      for (const s of [-1, 1]) {
        eye(s, 0.13, 0.17);
        // Heavy eyelids.
        ctx.save();
        ctx.fillStyle = '#EDE8FF';
        ctx.fillRect(fx + s * ex - 0.18, ey - 0.24, 0.36, 0.24);
        ctx.restore();
        ctx.beginPath();
        ctx.moveTo(fx + s * ex - 0.16, ey);
        ctx.lineTo(fx + s * ex + 0.16, ey);
        ctx.stroke();
      }
      mouth(0.09, 0.07);
      break;
    case 'awake':
      eye(-1, 0.13, 0.19);
      eye(1, 0.13, 0.19);
      mouth(0.09, 0.1);
      break;
    case 'grump':
      eye(-1, 0.14, 0.17);
      eye(1, 0.14, 0.17);
      ctx.lineWidth = 0.1;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(fx + s * 0.52, ey - 0.33);
        ctx.lineTo(fx + s * 0.16, ey - 0.2);
        ctx.stroke();
      }
      // A cheeky open mouth with one tooth.
      ctx.beginPath();
      ctx.moveTo(fx - 0.24, ey + 0.38);
      ctx.quadraticCurveTo(fx, ey + 0.3, fx + 0.24, ey + 0.38);
      ctx.quadraticCurveTo(fx + 0.16, ey + 0.74, fx, ey + 0.74);
      ctx.quadraticCurveTo(fx - 0.16, ey + 0.74, fx - 0.24, ey + 0.38);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(fx + 0.02, ey + 0.355, 0.11, 0.1);
      break;
    case 'giggle':
      arc(fx - ex, ey + 0.04, 0.16, false);
      arc(fx + ex, ey + 0.04, 0.16, false);
      ctx.beginPath();
      ctx.moveTo(fx - 0.22, ey + 0.32);
      ctx.quadraticCurveTo(fx, ey + 0.78, fx + 0.22, ey + 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FF7AA2';
      ctx.beginPath();
      ctx.ellipse(fx, ey + 0.49, 0.1, 0.05, 0, 0, TAU);
      ctx.fill();
      break;
    case 'shock':
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(fx + s * ex, ey - 0.04, 0.23, 0.29, 0, 0, TAU);
        ctx.fill();
        ctx.lineWidth = 0.06;
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(fx + s * ex, ey - 0.04, 0.07, 0, TAU);
        ctx.fill();
      }
      mouth(0.15, 0.25, ey + 0.58);
      break;
    case 'cry': {
      arc(fx - ex, ey, 0.17, true);
      arc(fx + ex, ey, 0.17, true);
      ctx.beginPath();
      ctx.ellipse(fx, ey + 0.5, 0.24, 0.2 + Math.sin(t * 9) * 0.03, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#FF7AA2';
      ctx.beginPath();
      ctx.ellipse(fx, ey + 0.59, 0.13, 0.08, 0, 0, TAU);
      ctx.fill();
      // Fountains of tears.
      ctx.fillStyle = '#7CC8FF';
      for (const s of [-1, 1])
        for (let k = 0; k < 3; k++) {
          const p = (t * 1.5 + k / 3) % 1;
          ctx.beginPath();
          ctx.arc(fx + s * (0.45 + p * 0.6), ey - 0.06 - Math.sin(p * Math.PI) * 0.35 + p * 0.6, 0.075, 0, TAU);
          ctx.fill();
        }
      break;
    }
    case 'happy':
      eye(-1, 0.13, 0.18);
      eye(1, 0.13, 0.18);
      ctx.beginPath();
      ctx.moveTo(fx - 0.19, ey + 0.35);
      ctx.quadraticCurveTo(fx, ey + 0.62, fx + 0.19, ey + 0.35);
      ctx.stroke();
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
    case 'nightcap': {
      const d = Math.sin(t * 1.6) * 0.06;
      ctx.beginPath();
      ctx.moveTo(-0.66, -0.86);
      ctx.quadraticCurveTo(-0.3, -1.85, 0.45, -1.62);
      ctx.quadraticCurveTo(1.05, -1.42, 1.12, -0.86 + d);
      ctx.quadraticCurveTo(0.82, -1.2, 0.62, -0.92);
      ctx.closePath();
      fill('#6F7BE8');
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 0.12;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(-0.7 + i * 0.42, -0.7);
        ctx.lineTo(-0.2 + i * 0.42, -1.9);
        ctx.stroke();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.roundRect(-0.74, -1.0, 1.46, 0.24, 0.12);
      fill('#F4F0FF');
      oval(1.13, -0.8 + d, 0.15, 0.15, '#F4F0FF');
      break;
    }
    case 'bow':
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0.42, -1.06);
        ctx.quadraticCurveTo(0.42 + s * 0.28, -1.5, 0.42 + s * 0.5, -1.2);
        ctx.quadraticCurveTo(0.42 + s * 0.52, -0.84, 0.42, -1.06);
        fill('#FF6B8B');
      }
      oval(0.42, -1.07, 0.11, 0.11, '#E0457E');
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
      ctx.strokeStyle = '#2A2450';
      ctx.lineWidth = 0.05;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(s * 0.32, -0.36, 0.26, 0, TAU);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-0.07, -0.38);
      ctx.lineTo(0.07, -0.38);
      ctx.stroke();
      break;
    case 'chef':
      for (const [x, y, q] of [
        [-0.42, -1.52, 0.3],
        [0.42, -1.52, 0.3],
        [0, -1.68, 0.38],
      ] as const)
        oval(x, y, q, q, '#FFFFFF');
      ctx.beginPath();
      ctx.moveTo(-0.5, -1.5);
      ctx.lineTo(0.5, -1.5);
      ctx.lineTo(0.54, -1.0);
      ctx.quadraticCurveTo(0, -1.14, -0.54, -1.0);
      ctx.closePath();
      fill('#E9E4F7');
      break;
    case 'candle': {
      ctx.beginPath();
      ctx.roundRect(-0.16, -1.68, 0.32, 0.55, 0.06);
      fill('#FFF1C9');
      oval(0, -1.14, 0.46, 0.13, '#C98B3A');
      const f = Math.sin(t * 11) * 0.03;
      ctx.beginPath();
      ctx.moveTo(0, -2.18 - f);
      ctx.quadraticCurveTo(0.24, -1.86, 0, -1.7);
      ctx.quadraticCurveTo(-0.24, -1.86, 0, -2.18 - f);
      fill('#FFB547');
      oval(0, -1.82, 0.06, 0.1, '#FFF6D6');
      break;
    }
    case 'bonnet':
      ctx.beginPath();
      ctx.moveTo(-0.9, -0.42);
      ctx.bezierCurveTo(-1.02, -1.5, 1.02, -1.5, 0.9, -0.42);
      ctx.bezierCurveTo(0.62, -1.02, -0.62, -1.02, -0.9, -0.42);
      fill('#FFB3CC');
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * (1 + i / 8);
        oval(Math.cos(a) * 0.84, -0.5 + Math.sin(a) * 0.5, 0.12, 0.12, '#FFFFFF');
      }
      // A dummy.
      oval(0, 0.12, 0.17, 0.12, '#7FE3D4');
      ctx.strokeStyle = '#2FC59E';
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      ctx.arc(0, 0.22, 0.09, 0, TAU);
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
      fill('#4B3A86');
      ctx.beginPath();
      ctx.moveTo(-0.5, -1.12);
      ctx.lineTo(0.5, -1.12);
      ctx.lineTo(0.42, -1.32);
      ctx.lineTo(-0.38, -1.32);
      ctx.closePath();
      fill('#FF8A3D');
      oval(0, -1.0, 1.02, 0.17, '#3B2D6E');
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
      fill('#FFC23D');
      ctx.strokeStyle = '#E09A17';
      ctx.lineWidth = 0.05;
      ctx.stroke();
      for (const [x, y, c] of [
        [-0.74, -1.66, '#FF6B8B'],
        [0, -1.82, '#7FE3D4'],
        [0.74, -1.66, '#FF6B8B'],
      ] as const)
        oval(x, y, 0.09, 0.09, c);
      break;
  }
}
