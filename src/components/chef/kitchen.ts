/**
 * The Chord Chef restaurant: the city through the window (dusk to dawn as
 * the shift goes on), the dining room, the counter and the worktop. The room
 * itself is painted once per size; only the sky and the lights move.
 */
import { seeded } from '../../music/band/arranger';
import { box, clamp, darker, lerp, lighter, mix, oval, shape, star, stroke } from './paint';

type Ctx = CanvasRenderingContext2D;

export interface Layout {
  w: number;
  h: number;
  /** Size of kitchen things (1 = desktop). */
  k: number;
  /** Top edge of the counter customers lean on. */
  counterY: number;
  /** Top edge of the worktop, and where the dish stands on it. */
  workY: number;
  plateY: number;
  window: { x: number; y: number; w: number; h: number };
  /** Size of the customers, and the middle of each seat. */
  guest: number;
  seatX: (seat: number) => number;
  /** Bubbles go beside the customers when there's no room above them. */
  beside: boolean;
}

export function layoutKitchen(w: number, h: number, seats: number): Layout {
  const k = clamp(Math.min(w / 620, h / 400), 0.5, 1.35);
  const workH = clamp(h * 0.27, 52, 150);
  const workY = h - workH;
  const counterY = workY - 34 * k;
  const seatW = Math.min(w / seats, 330);
  const beside = counterY < 215 && seatW > 215;
  const room = beside ? counterY - 8 : counterY - 84;
  const guest = clamp(Math.min(room / 158, seatW / 122), 0.42, 1.5);
  const x0 = w / 2 - (seatW * (seats - 1)) / 2;
  const ww = Math.min(w * 0.72, 620);
  return {
    w,
    h,
    k,
    counterY,
    workY,
    plateY: workY + workH * 0.72,
    window: { x: (w - ww) / 2, y: 24 * k, w: ww, h: counterY - 24 * k - 26 * k },
    guest,
    seatX: (seat) => x0 + seat * seatW - (beside ? 52 * guest : 0),
    beside,
  };
}

// Dusk, midnight, the small hours, dawn: top and bottom of the sky.
const SKY: [at: number, top: string, bottom: string][] = [
  [0, '#3A1D5C', '#E8567A'],
  [0.22, '#1D1244', '#7A2E86'],
  [0.6, '#0A0922', '#2E1C60'],
  [0.86, '#14113A', '#4A2A7C'],
  [1, '#3B2C7E', '#FF8F5C'],
];

function skyAt(p: number): [string, string] {
  for (let i = 1; i < SKY.length; i++) {
    const [b, bt, bb] = SKY[i]!;
    if (p <= b) {
      const [a, at, ab] = SKY[i - 1]!;
      const t = (p - a) / (b - a);
      return [mix(at, bt, t), mix(ab, bb, t)];
    }
  }
  return [SKY[SKY.length - 1]![1], SKY[SKY.length - 1]![2]];
}

/** How dark it is outside, 0 to 1: darkest in the small hours. */
const nightness = (progress: number) => 0.55 + 0.45 * Math.sin(Math.PI * clamp(progress * 0.9 + 0.08));

