/**
 * What is chasing the train in Runaway Train. Each monster is drawn in train
 * units, facing right, with the tip of its nose (or claws) at (0, 0) on the
 * rail and the rest of it behind. Its eyes are drawn apart, so they can glow
 * in a tunnel where nothing else shows.
 */
import type { Monster } from '../music/train';
import { blob, box, poly, rnd } from './trainScenery';

type Ctx = CanvasRenderingContext2D;

export interface MonsterMood {
  time: number;
  /** The music's beat, so it runs in time (it keeps running on its own when there is none). */
  beat: number;
  /** How close it is, 0–1: the closer, the wider the jaws. */
  near: number;
  /** Just hit by a blast, 1 fading to 0. */
  hurt: number;
}

interface Look {
  /** Eyes: place and size. */
  eyes: readonly (readonly [number, number, number])[];
  glow: string;
  /** The inside of its mouth and its teeth, for the big bite at the end. */
  gums: string;
  teeth: string;
  draw: (c: Ctx, m: MonsterMood, jaw: number) => void;
}

/** A round thing with a ragged, furry edge. */
function shaggy(c: Ctx, x: number, y: number, rx: number, ry: number, spikes: number, deep: number, wind = 0): void {
  c.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const r = i % 2 ? 1 : 1 + deep * (0.7 + rnd(i, 3) * 0.6);
    c.lineTo(x + Math.cos(a) * rx * r - (i % 2 ? 0 : wind), y + Math.sin(a) * ry * r);
  }
  c.closePath();
  c.fill();
}

/** A limb with a bend in it. */
function limb(c: Ctx, wide: number, ...p: number[]): void {
  c.lineWidth = wide;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
  c.stroke();
}

function claws(c: Ctx, x: number, y: number, size: number, turn = 0): void {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  for (const dy of [-0.5, 0, 0.5])
    poly(c, 0, (dy - 0.22) * size, 0, (dy + 0.22) * size, size * 1.15, dy * size * 1.3 + size * 0.2);
  c.restore();
}

/** A row of teeth between two points, `tall` long (minus = pointing up). */
function teeth(c: Ctx, x1: number, y1: number, x2: number, y2: number, n: number, tall: number): void {
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 1) / n;
    const mid = (a + b) / 2;
    const long = tall * (i % 2 ? 0.65 : 1);
    poly(
      c,
      ...[x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b],
      ...[x1 + (x2 - x1) * mid, y1 + (y2 - y1) * mid + long],
    );
  }
}

/* ---------------- The zombies, on a railway handcar ---------------- */

interface Outfit {
  skin: string;
  shirt: string;
  hair: string;
  tie?: boolean;
}

function zombie(c: Ctx, o: Outfit, m: MonsterMood, seed: number, arms: readonly [number, number][]): void {
  const sway = Math.sin(m.time * 3 + seed * 2) * 0.06;
  c.strokeStyle = '#2B2747';
  limb(c, 0.3, -0.16, -1.05, -0.2, 0);
  limb(c, 0.3, 0.18, -1.05, 0.26, 0);
  c.save();
  c.rotate(0.12 + sway);
  c.fillStyle = o.shirt;
  poly(c, -0.42, -0.95, 0.4, -0.95, 0.46, -2.05, -0.44, -2.05);
  // Torn along the bottom.
  for (let i = 0; i < 4; i++) poly(c, -0.42 + i * 0.2, -1, -0.22 + i * 0.2, -1, -0.32 + i * 0.2, -0.78);
  if (o.tie) {
    c.fillStyle = '#C73B4E';
    poly(c, 0.08, -2, 0.26, -2, 0.36, -1.3, 0.2, -1.12, 0.1, -1.32);
  }
  c.strokeStyle = o.skin;
  for (const [x, y] of arms) {
    limb(c, 0.22, 0.02, -1.85, x * 0.5, (y - 1.85) / 2 + 0.12, x, y);
    c.fillStyle = o.skin;
    blob(c, x, y, 0.16);
    claws(c, x + 0.05, y, 0.17);
  }
  // The head lolls about.
  c.translate(0.12, -2.1);
  c.rotate(Math.sin(m.time * 2.3 + seed) * 0.16);
  c.fillStyle = o.skin;
  box(c, -0.4, -0.88, 0.84, 0.7, 0.24);
  // The jaw hangs open.
  const jaw = 0.12 + m.near * 0.12 + Math.abs(Math.sin(m.beat * Math.PI + seed)) * 0.08;
  c.fillStyle = '#2A1230';
  box(c, -0.02, -0.34, 0.42, 0.2 + jaw, 0.06);
  c.fillStyle = o.skin;
  box(c, -0.14, -0.16 + jaw, 0.56, 0.17, 0.07);
  c.fillStyle = '#F2EBC8';
  for (const x of [0.03, 0.17, 0.3]) c.fillRect(x, -0.34, 0.08, 0.09);
  c.fillRect(0.1, -0.2 + jaw, 0.08, 0.08);
  c.fillStyle = 'rgba(20, 40, 30, 0.35)';
  blob(c, 0.27, -0.58, 0.17, 0.15);
  blob(c, -0.06, -0.58, 0.13, 0.12);
  c.fillStyle = '#FFF7D8';
  blob(c, 0.28, -0.58, 0.12);
  blob(c, -0.04, -0.57, 0.08);
  c.fillStyle = '#16122B';
  blob(c, 0.32, -0.57, 0.04);
  blob(c, -0.05, -0.55, 0.03);
  c.fillStyle = o.hair;
  for (let i = 0; i < 5; i++)
    poly(c, -0.42 + i * 0.16, -0.8, -0.2 + i * 0.16, -0.82, -0.4 + i * 0.17, -1.12 - (i % 2) * 0.1);
  c.strokeStyle = 'rgba(40, 60, 40, 0.75)';
  limb(c, 0.035, -0.34, -0.42, -0.14, -0.36);
  limb(c, 0.035, -0.28, -0.48, -0.26, -0.32);
  c.restore();
}

