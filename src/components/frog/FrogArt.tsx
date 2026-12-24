import { useEffect, useRef } from 'react';
import type { FrogLevel } from '../../music/frog';
import { SITTING, drawFrog } from './frogDraw';
import { PONDS, drawFly, drawGlow, drawLily, drawPad, fitCanvas } from './pondArt';

/**
 * A little pond picture: Pip on a pad, and a dotted hop to the pad this level
 * is about. Without a level it's the picture for the Home tile.
 */
export function FrogArt({ level }: { level?: Pick<FrogLevel, 'sizes' | 'unit' | 'sky' | 'cues'> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const fit = fitCanvas(canvas);
      if (!fit) return;
      const { ctx, w, h } = fit;
      const k = w / 120;
      const c = PONDS[level?.sky ?? 'morning'];
      const g = ctx.createLinearGradient(0, 0, 0, h);
      c.water.forEach((col, i) => g.addColorStop(i / 2, col));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      drawGlow(ctx, w * 0.82, 0, w * 0.5, '255, 250, 220', 0.55);
      ctx.strokeStyle = c.glint;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.2 * k;
      for (const [x, y, len] of [
        [18, 14, 14],
        [70, 9, 20],
        [102, 26, 10],
        [52, 58, 16],
        [8, 40, 8],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(x * k, y * k);
        ctx.quadraticCurveTo((x + len / 2) * k, (y - 1.6) * k, (x + len) * k, y * k);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // The biggest hop in the level, in pads.
      const size = level ? Math.max(...level.sizes) : 3;
      const n = level?.unit === 'half' ? 3 : Math.min(size, 5);
      const gap = Math.min(25, 84 / (n - 1));
      const r = Math.min(12.5, gap * 0.5);
      const x0 = 60 - (gap * (n - 1)) / 2;
      const row = 25;
      for (let i = 0; i < n; i++) {
        const plum = level?.unit === 'half' && i === 1;
        drawPad(
          ctx,
          (x0 + i * gap) * k,
          (plum ? row - 6 : row) * k,
          r * (plum ? 0.8 : 1) * k,
          c,
          plum ? 'plum' : i === n - 1 ? 'gold' : 'plain',
          0.7 + i,
        );
      }
      const from = [x0, 53] as const;
      const to = [x0 + (n - 1) * gap, row] as const;
      drawPad(ctx, from[0] * k, from[1] * k, 14 * k, c, 'plain', 5.4);
      // A dotted hop for each kind in the level (the bigger ones would only tangle).
      const hops = level && level.unit === 'white' ? level.sizes.filter((x) => x <= n).slice(-2) : [n];
      ctx.fillStyle = '#FFFFFF';
      for (const hop of hops) {
        const end = x0 + (hop - 1) * gap;
        for (let i = 2; i < 9; i++) {
          const t = i / 9;
          const y = from[1] - 8 + (to[1] - from[1] + 4) * t - Math.sin(t * Math.PI) * 13;
          ctx.beginPath();
          ctx.arc((from[0] + (end - from[0]) * t) * k, y * k, 1.1 * k, 0, 7);
          ctx.fill();
        }
      }
      drawFrog(ctx, from[0] * k, (from[1] + 1) * k, 11 * k, { ...SITTING, lookX: 0.9, lookY: -0.7 });
      drawFly(ctx, to[0] * k, (to[1] - 9) * k, 2.2 * k, 0, true);
      if (level) {
        if (level.cues.includes('staff')) drawStaffCard(ctx, 97 * k, 53 * k, k, hops[0]!);
        if (level.cues.includes('ear')) drawSinging(ctx, from[0] * k, (from[1] - 12) * k, k);
        return;
      }
      drawLily(ctx, 104 * k, 55 * k, 7 * k, c.petal);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [level]);
  return <canvas ref={ref} className="art frog-art" aria-hidden />;
}

/** A small sign with two notes on it: this pond is about reading. */
function drawStaffCard(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.fillStyle = '#FFF9EA';
  ctx.strokeStyle = '#B9834A';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-19, -10, 38, 18, 3.5);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#8F8A86';
  ctx.lineWidth = 0.45;
  for (let l = -2; l <= 2; l++) {
    ctx.beginPath();
    ctx.moveTo(-16, l * 2.8 - 1);
    ctx.lineTo(16, l * 2.8 - 1);
    ctx.stroke();
  }
  [0, size - 1].forEach((step, i) => {
    const nx = i ? 7 : -7;
    const ny = 4.6 - step * 1.4;
    ctx.fillStyle = i ? '#1B1F3B' : '#3F9A34';
    ctx.beginPath();
    ctx.ellipse(nx, ny, 2.1, 1.5, -0.35, 0, 7);
    ctx.fill();
    ctx.fillRect(nx + 1.4, ny - 8, 0.6, 8);
  });
  ctx.restore();
}

/** Sound rings either side of Pip's head: this pond is about listening. */
function drawSinging(ctx: CanvasRenderingContext2D, x: number, y: number, k: number) {
  ctx.save();
  ctx.strokeStyle = '#FFE58A';
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.3 * k;
  for (const r of [15, 19, 23]) {
    ctx.globalAlpha = 1 - (r - 15) / 14;
    ctx.beginPath();
    ctx.arc(x, y, r * k, -0.45, 0.45);
    ctx.stroke();
  }
  ctx.restore();
}