export function drawSky(c: Ctx, l: Layout, progress: number, t: number): void {
  const { x, y, w, h } = l.window;
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  const [top, bottom] = skyAt(clamp(progress));
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
  const night = nightness(progress);

  if (night > 0) {
    const r = seeded(5);
    for (let i = 0; i < 26; i++) {
      const sx = x + r() * w;
      const sy = y + r() * h * 0.6;
      const tw = 0.6 + 0.4 * Math.sin(t * 2 + i * 1.7);
      star(c, sx, sy, (1.2 + r() * 2) * l.k * tw + 0.6, `rgba(255, 246, 214, ${(night * tw).toFixed(2)})`);
    }
  }
  // A big moon crosses the window.
  const mx = x + w * lerp(0.08, 0.92, clamp(progress));
  const my = y + h * (0.5 - 0.3 * Math.sin(Math.PI * clamp(progress)));
  const mr = 25 * l.k;
  oval(c, mx, my, mr * 1.7, mr * 1.7, 'rgba(255, 236, 180, 0.12)');
  oval(c, mx, my, mr * 1.3, mr * 1.3, 'rgba(255, 236, 180, 0.16)');
  oval(c, mx, my, mr, mr, '#FFF0C4');
  oval(c, mx - mr * 0.3, my - mr * 0.2, mr * 0.2, mr * 0.2, '#EBD79C');
  oval(c, mx + mr * 0.3, my + mr * 0.3, mr * 0.27, mr * 0.27, '#EBD79C');
  // Bats, on their own business.
  for (let i = 0; i < 4; i++) {
    const bx = x + ((t * (26 + i * 9) + i * 211) % (w + 120)) - 60;
    const by = y + h * (0.12 + 0.11 * i) + Math.sin(t * 2 + i * 2) * 9 * l.k;
    const flap = Math.sin(t * 13 + i) * 5;
    c.save();
    c.translate(bx, by);
    c.scale(l.k * (0.8 + i * 0.12), l.k * (0.8 + i * 0.12));
    c.beginPath();
    c.moveTo(0, 4);
    c.quadraticCurveTo(-7, -2, -17, -flap);
    c.quadraticCurveTo(-11, 3, -8, 6);
    c.lineTo(0, 9);
    c.lineTo(8, 6);
    c.quadraticCurveTo(11, 3, 17, -flap);
    c.quadraticCurveTo(7, -2, 0, 4);
    c.fillStyle = '#0A0716';
    c.fill();
    c.restore();
  }

  // Clouds drift by.
  c.globalAlpha = 0.16;
  for (let i = 0; i < 3; i++) {
    const cw = (46 + i * 14) * l.k;
    const cx = x + ((t * (4 + i * 1.6) + i * w * 0.41) % (w + cw * 2.4)) - cw * 1.2;
    const cy = y + h * (0.16 + 0.13 * i);
    const tint = mix('#FFFFFF', bottom, 0.25);
    oval(c, cx, cy, cw * 0.5, cw * 0.2, tint);
    oval(c, cx - cw * 0.2, cy - cw * 0.08, cw * 0.24, cw * 0.19, tint);
    oval(c, cx + cw * 0.12, cy - cw * 0.13, cw * 0.28, cw * 0.23, tint);
  }
  c.globalAlpha = 1;

  // Rooftops across the street, with lights coming on.
  const r = seeded(11);
  const far = mix('#33235F', bottom, 0.28);
  const near = '#140E30';
  for (const [colour, scale, lit] of [
    [far, 0.42, false],
    [near, 0.3, true],
  ] as const) {
    let bx = x - 10;
    while (bx < x + w) {
      const bw = (34 + r() * 40) * l.k;
      const bh = h * (scale * (0.6 + r() * 0.7));
      const by = y + h - bh;
      c.fillStyle = colour;
      c.fillRect(bx, by, bw + 1, bh);
      if (r() > 0.5) {
        c.beginPath();
        c.moveTo(bx - 3, by);
        c.lineTo(bx + bw / 2, by - 14 * l.k);
        c.lineTo(bx + bw + 3, by);
        c.fill();
      }
      const cols = Math.max(2, Math.floor(bw / (13 * l.k)));
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < 4; j++) {
          const on = r();
          if (!lit) continue;
          c.fillStyle = on < night * 0.42 ? '#FFD98A' : on < 0.5 ? '#FF5C9A' : 'rgba(255,255,255,0.07)';
          c.fillRect(bx + ((i + 0.5) * bw) / cols - 2.5 * l.k, by + (8 + j * 14) * l.k, 5 * l.k, 7 * l.k);
        }
      bx += bw + 2;
    }
  }
  c.restore();
}