function wheelOf(c: Ctx, x: number, r: number, turn: number, rim: string, hub: string): void {
  c.fillStyle = '#0E0D1E';
  blob(c, x, -r, r);
  c.strokeStyle = rim;
  c.lineWidth = r * 0.2;
  c.beginPath();
  c.arc(x, -r, r * 0.8, 0, Math.PI * 2);
  for (let i = 0; i < 4; i++) {
    const a = turn + (i / 4) * Math.PI;
    c.moveTo(x - Math.cos(a) * r * 0.75, -r - Math.sin(a) * r * 0.75);
    c.lineTo(x + Math.cos(a) * r * 0.75, -r + Math.sin(a) * r * 0.75);
  }
  c.stroke();
  c.fillStyle = hub;
  blob(c, x, -r, r * 0.22);
}

const zombies: Look = {
  eyes: [
    [-0.42, -3.7, 0.13],
    [-0.72, -3.7, 0.09],
    [-2.0, -3.85, 0.12],
    [-4.2, -3.85, 0.12],
  ],
  glow: '200, 255, 90',
  gums: '#3B1A3E',
  teeth: '#E9E2B4',
  draw: (c, m) => {
    const pump = Math.sin(m.beat * Math.PI) * 0.3;
    // The one who missed the handcar and is holding on.
    c.save();
    c.translate(-5.2, -1);
    c.rotate(-1.25 + Math.sin(m.time * 9) * 0.06);
    c.translate(0, 1.9);
    zombie(c, { skin: '#8FA86A', shirt: '#5A6B9C', hair: '#5B2E4A' }, m, 4, [
      [0.1, -2.95],
      [0.35, -2.9],
    ]);
    c.restore();
    c.fillStyle = '#3B2E2A';
    box(c, -5.1, -1.12, 4.5, 0.32, 0.06);
    c.fillStyle = '#6E4C35';
    box(c, -5.1, -1.2, 4.5, 0.14, 0.04);
    for (const x of [-4.3, -1.4]) wheelOf(c, x, 0.5, m.beat * 5, '#7B6E80', '#C9A24A');
    const second = (x: number) => -2.6 + pump * (x < -3 ? 1 : -1);
    c.save();
    c.translate(-4.35, -1.15);
    zombie(c, { skin: '#9BBF6B', shirt: '#A8485A', hair: '#2A2140' }, m, 1, [[0.62, second(-4) + 1.1]]);
    c.restore();
    // The pump, going up and down on the beat.
    c.fillStyle = '#4C4257';
    poly(c, -3.35, -1.15, -2.65, -1.15, -2.9, -2.6, -3.1, -2.6);
    c.save();
    c.translate(-3, -2.6);
    c.rotate(-pump * 0.9);
    c.fillStyle = '#C9A24A';
    box(c, -1.15, -0.09, 2.3, 0.18, 0.06);
    box(c, -1.22, -0.22, 0.14, 0.44, 0.05);
    box(c, 1.08, -0.22, 0.14, 0.44, 0.05);
    c.restore();
    c.save();
    c.translate(-1.95, -1.15);
    zombie(c, { skin: '#86B07C', shirt: '#E9E4D6', hair: '#6B4B2E', tie: true }, m, 2, [[0, second(-1) + 1.1]]);
    c.restore();
    c.save();
    c.translate(-0.95, -1.1);
    const grab = Math.sin(m.time * 5) * 0.12;
    zombie(c, { skin: '#A8C46A', shirt: '#7A4FA8', hair: '#D9508C' }, m, 3, [
      [0.95, -2.1 + grab],
      [0.9, -1.6 - grab],
    ]);
    c.restore();
  },
};

/* ---------------- The werewolf ---------------- */

