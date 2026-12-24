/** The swamp's painted pieces: water, lily pads, banks, plants, glowing toadstools and the gator. Used by the game and the level pictures. */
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
  /** The lit edge of a pad. */
  rim: string;
  /** Pads for black keys. */
  plum: readonly [string, string, string];
  grass: string;
  grassDark: string;
  mud: string;
  reed: string;
  /** The sun or moon's reflection. */
  light: string;
  /** Glowing toadstools. */
  shroom: string;
}

export const PONDS: Record<Sky, PondColours> = {
  dusk: {
    water: ['#A34A5E', '#4A2560', '#150E30'],
    glint: '#FFB07A',
    padLight: '#3F9C7C',
    pad: '#1D6455',
    padDark: '#0B2F30',
    rim: '#7CFFC4',
    plum: ['#7A4FC4', '#452A84', '#1E1244'],
    grass: '#3B2F4E',
    grassDark: '#1D1830',
    mud: '#120D20',
    reed: '#2A3A3E',
    light: '#FF8A4D',
    shroom: '#FF7AC2',
  },
  toxic: {
    water: ['#2F7A55', '#0F4640', '#04181B'],
    glint: '#9CFF7A',
    padLight: '#57A83F',
    pad: '#2B6E2C',
    padDark: '#10361B',
    rim: '#C6FF5C',
    plum: ['#7A4FC4', '#452A84', '#1E1244'],
    grass: '#1F3D2C',
    grassDark: '#0E241C',
    mud: '#07140F',
    reed: '#1E4A2E',
    light: '#B6FF6B',
    shroom: '#B4FF3D',
  },
  night: {
    water: ['#2A4590', '#141F55', '#060A20'],
    glint: '#8FD0FF',
    padLight: '#3A8FA0',
    pad: '#1C5870',
    padDark: '#0A2A3E',
    rim: '#5CE6FF',
    plum: ['#7A4FC4', '#452A84', '#1E1244'],
    grass: '#25305A',
    grassDark: '#121936',
    mud: '#0A0E22',
    reed: '#1C3A4E',
    light: '#CFE2FF',
    shroom: '#7CE8FF',
  },
  blackout: {
    water: ['#1C1C30', '#0D0D1C', '#04040A'],
    glint: '#A9A4FF',
    padLight: '#3C4668',
    pad: '#20263F',
    padDark: '#0C0F1E',
    rim: '#A58CFF',
    plum: ['#7A4FC4', '#452A84', '#1E1244'],
    grass: '#1C1C30',
    grassDark: '#0E0E1A',
    mud: '#07070F',
    reed: '#1A2030',
    light: '#6A62B0',
    shroom: '#A58CFF',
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
    kind === 'plum' ? c.plum : kind === 'gold' ? ['#FFC94D', '#B8700F', '#4A2A08'] : [c.padLight, c.pad, c.padDark];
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
  // A neon edge: a wide faint line under a thin bright one.
  ctx.strokeStyle = kind === 'gold' ? '#FFE27A' : kind === 'plum' ? '#C79BFF' : c.rim;
  leaf();
  ctx.globalAlpha *= 0.22;
  ctx.lineWidth = Math.max(3, r * 0.14);
  ctx.stroke();
  ctx.globalAlpha /= 0.22;
  ctx.globalAlpha *= 0.85;
  ctx.lineWidth = Math.max(1, r * 0.035);
  ctx.stroke();
  ctx.restore();
}

/** A clump of toadstools that glow in the dark. */
export function drawShrooms(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, colour: string): void {
  ctx.save();
  ctx.translate(x, y);
  for (const [dx, h, r] of [
    [-0.55, 0.7, 0.36],
    [0.6, 0.55, 0.3],
    [0, 1.15, 0.52],
  ] as const) {
    ctx.strokeStyle = '#D8D3E8';
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = s * 0.14;
    ctx.beginPath();
    ctx.moveTo(dx * s * 0.7, 0);
    ctx.lineTo(dx * s, -h * s);
    ctx.stroke();
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.18;
    ctx.beginPath();
    ctx.arc(dx * s, -h * s, r * s * 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.ellipse(dx * s, -h * s, r * s, r * s * 0.8, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(dx * s - r * s * 0.3, -h * s - r * s * 0.35, r * s * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * The gator, swimming away from us after the frog: mostly under water, with
 * its snout, eyes and back showing. `x`, `y` is the tip of its nose.
 */
export function drawGator(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  time: number,
  near: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * 1.45, s * 1.2);
  const sway = (d: number) => Math.sin(time * (2.2 + near * 3) - d * 0.8) * 0.09 * d;
  // Wake.
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 0.06;
  for (const d of [-1, 1]) {
    for (const k of [0, 0.5]) {
      ctx.beginPath();
      ctx.moveTo(d * (0.35 + k * 0.3), 0.3 + k);
      ctx.quadraticCurveTo(d * (1.2 + k), 1.2 + k, d * (1.9 + k), 2.9 + k);
      ctx.stroke();
    }
  }
  // Ridges along the back and tail, shrinking as they go.
  for (let i = 9; i >= 0; i--) {
    const yy = 1.75 + i * 0.3;
    const w = 0.52 * (1 - i / 12);
    const xx = sway(1 + i * 0.35);
    ctx.fillStyle = '#0E2219';
    ctx.beginPath();
    ctx.ellipse(xx, yy, w, 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2F5A3C';
    for (const d of [-1, 0, 1]) {
      const h = (d ? 0.17 : 0.26) * (1 - i / 14);
      ctx.beginPath();
      ctx.moveTo(xx + d * w * 0.55 - 0.1, yy);
      ctx.lineTo(xx + d * w * 0.55, yy - h);
      ctx.lineTo(xx + d * w * 0.55 + 0.1, yy);
      ctx.fill();
    }
  }
  // Teeth poking out along the snout.
  ctx.fillStyle = '#F3EFD8';
  for (const d of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const ty = 0.16 + i * 0.2;
      const tx = d * (0.25 + i * 0.035);
      ctx.beginPath();
      ctx.moveTo(tx, ty - 0.06);
      ctx.lineTo(tx + d * 0.13, ty + 0.01);
      ctx.lineTo(tx, ty + 0.08);
      ctx.fill();
    }
  }
  // Head: a long snout widening to the brow.
  const g = ctx.createLinearGradient(0, 0, 0, 1.8);
  g.addColorStop(0, '#4E8A54');
  g.addColorStop(1, '#17382A');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -0.08);
  ctx.bezierCurveTo(0.34, -0.1, 0.32, 0.25, 0.36, 0.7);
  ctx.bezierCurveTo(0.4, 1.0, 0.68, 1.1, 0.64, 1.45);
  ctx.bezierCurveTo(0.6, 1.85, 0.3, 1.95, 0, 1.95);
  ctx.bezierCurveTo(-0.3, 1.95, -0.6, 1.85, -0.64, 1.45);
  ctx.bezierCurveTo(-0.68, 1.1, -0.4, 1.0, -0.36, 0.7);
  ctx.bezierCurveTo(-0.32, 0.25, -0.34, -0.1, 0, -0.08);
  ctx.fill();
  ctx.fillStyle = 'rgba(5, 18, 12, 0.5)';
  for (const [px, py] of [
    [0, 0.45],
    [0.12, 0.7],
    [-0.13, 0.78],
    [0.02, 1.0],
    [0.16, 1.6],
    [-0.18, 1.55],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(px, py, 0.07, 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const d of [-1, 1]) {
    ctx.fillStyle = '#5C9B60';
    ctx.beginPath();
    ctx.ellipse(d * 0.13, 0.08, 0.1, 0.08, 0, 0, Math.PI * 2);
    ctx.ellipse(d * 0.4, 1.2, 0.2, 0.19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#06100B';
    ctx.beginPath();
    ctx.ellipse(d * 0.13, 0.06, 0.04, 0.03, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Its eyes burn brighter the closer it gets.
  const hot = near > 0.65;
  for (const d of [-1, 1]) {
    const ex = x + d * 0.4 * s;
    const ey = y + 1.15 * s;
    drawGlow(ctx, ex, ey, s * (0.45 + near * 0.5), hot ? '255, 70, 40' : '255, 210, 60', 0.45 + near * 0.5);
    ctx.fillStyle = hot ? '#FF5A36' : '#FFD84A';
    ctx.beginPath();
    ctx.ellipse(ex, ey, s * 0.13, s * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#12060A';
    ctx.beginPath();
    ctx.ellipse(ex, ey, s * 0.03, s * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Jaws bursting out of the water around (x, y). `shut` goes 0 (wide open) to 1 (snap). */
export function drawJaws(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, shut: number): void {
  const gap = (1 - shut) * 1.5;
  // Less mouth to see as it closes.
  const open = 1 - shut * 0.96;
  for (const d of [-1, 1]) {
    ctx.save();
    ctx.translate(x, y - s * 0.6);
    ctx.scale(s, s * d);
    ctx.translate(0, gap * 0.9);
    // Outside of the jaw, then the mouth, then teeth pointing at the frog.
    ctx.fillStyle = '#1C4430';
    ctx.beginPath();
    ctx.moveTo(-1.9, 0);
    ctx.bezierCurveTo(-1.9, 1.5, -0.9, 2.1, 0, 2.1);
    ctx.bezierCurveTo(0.9, 2.1, 1.9, 1.5, 1.9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4E8A54';
    ctx.lineWidth = 0.1;
    ctx.stroke();
    ctx.fillStyle = '#7A1428';
    ctx.beginPath();
    ctx.moveTo(-1.6, 0);
    ctx.bezierCurveTo(-1.5, 1.1 * open, -0.7, 1.5 * open, 0, 1.5 * open);
    ctx.bezierCurveTo(0.7, 1.5 * open, 1.5, 1.1 * open, 1.6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFF8E0';
    for (let i = 0; i < 8; i++) {
      const tx = -1.55 + i * 0.443 + (d > 0 ? 0 : 0.12);
      const long = i % 2 ? 0.42 : 0.62;
      ctx.beginPath();
      ctx.moveTo(tx - 0.2, 0.06);
      ctx.lineTo(tx, -long * (0.5 + 0.5 * (1 - shut)));
      ctx.lineTo(tx + 0.2, 0.06);
      ctx.fill();
    }
    // The top jaw wears the eyes and nostrils.
    if (d < 0) {
      for (const e of [-1, 1]) {
        ctx.fillStyle = '#2B5C3C';
        ctx.beginPath();
        ctx.ellipse(e * 1.05, 1.85, 0.48, 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FF5A2A';
        ctx.beginPath();
        ctx.ellipse(e * 1.05, 1.88, 0.31, 0.27, e * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0A0612';
        ctx.beginPath();
        ctx.ellipse(e * 1.0, 1.86, 0.07, 0.25, 0, 0, Math.PI * 2);
        ctx.fill();
        // A heavy brow makes it a glare.
        ctx.strokeStyle = '#122C1F';
        ctx.lineWidth = 0.14;
        ctx.beginPath();
        ctx.moveTo(e * 0.62, 1.98);
        ctx.lineTo(e * 1.45, 2.24);
        ctx.stroke();
        ctx.fillStyle = '#0A1A12';
        ctx.beginPath();
        ctx.ellipse(e * 0.24, 1.78, 0.1, 0.06, e * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

/** A pair of eyes watching from the reeds. */
export function drawWatcher(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, open: number): void {
  if (open < 0.05) return;
  ctx.fillStyle = '#FFE36B';
  for (const d of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + d * s * 0.9, y, s * 0.5, s * 0.42 * open, d * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#0A0612';
  for (const d of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + d * s * 0.9, y, s * 0.12, s * 0.38 * open, 0, 0, Math.PI * 2);
    ctx.fill();
  }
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
  // Tufts and toadstools.
  ctx.lineCap = 'round';
  for (let i = 0; i < w / 34; i++) {
    const r = ((i * 7919 + 13) % 97) / 97;
    const x = i * 34 + r * 24;
    const ty = near ? y + 14 + r * depth * 0.55 : y - 12 - r * depth * 0.55;
    if (i % 6 === 2) {
      drawShrooms(ctx, x, ty, 7 + r * 4, c.shroom);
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