/** Everything that stays still, with a hole where the window is. */
export function drawRoom(c: Ctx, l: Layout, colour: string, dark: boolean): void {
  const { w, k, counterY } = l;
  const win = l.window;
  const wall = mix(colour, '#1C1238', dark ? 0.82 : 0.72);
  const panel = mix(wall, '#0E0920', 0.45);

  // Wall with a soft stripe.
  c.fillStyle = wall;
  c.fillRect(0, 0, w, counterY + 10);
  c.fillStyle = lighter(wall, 0.05);
  for (let x = 0; x < w; x += 44 * k) c.fillRect(x, 0, 22 * k, counterY + 10);
  // Wood panels along the bottom.
  const py = counterY - 44 * k;
  c.fillStyle = panel;
  c.fillRect(0, py, w, 60 * k);
  c.fillStyle = darker(panel, 0.12);
  c.fillRect(0, py, w, 4 * k);

  // Window frame, then cut the glass out.
  const f = 9 * k;
  box(c, win.x - f, win.y - f, win.w + f * 2, win.h + f * 2, 10 * k, '#0E0920');
  c.clearRect(win.x, win.y, win.w, win.h);
  c.fillStyle = '#0E0920';
  for (const t of [1 / 3, 2 / 3]) c.fillRect(win.x + win.w * t - 2.5 * k, win.y, 5 * k, win.h);
  box(c, win.x - f * 1.7, win.y + win.h + f * 0.4, win.w + f * 3.4, 9 * k, 3 * k, '#2A1F4C');

  // Side walls: a menu board and a shelf of jars, when there's room.
  const side = win.x - f * 2;
  if (side > 92 * k) {
    const cx = side / 2;
    const bw = Math.min(150 * k, side - 22 * k);
    const bh = Math.min(win.h * 0.78, bw * 1.15);
    const by = win.y + 14 * k;
    neonSign(c, cx, by + bh * 0.46, bw, k);
    // Shelf on the other side.
    const sx = w - side / 2;
    const jars = ['#C7E94B', '#17B8A6', '#9283E6', '#FF3D81'];
    for (let r = 0; r < 2; r++) {
      const sy = win.y + win.h * (0.38 + r * 0.42);
      box(c, sx - bw / 2 - 4 * k, sy, bw + 8 * k, 7 * k, 3 * k, '#4A3570');
      const jw = bw / 4.4;
      for (let i = 0; i < 4; i++) {
        const jx = sx - bw / 2 + (i + 0.55) * (bw / 4) - jw * 0.55;
        const jh = jw * (1.1 + ((i * 7 + r * 5) % 3) * 0.16);
        const col = jars[(i + r * 2) % 4]!;
        box(c, jx, sy - jh, jw, jh, 5 * k, mix(col, '#1C1238', 0.65));
        box(c, jx, sy - jh * 0.66, jw, jh * 0.66, 5 * k, col);
        box(c, jx + jw * 0.08, sy - jh - 5 * k, jw * 0.84, 6 * k, 2 * k, '#2A1F4C');
        // Pickled eyeballs. Nobody asks.
        for (const [ex, ey] of [
          [0.32, 0.22],
          [0.66, 0.36],
          [0.4, 0.5],
        ] as const) {
          oval(c, jx + jw * ex, sy - jh * ey, jw * 0.15, jw * 0.15, '#FFFDF6');
          oval(c, jx + jw * (ex + 0.03), sy - jh * ey, jw * 0.07, jw * 0.07, '#1C1238');
        }
        c.fillStyle = 'rgba(255,255,255,0.35)';
        c.fillRect(jx + jw * 0.12, sy - jh * 0.86, jw * 0.08, jh * 0.6);
      }
    }
  }

  // The scalloped awning along the top.
  const n = Math.max(8, Math.round(w / (46 * k)));
  const aw = w / n;
  const ah = 15 * k;
  for (let i = 0; i < n; i++) {
    c.fillStyle = i % 2 ? '#1A1233' : mix(colour, '#1A1233', 0.18);
    c.beginPath();
    c.moveTo(i * aw, 0);
    c.lineTo((i + 1) * aw, 0);
    c.lineTo((i + 1) * aw, ah);
    c.arc((i + 0.5) * aw, ah, aw / 2, 0, Math.PI);
    c.closePath();
    c.fill();
  }
  c.fillStyle = 'rgba(27, 31, 59, 0.08)';
  c.fillRect(0, 0, w, 4 * k);
}

