/** The pond's painted pieces: skies, water, lily pads, banks, plants. Used by the game and the level pictures. */
import type { FrogLevel } from '../../music/frog';

export type Sky = FrogLevel['sky'];

export interface PondColours {
  /** Water from far away (top) to close by. */
  water: readonly [string, string, string];
  /** Light glinting on the water. */
  glint: string;
  padLight: string;
  pad: string;
  padDark: string;
  /** Pads for black keys. */
  plum: readonly [string, string, string];
  grass: string;
  grassDark: string;
  mud: string;
  reed: string;
  /** The sun or moon's reflection. */
  light: string;
  petal: string;
}

export const PONDS: Record<Sky, PondColours> = {
  morning: {
    water: ['#A9E4DF', '#4FB6BE', '#1F7F93'],
    glint: '#FFFFFF',
    padLight: '#6FC98A',
    pad: '#3AA06B',
    padDark: '#1F6E50',
    plum: ['#7C6FB8', '#544A8F', '#352D66'],
    grass: '#8CCB57',
    grassDark: '#5C9E3E',
    mud: '#8A6B45',
    reed: '#3F8A4C',
    light: '#FFF8D8',
    petal: '#FF9EC4',
  },
  sunset: {
    water: ['#FFC08A', '#D9708A', '#553A7C'],
    glint: '#FFE9C2',
    padLight: '#7DBB84',
    pad: '#3F8A6B',
    padDark: '#27564F',
    plum: ['#7A5C9E', '#523B78', '#35245A'],
    grass: '#9BAA4C',
    grassDark: '#6B7A3A',
    mud: '#7A5140',
    reed: '#4B6B45',
    light: '#FFE3A8',
    petal: '#FFB9A0',
  },
  night: {
    water: ['#35589A', '#1C3470', '#0A1536'],
    glint: '#C9DCFF',
    padLight: '#5FB08C',
    pad: '#2F7A66',
    padDark: '#174840',
    plum: ['#7466B8', '#463C82', '#2A2358'],
    grass: '#3F7A58',
    grassDark: '#27553F',
    mud: '#3B3550',
    reed: '#24523F',
    light: '#EAF1FF',
    petal: '#CDB4FF',
  },
};

export type PadKind = 'plain' | 'gold' | 'plum';

/** The height of a pad's oval compared with its width: how steeply we look down on the pond. */
export const TILT = 0.5;

/** A lily pad: an oval leaf with a notch, veins and a lit rim. `turn` moves the notch around. */
export function drawPad(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  c: PondColours,
  kind: PadKind = 'plain',
  turn = 0.6,
): void {
  const [light, body, dark] =
    kind === 'plum' ? c.plum : kind === 'gold' ? ['#FFE58A', '#E9B53C', '#A8741D'] : [c.padLight, c.pad, c.padDark];
  const notch = 0.2;
  const leaf = () => {
    ctx.beginPath();
    ctx.moveTo(Math.cos(turn) * r * 0.12, Math.sin(turn) * r * 0.12);
    ctx.arc(0, 0, r, turn + notch, turn + Math.PI * 2 - notch);
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(x, y);
  // Shadow in the water, then the leaf's thickness, then the leaf.
  ctx.scale(1, TILT);
  ctx.fillStyle = 'rgba(8, 20, 45, 0.22)';
  ctx.save();
  ctx.translate(0, r * 0.26);
  ctx.scale(1.04, 1.04);
  leaf();
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(0, r * 0.12);
  ctx.fillStyle = dark!;
  leaf();
  ctx.fill();
  ctx.restore();
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.5, r * 0.1, 0, 0, r * 1.05);
  g.addColorStop(0, light!);
  g.addColorStop(1, body!);
  ctx.fillStyle = g;
  leaf();
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = dark!;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = Math.max(0.8, r * 0.035);
  for (let i = 1; i < 9; i++) {
    const a = turn + (i / 9) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(
      Math.cos(a + 0.12) * r * 0.5,
      Math.sin(a + 0.12) * r * 0.5,
      Math.cos(a) * r * 0.9,
      Math.sin(a) * r * 0.9,
    );
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = light!;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.96, Math.PI * 1.08, Math.PI * 1.8);
  ctx.stroke();
  ctx.restore();
}