const wolf: Look = {
  eyes: [
    [-1.42, -3.98, 0.17],
    [-1.02, -3.9, 0.13],
  ],
  glow: '255, 176, 46',
  gums: '#5A1430',
  teeth: '#FFFFFF',
  draw: (c, m, jaw) => {
    const run = m.beat * Math.PI * 2;
    const leg = (x: number, y: number, phase: number, colour: string) => {
      const swing = Math.sin(run + phase);
      const up = Math.max(0, Math.cos(run + phase)) * 0.55;
      c.strokeStyle = colour;
      limb(c, 0.52, x, y, x + swing * 0.55 - 0.15, y * 0.5 - up * 0.4, x + swing * 1.1, -0.16 - up);
      c.fillStyle = '#E8E4D8';
      claws(c, x + swing * 1.1 + 0.12, -0.2 - up, 0.22, 0.2);
    };
    leg(-5, -1.8, 2.4, '#1B2230');
    leg(-2.3, -2, 0.6, '#1B2230');
    // Tail and body.
    c.fillStyle = '#2B3547';
    poly(c, -5.4, -2.3, -7.2, -3 + Math.sin(run) * 0.3, -6.6, -2.4, -7, -2 + Math.sin(run) * 0.3, -5.4, -1.7);
    shaggy(c, -4.6, -2.3, 1.35, 1.05, 13, 0.16, 0.12);
    shaggy(c, -3, -2.75, 1.6, 1.35, 15, 0.16, 0.16);
    // A hoodie that used to fit.
    c.fillStyle = '#B3263F';
    c.beginPath();
    c.ellipse(-3.2, -2.7, 1.42, 1.18, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#8A1830';
    poly(c, -4.6, -2.4, -4.2, -1.5, -3.9, -2, -3.5, -1.3, -3.2, -1.9, -2.8, -1.35, -2.5, -2.1, -4, -2.9);
    leg(-4.6, -1.9, 0, '#2B3547');
    leg(-1.9, -2.2, 3, '#2B3547');
    // Head.
    c.fillStyle = '#364358';
    shaggy(c, -2.1, -3.7, 1, 0.98, 12, 0.24, 0.2);
    poly(c, -2.7, -4.35, -2.95, -5.6, -1.95, -4.6);
    poly(c, -2, -4.5, -1.85, -5.7, -1.3, -4.4);
    c.fillStyle = '#8A4358';
    poly(c, -2.6, -4.6, -2.78, -5.25, -2.2, -4.68);
    c.save();
    c.translate(-1.7, -3.25);
    c.rotate(jaw * 0.55);
    c.fillStyle = '#5A1430';
    poly(c, -0.2, -0.3, 1.45, -0.2, 1.3, 0.05, -0.1, 0.2);
    c.fillStyle = '#28324A';
    poly(c, -0.4, -0.05, 1.45, -0.06, 1.35, 0.2, 0.1, 0.42, -0.6, 0.3);
    c.fillStyle = '#FFFFFF';
    teeth(c, 0.15, -0.04, 1.42, -0.05, 6, -0.27);
    c.fillStyle = '#E8607E';
    c.beginPath();
    c.ellipse(0.62, -0.05, 0.48, 0.1, -0.06, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.save();
    c.translate(-1.7, -3.4);
    c.rotate(-jaw * 0.25);
    c.fillStyle = '#42516A';
    poly(c, -0.7, -0.5, 0.2, -0.62, 1.5, -0.28, 1.68, 0.02, 1.5, 0.16, -0.4, 0.2);
    c.fillStyle = '#12151F';
    blob(c, 1.55, -0.16, 0.17, 0.14);
    c.fillStyle = '#FFFFFF';
    teeth(c, 0.05, 0.15, 1.5, 0.13, 7, 0.32);
    c.restore();
  },
};

/* ---------------- The yeti ---------------- */

const yeti: Look = {
  eyes: [
    [-1.75, -4.2, 0.16],
    [-1.18, -4.15, 0.16],
  ],
  glow: '120, 240, 255',
  gums: '#1E3F7A',
  teeth: '#FFFFFF',
  draw: (c, m, jaw) => {
    const arm = (x: number, phase: number, fur: string) => {
      const swing = Math.sin(m.beat * Math.PI + phase);
      const up = Math.max(0, Math.cos(m.beat * Math.PI + phase)) * 1.5;
      const hx = x + 1.1 + swing * 0.8;
      c.strokeStyle = fur;
      limb(c, 1, x, -3.3, x + 0.4 + swing * 0.3, -1.9 - up * 0.5, hx, -0.5 - up);
      c.fillStyle = fur;
      shaggy(c, hx, -0.6 - up, 0.62, 0.55, 9, 0.18);
      c.fillStyle = '#3E6FB0';
      blob(c, hx + 0.2, -0.45 - up, 0.34, 0.3);
      c.fillStyle = '#1B2C55';
      claws(c, hx + 0.4, -0.4 - up, 0.24, 0.5);
    };
    arm(-3.2, Math.PI, '#8FB2DC');
    c.fillStyle = '#7FA3D0';
    for (const x of [-4.9, -3.6]) shaggy(c, x + Math.sin(m.beat * Math.PI + x) * 0.3, -0.7, 0.62, 0.75, 9, 0.15);
    c.fillStyle = '#B9D3F0';
    shaggy(c, -3.9, -2.8, 2, 1.95, 19, 0.13, 0.12);
    c.fillStyle = '#DCEBFB';
    shaggy(c, -3.5, -3.3, 1.55, 1.4, 15, 0.13, 0.12);
    // Head.
    c.fillStyle = '#EDF6FF';
    shaggy(c, -1.75, -4.1, 1.15, 1.12, 14, 0.2, 0.15);
    c.fillStyle = '#C9A06A';
    for (const s of [-1, 1]) {
      c.save();
      c.translate(-1.75 + s * 0.75, -5);
      c.rotate(s * 0.5);
      poly(c, -0.2, 0.15, 0.2, 0.15, s * 0.34, -0.9);
      c.restore();
    }
    c.fillStyle = '#4F86C9';
    box(c, -2.2, -4.55, 1.5, 1.45, 0.5);
    c.fillStyle = '#3465A6';
    poly(c, -2.15, -4.5, -1.45, -4.28, -0.75, -4.5, -0.8, -4.68, -2.1, -4.68);
    c.fillStyle = '#152A57';
    box(c, -2.05, -3.75, 1.25, 0.3 + jaw * 0.6, 0.14);
    c.fillStyle = '#FFFFFF';
    teeth(c, -2, -3.75, -0.85, -3.75, 5, 0.24);
    // Tusks from an underbite.
    poly(c, -2, -3.45 + jaw * 0.6, -1.72, -3.45 + jaw * 0.6, -1.92, -4.05 + jaw * 0.5);
    poly(c, -1.12, -3.45 + jaw * 0.6, -0.84, -3.45 + jaw * 0.6, -0.92, -4.05 + jaw * 0.5);
    c.fillStyle = '#4F86C9';
    box(c, -2.15, -3.5 + jaw * 0.6, 1.4, 0.3, 0.15);
    arm(-3, 0, '#C6DCF4');
  },
};

/* ---------------- The kraken ---------------- */

function arm(c: Ctx, m: MonsterMood, x: number, y: number, tx: number, ty: number, seed: number, wide: number): void {
  const n = 18;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const wave = Math.sin(m.time * 2.6 + seed * 2 - t * 5) * 0.4 * t;
    const px = x + (tx - x) * t;
    const py = y + (ty - y) * t - Math.sin(t * Math.PI) * 1.2 * (seed % 2 ? 1 : -0.4) + wave;
    const r = wide * (1 - t * 0.78);
    c.fillStyle = i % 2 ? '#A83A78' : '#BA4686';
    blob(c, px, py, r);
    if (i % 2 || i < 2) continue;
    c.fillStyle = '#FFB3D1';
    blob(c, px, py + r * 0.5, r * 0.34);
  }
}

const kraken: Look = {
  eyes: [
    [-2.25, -3.5, 0.36],
    [-3.5, -3.65, 0.26],
  ],
  glow: '255, 220, 70',
  gums: '#4A1040',
  teeth: '#FFE9B8',
  draw: (c, m, jaw) => {
    const heave = Math.sin(m.beat * Math.PI) * 0.15;
    arm(c, m, -4, -1.2, -7.4, -4.4, 2, 0.5);
    arm(c, m, -3, -1.6, -0.6, -6.2 + heave, 5, 0.46);
    c.save();
    c.translate(0, heave);
    // The great soft head.
    c.fillStyle = '#7F2A62';
    c.beginPath();
    c.moveTo(-1.4, -1.2);
    c.bezierCurveTo(-1, -3.6, -2.4, -4.4, -3.8, -6.2);
    c.bezierCurveTo(-5.4, -7.4, -7.2, -6.2, -6.4, -4.4);
    c.bezierCurveTo(-5.8, -3, -5, -2.4, -4.8, -1.2);
    c.fill();
    c.fillStyle = '#9C3676';
    c.beginPath();
    c.moveTo(-1.6, -1.6);
    c.bezierCurveTo(-1.3, -3.6, -2.7, -4.4, -4, -5.8);
    c.bezierCurveTo(-5, -6.6, -6.2, -6, -5.8, -4.8);
    c.bezierCurveTo(-5.2, -3.6, -3.4, -3.2, -3.4, -1.6);
    c.fill();
    c.fillStyle = 'rgba(255, 190, 225, 0.4)';
    for (const [x, y, r] of [
      [-5.2, -5.6, 0.24],
      [-4.6, -5, 0.16],
      [-5.5, -4.8, 0.13],
      [-4.2, -5.6, 0.12],
    ] as const)
      blob(c, x, y, r);
    // Beak.
    c.fillStyle = '#2B0A26';
    blob(c, -1.95, -2.3, 0.62, 0.36 + jaw * 0.35);
    c.fillStyle = '#F0C36A';
    poly(c, -2.4, -2.55 - jaw * 0.2, -1.1, -2.35 - jaw * 0.1, -1.7, -2.05 - jaw * 0.2);
    poly(c, -2.35, -2 + jaw * 0.25, -1.3, -2.1 + jaw * 0.2, -1.8, -1.85 + jaw * 0.35);
    c.restore();
    arm(c, m, -4.4, -0.7, -5.6, -0.3, 1, 0.55);
    arm(c, m, -3.2, -0.9, 0, -2.7 + heave, 3, 0.55);
    arm(c, m, -2.6, -0.6, -0.4, -0.5, 4, 0.5);
    c.fillStyle = 'rgba(190, 245, 255, 0.75)';
    for (let i = 0; i < 9; i++) {
      const t = (m.time * 1.4 + rnd(i, 4)) % 1;
      blob(c, -5.6 + rnd(i, 5) * 5 - t * 0.6, -0.2 - Math.sin(t * Math.PI) * (0.8 + rnd(i, 6)), 0.11 * (1 - t * 0.5));
    }
  },
};

/* ---------------- The vampire ---------------- */

const vampire: Look = {
  eyes: [
    [-1.42, -4.32, 0.11],
    [-1.02, -4.3, 0.11],
  ],
  glow: '255, 60, 80',
  gums: '#6A0E26',
  teeth: '#FFFFFF',
  draw: (c, m, jaw) => {
    // One slow flap a bar: he has all the time in the world.
    const flap = Math.sin((m.beat * Math.PI * 2) / 3);
    const wing = (side: number, colour: string, lining: string) => {
      const tipY = -4.4 - flap * 1.7 * side;
      for (const [col, k] of [
        [colour, 1],
        [lining, 0.84],
      ] as const) {
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(-1.9, -3.7);
        c.quadraticCurveTo(-3.6, -5.9 * k - flap * 0.8, -6.6 * k, tipY);
        c.quadraticCurveTo(-5.7 * k, tipY + 1.1, -5.5 * k, tipY + 2.1 * k);
        c.quadraticCurveTo(-4.7 * k, tipY * 0.7, -4.2 * k, -1.7);
        c.quadraticCurveTo(-3.4, -2.5, -2.7, -1.3);
        c.fill();
      }
    };
    c.save();
    c.globalAlpha *= 0.85;
    c.translate(0.4, -0.5);
    wing(-0.6, '#1A0712', '#5A0E24');
    c.restore();
    // Suit, trailing legs.
    c.strokeStyle = '#1E0B18';
    limb(c, 0.42, -2.6, -2.3, -3.7, -1.5, -4.8, -1.35 + flap * 0.15);
    limb(c, 0.42, -2.5, -2.1, -3.4, -1.1, -4.5, -0.8 + flap * 0.15);
    c.fillStyle = '#1E0B18';
    c.save();
    c.translate(-2, -3);
    c.rotate(0.65);
    box(c, -0.55, -0.85, 1.1, 1.75, 0.3);
    c.fillStyle = '#A8142F';
    poly(c, 0.05, -0.8, 0.5, -0.75, 0.35, 0.6);
    c.fillStyle = '#F7F1E8';
    poly(c, 0.15, -0.85, 0.5, -0.8, 0.36, -0.2);
    c.restore();
    wing(1, '#2B0B1A', '#B0152F');
    // Collar, head and very good hair.
    c.fillStyle = '#B0152F';
    poly(c, -2.35, -3.3, -2.3, -4.7, -1.55, -3.55);
    poly(c, -1.3, -3.4, -0.55, -4.05, -1, -3.2);
    c.fillStyle = '#E6DDF0';
    box(c, -1.85, -4.85, 1.15, 1.3, 0.5);
    poly(c, -1.65, -3.95, -0.8, -3.95, -1.2, -3.4);
    poly(c, -1.8, -4.4, -2.2, -4.75, -1.75, -4.05);
    c.fillStyle = '#17101F';
    c.beginPath();
    c.moveTo(-1.95, -4.35);
    c.quadraticCurveTo(-2.05, -5.25, -1.2, -5.2);
    c.quadraticCurveTo(-0.6, -5.15, -0.68, -4.55);
    c.lineTo(-0.95, -4.78);
    c.lineTo(-1.2, -4.45);
    c.lineTo(-1.5, -4.8);
    c.fill();
    c.fillStyle = '#4A0A1E';
    box(c, -1.42, -4, 0.62, 0.13 + jaw * 0.28, 0.08);
    c.fillStyle = '#FFFFFF';
    poly(c, -1.36, -4, -1.22, -4, -1.3, -3.72);
    poly(c, -1.02, -4, -0.88, -4, -0.94, -3.72);
    // Grabby hands.
    c.strokeStyle = '#1E0B18';
    limb(c, 0.32, -1.6, -3.1, -0.9, -2.7, -0.35, -3 + flap * 0.2);
    c.fillStyle = '#E6DDF0';
    blob(c, -0.3, -3.02 + flap * 0.2, 0.17);
    claws(c, -0.22, -3.02 + flap * 0.2, 0.2);
  },
};

/* ---------------- The ghost train ---------------- */

const ghost: Look = {
  eyes: [
    [-1.55, -3.35, 0.34],
    [-0.72, -3.3, 0.28],
  ],
  glow: '90, 255, 190',
  gums: '#0E3A33',
  teeth: '#D8FFEF',
  draw: (c, m, jaw) => {
    c.save();
    c.globalAlpha *= 0.9;
    // Cold fire streaming off it.
    for (let i = 0; i < 9; i++) {
      const t = (m.time * 0.9 + rnd(i, 2)) % 1;
      const x = -1.6 - i * 0.6 - t * 1.6;
      const s = (1 - t) * (0.5 + rnd(i, 3) * 0.5);
      c.fillStyle = `rgba(70, 255, 180, ${0.4 * (1 - t)})`;
      poly(c, x + s, -3.6, x - s * 0.4, -3.4, x - s * 2.2, -4.2 - t * 1.4);
    }
    c.fillStyle = 'rgba(46, 130, 112, 0.85)';
    box(c, -6.6, -3.9, 5.2, 2.7, 0.4);
    c.fillStyle = 'rgba(120, 255, 205, 0.32)';
    box(c, -6.4, -3.7, 4.8, 0.22, 0.1);
    for (const x of [-5.6, -4.3, -3]) c.fillRect(x, -3.9, 0.12, 2.7);
    c.fillStyle = 'rgba(30, 90, 80, 0.95)';
    poly(c, -3.4, -3.8, -3.6, -5.3, -2.4, -5.3, -2.6, -3.8);
    box(c, -3.8, -5.6, 1.6, 0.36, 0.1);
    for (const x of [-5.6, -4.1, -2.6]) wheelOf(c, x, 0.62, m.beat * 5, '#5CD9AE', '#D8FFEF');
    // The front is a skull, because of course it is.
    c.fillStyle = '#C9F5E3';
    c.beginPath();
    c.ellipse(-1.35, -3.35, 1.32, 1.3, 0, 0, Math.PI * 2);
    c.fill();
    box(c, -1.95, -2.8, 1.65, 0.8, 0.2);
    c.fillStyle = '#0B2A26';
    blob(c, -1.55, -3.35, 0.44, 0.42);
    blob(c, -0.72, -3.3, 0.36, 0.38);
    poly(c, -1.2, -2.75, -1.02, -3.02, -0.88, -2.74);
    box(c, -1.9, -2.12, 1.55, 0.3 + jaw * 0.7, 0.05);
    c.fillStyle = '#F2FFFA';
    for (let i = 0; i < 6; i++) box(c, -1.88 + i * 0.26, -2.2, 0.2, 0.34, 0.05);
    c.save();
    c.translate(0, jaw * 0.62);
    // A cow-catcher for a jaw.
    c.fillStyle = '#A6DCC8';
    poly(c, -2.1, -1.6, -0.2, -1.6, 0.05, -0.5, -2, -0.5);
    c.fillStyle = '#F2FFFA';
    for (let i = 0; i < 6; i++) poly(c, -1.88 + i * 0.27, -1.6, -1.68 + i * 0.27, -1.6, -1.78 + i * 0.27, -1.98);
    c.strokeStyle = '#2E7A69';
    for (let i = 0; i < 4; i++) limb(c, 0.06, -1.7 + i * 0.42, -1.5, -1.75 + i * 0.5, -0.6);
    c.restore();
    c.strokeStyle = '#4FA58D';
    limb(c, 0.05, -2.2, -4.3, -1.9, -4, -2.05, -3.75, -1.8, -3.6);
    c.restore();
  },
};

/* ---------------- The sandworm ---------------- */

const worm: Look = {
  eyes: [
    [-2.35, -5.45, 0.16],
    [-1.75, -5.62, 0.16],
    [-2.8, -5.05, 0.12],
  ],
  glow: '255, 210, 60',
  gums: '#7A1A2C',
  teeth: '#FFF1CF',
  draw: (c, m, jaw) => {
    const heave = Math.sin(m.beat * Math.PI) * 0.2;
    // Up out of the ground and over, one ring at a time.
    const n = 15;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = -7.4 + t * 5.6;
      const y = 0.4 - Math.sin(t * Math.PI * 0.62) * 4.6 + Math.sin(m.time * 4 - i * 0.7) * 0.12 + heave * t;
      const r = 1.3 + Math.sin(t * Math.PI) * 0.25;
      c.fillStyle = i % 2 ? '#8E3B4E' : '#A84A58';
      blob(c, x, y, r);
      c.fillStyle = 'rgba(255, 180, 120, 0.28)';
      blob(c, x - 0.1, y - r * 0.5, r * 0.55, r * 0.28);
      if (i % 2) continue;
      c.fillStyle = '#5E2038';
      poly(c, x - 0.3, y - r * 0.92, x + 0.25, y - r * 0.95, x - 0.35, y - r - 0.6);
    }
    c.save();
    c.translate(-1.45, -3.75 + heave);
    c.rotate(0.28);
    const open = 1.15 + jaw * 0.45;
    c.fillStyle = '#C45A5C';
    c.beginPath();
    c.ellipse(0, 0, 1.15, open + 0.35, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#4A0F24';
    c.beginPath();
    c.ellipse(0.12, 0, 0.92, open, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#1E0412';
    c.beginPath();
    c.ellipse(0.12, 0, 0.42, open * 0.48, 0, 0, Math.PI * 2);
    c.fill();
    // Rings and rings of teeth, turning slowly.
    c.fillStyle = '#FFF1CF';
    for (const [ring, count, long] of [
      [1, 14, 0.42],
      [0.66, 10, 0.32],
    ] as const)
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + m.time * (ring === 1 ? 0.35 : -0.5);
        const at = (r: number, b: number): [number, number] => [0.12 + Math.cos(b) * 0.92 * r, Math.sin(b) * open * r];
        poly(c, ...at(ring, a - 0.13), ...at(ring, a + 0.13), ...at(ring - long, a));
      }
    c.restore();
    c.fillStyle = 'rgba(255, 190, 110, 0.8)';
    for (let i = 0; i < 12; i++) {
      const t = (m.time * 1.2 + rnd(i, 4)) % 1;
      blob(c, -7.6 + rnd(i, 5) * 2.6 - t, 0.1 - Math.sin(t * Math.PI) * (1 + rnd(i, 6) * 1.4), 0.2 * (1 - t));
    }
  },
};

/* ---------------- The robot ---------------- */

const robot: Look = {
  eyes: [[-1.95, -5.15, 0.2]],
  glow: '255, 40, 70',
  gums: '#20233F',
  teeth: '#AEB6D6',
  draw: (c, m, jaw) => {
    const stomp = Math.abs(Math.sin(m.beat * Math.PI)) * 0.12;
    // Tracks.
    c.fillStyle = '#0D0E1E';
    box(c, -5.6, -1.35, 4.2, 1.35, 0.62);
    c.strokeStyle = '#4A5078';
    c.lineWidth = 0.13;
    c.setLineDash([0.3, 0.22]);
    c.lineDashOffset = -m.beat * 4;
    c.beginPath();
    c.roundRect(-5.52, -1.27, 4.04, 1.2, 0.56);
    c.stroke();
    c.setLineDash([]);
    for (const x of [-4.8, -3.5, -2.2]) wheelOf(c, x, 0.42, m.beat * 6, '#6C739C', '#FF3D66');
    c.save();
    c.translate(0, -stomp);
    // The arm at the back, with a saw.
    c.strokeStyle = '#30355A';
    limb(c, 0.5, -3.6, -3.9, -2.5, -5.6, -0.9, -6.1);
    c.save();
    c.translate(-0.75, -6.1);
    c.rotate(m.time * 14);
    c.fillStyle = '#C3CAE6';
    c.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = i % 2 ? 0.62 : 0.84;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.fill();
    c.fillStyle = '#FF3D66';
    blob(c, 0, 0, 0.2);
    c.restore();
    // Body.
    c.fillStyle = '#3B4170';
    poly(c, -5.2, -4.6, -2, -4.5, -1.7, -3.2, -2.3, -1.2, -4.9, -1.2, -5.5, -3);
    c.fillStyle = '#4E5690';
    poly(c, -4.6, -4.4, -2.2, -4.35, -1.95, -3.3, -2.5, -2.4, -4.4, -2.4);
    c.fillStyle = '#FFC23D';
    for (let i = 0; i < 4; i++)
      poly(c, -4.5 + i * 0.5, -1.75, -4.25 + i * 0.5, -1.75, -4.45 + i * 0.5, -1.35, -4.7 + i * 0.5, -1.35);
    c.fillStyle = `rgba(255, 61, 102, ${0.6 + 0.4 * Math.sin(m.beat * Math.PI * 2)})`;
    blob(c, -4.15, -3.35, 0.42);
    c.fillStyle = '#FFD7DF';
    blob(c, -4.15, -3.35, 0.17);
    // Head: a slab with one red eye and a grille for a mouth.
    c.fillStyle = '#2A2F54';
    box(c, -3.1, -5.8, 1.95, 1.35, 0.18);
    c.fillStyle = '#4E5690';
    box(c, -3.1, -5.8, 1.95, 0.3, 0.12);
    c.fillStyle = '#0B0B18';
    box(c, -2.75, -5.35, 1.6, 0.4, 0.1);
    box(c, -2.5, -4.75, 1.35, 0.3 + jaw * 0.4, 0.06);
    c.fillStyle = '#AEB6D6';
    for (let i = 0; i < 4; i++) c.fillRect(-2.4 + i * 0.32, -4.75, 0.16, 0.26);
    c.fillStyle = '#4E5690';
    box(c, -2.6, -4.55 + jaw * 0.4, 1.5, 0.3, 0.08);
    c.strokeStyle = '#6C739C';
    limb(c, 0.07, -2.9, -5.8, -3.2, -6.7);
    c.fillStyle = '#FF3D66';
    blob(c, -3.2, -6.75, 0.13);
    // The front arm: a claw that opens and shuts.
    c.strokeStyle = '#4E5690';
    limb(c, 0.56, -3.4, -3.9, -2, -2.4, -1, -2.9);
    c.fillStyle = '#6C739C';
    blob(c, -2, -2.4, 0.38);
    const grip = 0.25 + jaw * 0.35;
    for (const s of [-1, 1]) {
      c.save();
      c.translate(-0.95, -2.9);
      c.rotate(s * grip);
      c.fillStyle = '#C3CAE6';
      poly(c, -0.1, s * 0.02, 0.5, s * 0.42, 1.1, s * 0.05, 0.5, s * 0.12);
      c.restore();
    }
    c.restore();
  },
};

const LOOK: Record<Monster, Look> = { zombies, wolf, yeti, kraken, bat: vampire, ghost, worm, robot };

/** Lean and bounce, shared by the monster and its eyes. */
function pose(c: Ctx, kind: Monster, m: MonsterMood): void {
  const flies = kind === 'bat';
  const heavy = kind === 'zombies' || kind === 'ghost' || kind === 'robot';
  const bounce = flies ? Math.sin(m.time * 1.6) * 0.4 : heavy ? 0 : -Math.abs(Math.sin(m.beat * Math.PI)) * 0.3;
  c.translate(0, bounce);
  if (m.hurt <= 0) return;
  c.translate(-3, -1.5);
  c.rotate(-m.hurt * 0.35);
  c.translate(3, 1.5);
}

const jawOf = (m: MonsterMood) =>
  0.3 + m.near * 0.55 + Math.max(0, Math.sin(m.beat * Math.PI)) * 0.2 + (m.hurt > 0 ? 0.3 : 0);

export function drawMonster(c: Ctx, kind: Monster, m: MonsterMood): void {
  const look = LOOK[kind];
  c.save();
  pose(c, kind, m);
  look.draw(c, m, jawOf(m));
  if (kind !== 'zombies') drawEyes(c, look, m, 1, false);
  c.restore();
}

/** Only the eyes, burning in the dark. */
export function drawMonsterEyes(c: Ctx, kind: Monster, m: MonsterMood, alpha: number): void {
  c.save();
  pose(c, kind, m);
  drawEyes(c, LOOK[kind], m, alpha, true);
  c.restore();
}

function drawEyes(c: Ctx, look: Look, m: MonsterMood, alpha: number, burning: boolean): void {
  for (const [i, [x, y, r]] of look.eyes.entries()) {
    if (burning)
      for (const [k, a] of [
        [3.4, 0.12],
        [2.3, 0.2],
        [1.5, 0.35],
      ] as const) {
        c.fillStyle = `rgba(${look.glow}, ${a * alpha})`;
        blob(c, x, y, r * k);
      }
    c.save();
    c.translate(x, y);
    c.rotate(i % 2 ? -0.25 : 0.25);
    // Squeezed shut for a moment when a blast hits.
    const open = m.hurt > 0.5 ? 0.18 : 0.72;
    c.fillStyle = `rgba(${look.glow}, ${alpha})`;
    c.beginPath();
    c.ellipse(0, 0, r, r * open, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = `rgba(20, 8, 20, ${alpha})`;
    c.beginPath();
    c.ellipse(r * 0.25, 0, r * 0.2, r * open * 0.85, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}

/** The jaws close over the whole screen. `shut` goes from 0 (open) to 1. */
export function drawBite(c: Ctx, kind: Monster, w: number, h: number, shut: number): void {
  if (shut <= 0) return;
  const look = LOOK[kind];
  const n = Math.max(6, Math.round(w / 110));
  const tooth = w / n;
  const long = Math.min(h * 0.34, tooth * 1.7);
  const reach = (h / 2 + long * 0.5) * Math.min(1, shut);
  for (const top of [true, false]) {
    c.save();
    if (!top) {
      c.translate(0, h);
      c.scale(1, -1);
    }
    const y = reach - long;
    c.fillStyle = look.teeth;
    for (let i = -1; i <= n; i++) {
      const x = (i + (top ? 0 : 0.5)) * tooth;
      const l = long * (0.8 + rnd(i, top ? 5 : 6) * 0.2);
      c.beginPath();
      c.moveTo(x, y - 2);
      c.quadraticCurveTo(x + tooth * 0.2, y + l * 0.6, x + tooth * 0.5, y + l);
      c.quadraticCurveTo(x + tooth * 0.85, y + l * 0.6, x + tooth, y - 2);
      c.fill();
      c.fillStyle = 'rgba(30, 10, 40, 0.16)';
      poly(c, x + tooth * 0.56, y, x + tooth, y, x + tooth * 0.5, y + l);
      c.fillStyle = look.teeth;
    }
    c.fillStyle = look.gums;
    c.beginPath();
    c.moveTo(0, -10);
    c.lineTo(0, y + long * 0.08);
    for (let i = 0; i < n * 2; i++) {
      const x = (i / 2) * tooth;
      c.quadraticCurveTo(x + tooth * 0.25, y + long * (i % 2 ? 0.02 : 0.24), x + tooth * 0.5, y + long * 0.08);
    }
    c.lineTo(w, -10);
    c.fill();
    c.restore();
  }
}