/** The sign on the wall: a skull in a chef's hat, in neon. */
function neonSign(c: Ctx, x: number, y: number, w: number, k: number): void {
  const s = w / 120;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const tube = (d: string, colour: string) => {
    c.shadowColor = colour;
    c.shadowBlur = 16 * k;
    stroke(c, d, colour, 5);
    stroke(c, d, colour, 5);
    c.shadowBlur = 0;
    stroke(c, d, '#FFFFFF', 1.6);
  };
  tube('M-24-20C-42-22-40-46-22-44C-18-58 18-58 22-44C40-46 42-22 24-20L24-10L-24-10z', '#39E6FF');
  tube('M-24-4C-30 14-22 20-15 22L-15 33L15 33L15 22C22 20 30 14 24-4', '#FF3D81');
  tube('M-12 6L-6 12M-6 6L-12 12M6 6L12 12M12 6L6 12M-5 33L-5 26M5 33L5 26', '#FF3D81');
  c.shadowColor = '#E9FF5B';
  c.shadowBlur = 14 * k;
  c.fillStyle = '#F4FF9E';
  c.textAlign = 'center';
  c.font = "800 17px 'Bricolage Grotesque', sans-serif";
  c.fillText('OPEN LATE', 0, 58);
  c.restore();
}

/** The counter and the worktop: drawn over the customers. */
export function drawCounter(c: Ctx, l: Layout, colour: string): void {
  const { w, h, k, counterY, workY } = l;
  // Counter top.
  c.fillStyle = 'rgba(27, 31, 59, 0.16)';
  c.fillRect(0, counterY - 3 * k, w, 4 * k);
  box(c, -10, counterY, w + 20, 17 * k, 6 * k, '#5A3A6E');
  box(c, -10, counterY, w + 20, 6 * k, 4 * k, '#8A5CA0');
  // Tiles below it.
  const ty = counterY + 17 * k;
  c.fillStyle = darker(colour, 0.14);
  c.fillRect(0, ty, w, workY - ty + 2);
  const s = workY - ty;
  for (let i = 0, x = 0; x < w; x += s * 1.6, i++) {
    c.fillStyle = i % 2 ? mix(colour, '#1A1233', 0.25) : '#1A1233';
    c.fillRect(x + 1, ty + 2, s * 1.6 - 2, s - 3);
  }
  c.fillStyle = 'rgba(27, 31, 59, 0.18)';
  c.fillRect(0, ty, w, 4 * k);

  // Worktop: a big wooden board.
  const g = c.createLinearGradient(0, workY, 0, h);
  g.addColorStop(0, '#46365F');
  g.addColorStop(1, '#2C2144');
  c.fillStyle = g;
  c.fillRect(0, workY, w, h - workY);
  c.fillStyle = '#6C5690';
  c.fillRect(0, workY, w, 3 * k);
  c.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  c.lineWidth = 1.5 * k;
  const r = seeded(3);
  for (let i = 0; i < 7; i++) {
    const y = workY + ((i + 0.7) / 7) * (h - workY);
    const x = r() * w * 0.6;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + w * 0.15, y + 5 * k, x + w * (0.2 + r() * 0.3), y);
    c.stroke();
  }

  // Bottles and a herb pot at the edges, when there's room.
  if (w > 700 * k) {
    const y = workY + (h - workY) * 0.42;
    for (const [x, col] of [
      [w * 0.07, '#F2545B'],
      [w * 0.07 + 32 * k, '#FFC23D'],
    ] as const) {
      oval(c, x, y + 1, 15 * k, 4 * k, 'rgba(27,31,59,0.16)');
      box(c, x - 11 * k, y - 38 * k, 22 * k, 38 * k, 7 * k, col);
      box(c, x - 11 * k, y - 24 * k, 22 * k, 12 * k, 0, '#FFFDF6');
      nozzle(c, x, y - 38 * k, k, darker(col, 0.15));
    }
    const px = w * 0.93;
    oval(c, px, y + 1, 24 * k, 5 * k, 'rgba(27,31,59,0.16)');
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.33;
      oval(
        c,
        px + Math.cos(a) * 22 * k,
        y - 28 * k + Math.sin(a) * 22 * k,
        10 * k,
        5.5 * k,
        i % 2 ? '#4FAF62' : '#3C9A52',
        a,
      );
    }
    box(c, px - 18 * k, y - 28 * k, 36 * k, 28 * k, 6 * k, '#D9703F');
    box(c, px - 21 * k, y - 31 * k, 42 * k, 9 * k, 4 * k, '#EE8A58');
  }
}