/** A water lily flower. `open` 0 (bud) to 1. */
export function drawLily(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  petal: string,
  open = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  const ring = (n: number, len: number, wide: number, lift: number, alpha: number) => {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.08 + (0.84 * i) / (n - 1));
      ctx.save();
      ctx.rotate((a + Math.PI / 2) * (0.35 + 0.65 * open));
      ctx.fillStyle = petal;
      ctx.beginPath();
      ctx.ellipse(0, -len * 0.5 - lift, wide, len * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.beginPath();
      ctx.ellipse(0, -len * 0.62 - lift, wide * 0.55, len * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };
  ring(7, s * 1.1, s * 0.26, 0, 0.35);
  ring(5, s * 0.85, s * 0.24, 0, 0.6);
  ctx.fillStyle = '#FFC23D';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.12, s * 0.24, s * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Reeds and bulrushes growing up from (x, y), swaying. */
export function drawReeds(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  c: PondColours,
  sway: number,
  seed: number,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const r = ((seed * 31 + i * 57) % 100) / 100;
    const bx = x + (i - 2.5) * h * 0.09;
    const len = h * (0.55 + r * 0.45);
    const lean = (i - 2.5) * h * 0.07 + sway * len * 0.12;
    ctx.strokeStyle = i % 2 ? c.grassDark : c.reed;
    ctx.lineWidth = Math.max(1.4, h * 0.035);
    ctx.beginPath();
    ctx.moveTo(bx, y);
    ctx.quadraticCurveTo(bx, y - len * 0.6, bx + lean, y - len);
    ctx.stroke();
    if (i % 3 === 1) {
      ctx.strokeStyle = c.mud;
      ctx.lineWidth = Math.max(3, h * 0.085);
      ctx.beginPath();
      ctx.moveTo(bx + lean * 0.93, y - len * 0.97);
      ctx.lineTo(bx + lean * 1.02, y - len * 1.16);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** A grassy bank with a wavy edge. `near`: grass fills below `y` (our side); otherwise above it. */
export function drawBank(
  ctx: CanvasRenderingContext2D,
  w: number,
  y: number,
  depth: number,
  c: PondColours,
  near: boolean,
): void {
  const edge = (off: number) => {
    ctx.beginPath();
    const far = near ? y + depth : y - depth;
    ctx.moveTo(-5, far);
    for (let x = -5; x <= w + 24; x += 24) {
      ctx.lineTo(x, y + off + Math.sin(x * 0.021 + 1) * 5 + Math.sin(x * 0.053) * 3);
    }
    ctx.lineTo(w + 24, far);
    ctx.closePath();
  };
  ctx.fillStyle = c.mud;
  edge(near ? -9 : 11);
  ctx.fill();
  const g = ctx.createLinearGradient(0, near ? y : y - depth, 0, near ? y + depth : y);
  g.addColorStop(0, near ? c.grass : c.grassDark);
  g.addColorStop(1, near ? c.grassDark : c.grass);
  ctx.fillStyle = g;
  edge(0);
  ctx.fill();
  // Tufts and little flowers.
  ctx.lineCap = 'round';
  for (let i = 0; i < w / 34; i++) {
    const r = ((i * 7919 + 13) % 97) / 97;
    const x = i * 34 + r * 24;
    const ty = near ? y + 14 + r * depth * 0.55 : y - 12 - r * depth * 0.55;
    if (i % 5 === 2) {
      ctx.fillStyle = i % 2 ? c.petal : '#FFFFFF';
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 3.2, ty + Math.sin(a) * 2.4, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FFC23D';
      ctx.beginPath();
      ctx.arc(x, ty, 1.7, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = near ? c.grass : c.grassDark;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      for (const d of [-4, 0, 4]) {
        ctx.beginPath();
        ctx.moveTo(x + d * 0.4, ty);
        ctx.lineTo(x + d, ty - 7 + Math.abs(d) * 0.5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
}

/** A soft round glow (cheap: a gradient, not a blur). */
export function drawGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rgb: string,
  alpha: number,
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  g.addColorStop(0.35, `rgba(${rgb}, ${alpha * 0.4})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** A firefly with buzzing wings. */
export function drawFly(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, time: number, golden = false) {
  drawGlow(ctx, x, y, s * 4.2, golden ? '255, 190, 60' : '255, 240, 130', 0.85 + Math.sin(time * 7) * 0.1);
  ctx.save();
  ctx.translate(x, y);
  const flap = Math.sin(time * 60) * 0.4;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  for (const d of [-1, 1]) {
    ctx.save();
    ctx.scale(d, 1);
    ctx.rotate(-0.6 + flap);
    ctx.beginPath();
    ctx.ellipse(s * 0.75, 0, s * 0.8, s * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#3B2F4A';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.2, s * 0.36, s * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = golden ? '#FFB01F' : '#FFF07A';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.45, s * 0.4, s * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Fit a canvas's pixels to its size on the page. Null when it has no size yet. */
export function fitCanvas(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number } | null {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return null;
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}