function nozzle(c: Ctx, x: number, y: number, k: number, colour: string): void {
  c.beginPath();
  c.moveTo(x - 8 * k, y + 2 * k);
  c.lineTo(x - 3 * k, y - 15 * k);
  c.lineTo(x + 3 * k, y - 15 * k);
  c.lineTo(x + 8 * k, y + 2 * k);
  c.closePath();
  c.fillStyle = colour;
  c.fill();
}

/** Hanging lamps, glowing more as it gets dark, and the evening shade over the room. */
export function drawLamps(c: Ctx, l: Layout, progress: number, t: number): void {
  const night = nightness(progress);
  if (night > 0) {
    c.fillStyle = `rgba(10, 7, 34, ${(night * 0.18).toFixed(3)})`;
    c.fillRect(0, 0, l.w, l.counterY);
  }
  const n = l.w > 760 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const x = (l.w * (i + 0.5)) / n;
    const len = 34 * l.k;
    const sway = Math.sin(t * 0.8 + i * 2) * 0.025;
    c.save();
    c.translate(x, 0);
    c.rotate(sway);
    c.fillStyle = '#4A3B36';
    c.fillRect(-1.2 * l.k, 0, 2.4 * l.k, len);
    const glow = 0.12 + night * 0.4;
    const g = c.createRadialGradient(0, len + 12 * l.k, 2, 0, len + 12 * l.k, 95 * l.k);
    g.addColorStop(0, `rgba(255, 226, 150, ${glow.toFixed(3)})`);
    g.addColorStop(1, 'rgba(255, 226, 150, 0)');
    c.fillStyle = g;
    c.fillRect(-100 * l.k, len - 90 * l.k, 200 * l.k, 200 * l.k);
    oval(c, 0, len + 13 * l.k, 7 * l.k, 7 * l.k, '#FFF3C4');
    c.scale(l.k, l.k);
    c.translate(0, len / l.k);
    shape(c, 'M-20 14C-20-2-8-6 0-6C8-6 20-2 20 14z', '#F2545B');
    shape(c, 'M-15 9C-14 1-8-2-3-3C-9 2-11 6-11 10z', '#FF8F8F');
    c.restore();
  }
}

/** Flames along the back of the worktop when the player is on a run. `heat` 0–1. */
export function drawFlames(c: Ctx, l: Layout, heat: number, t: number): void {
  if (heat < 0.1) return;
  const n = Math.round(l.w / (24 * l.k));
  for (const [colour, size, speed] of [
    ['#FF3D3D', 1, 5],
    ['#FF8A1F', 0.72, 7],
    ['#FFE05A', 0.42, 9],
  ] as const) {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(0, l.workY + 4);
    for (let i = 0; i < n; i++) {
      const x0 = (i / n) * l.w;
      const x1 = ((i + 1) / n) * l.w;
      const lick = 0.55 + 0.45 * Math.sin(t * speed + i * 2.3) * Math.sin(t * speed * 0.37 + i);
      const top = l.workY + 4 - 46 * l.k * heat * size * lick;
      const sway = Math.sin(t * 4 + i) * 5 * l.k;
      c.quadraticCurveTo(x0 + 2, l.workY - 4 * l.k * heat, (x0 + x1) / 2 + sway, top);
      c.quadraticCurveTo(x1 - 2, l.workY - 4 * l.k * heat, x1, l.workY + 4);
    }
    c.closePath();
    c.fill();
  }
}
