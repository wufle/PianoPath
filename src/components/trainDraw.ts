/**
 * Draws Runaway Train: the engine and its wagon of speakers, the rings over the
 * track, tunnels, stations, fire and the gauges. The places it goes through are
 * in trainScenery.ts and what is chasing it is in trainMonsters.ts.
 *
 * The chimney never moves on screen: the world slides past it, so a ring is
 * straight above the chimney exactly on its beat.
 */
import {
  MAX_SPEAKERS,
  STOP_BEATS,
  type Rating,
  type Stretch,
  type Target,
  type TrainGame,
  type TrainLevel,
} from '../music/train';
import { drawBite, drawMonster, drawMonsterEyes, type MonsterMood } from './trainMonsters';
import { LOOKS, blob, box, drawBackdrop, drawWeather, poly, rnd, type SceneLook, type View } from './trainScenery';

type Ctx = CanvasRenderingContext2D;

const STEEL = '#0F1122';
const PLATE = '#262A47';
const CHROME = '#C9D1EA';
export const EARLY_COLOUR = '#FF9F45';
export const LATE_COLOUR = '#3D9BE9';
const FONT = "'Bricolage Grotesque', 'Figtree', system-ui, sans-serif";

/** Rings hang this high over the rail; the chimney's top is just below (in train units). */
const RING_Y = -5.9;
const CHIMNEY_Y = -4.55;
const CEILING = -7.4;
/** The wagon behind the engine: where it starts, its length, and how the speakers are stacked. */
const WAGON_X = -9.75;
const WAGON_LONG = 4.1;
const COLUMNS = MAX_SPEAKERS / 2;

interface Puff {
  /** Place along the track, in beats. */
  x: number;
  /** Height over the rail and speeds, in train units (per second). */
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  kind: 'smoke' | 'spark';
  colour: string;
}

interface FloatingWord {
  text: string;
  colour: string;
  x: number;
  age: number;
}

/** A value on a spring: bounces and settles. */
class Spring {
  value = 0;
  speed = 0;
  constructor(
    private stiffness: number,
    private damping: number,
  ) {}
  step(dt: number): void {
    this.speed += (-this.stiffness * this.value - this.damping * this.speed) * dt;
    this.value += this.speed * dt;
  }
}

const FIRE = '255, 150, 50';
const BLUE_FIRE = '90, 200, 255';

/** Everything that moves by itself between frames: springs, fire, smoke, and the monster. */
export class TrainFx {
  readonly bounce = new Spring(190, 13);
  readonly tilt = new Spring(120, 7);
  readonly shake = new Spring(520, 11);
  /** The needle of the early/late gauge, −1 to 1. */
  needle = 0;
  needleTo = 0;
  gap = 0.65;
  puffs: Puff[] = [];
  words: FloatingWord[] = [];
  /** When each ring was hit (screen time), by its beat. */
  lit = new Map<number, { at: number; rating: Rating }>();
  /** When each speaker was switched on. */
  speakers: number[] = [];
  time = 0;
  /** The last jet of fire from the chimney. */
  flame = { at: -9, size: 0, rgb: FIRE };
  /** The last blast from the speakers. */
  blastAt = -9;
  /** When the monster caught the train, or was thrown off for good. */
  caughtAt: number | null = null;
  beatenAt: number | null = null;
  private lunge = 0;
  private idle = 0;

  constructor(private readonly calm: boolean) {}

  hit(rating: Rating | 'extra', target: Target | null, off: number, room: number, pos: number, dark: boolean): void {
    const good = rating === 'perfect' || rating === 'good';
    this.bounce.speed += good ? 2.3 : 0.9;
    if (!good && !this.calm) this.tilt.speed += rating === 'late' ? -0.6 : 0.6;
    this.needleTo = Math.max(-1, Math.min(1, off / room));
    if (target && rating !== 'extra') this.lit.set(target.beat, { at: this.time, rating });
    if (good) {
      // In the dark every flame looks the same: how close it was stays a secret.
      const best = rating === 'perfect' && !dark;
      this.flame = { at: this.time, size: best ? 1 : 0.82, rgb: best ? BLUE_FIRE : FIRE };
      for (let i = 0; i < 4; i++) this.smoke(pos, CHIMNEY_Y - 1.6 - i * 0.7, -2.4 - i * 0.4, 0.32 + i * 0.07, 1.4);
      if (!dark) this.sparks(pos, RING_Y, best ? 14 : 7, best ? '170, 235, 255' : '255, 200, 90');
      return;
    }
    for (let i = 0; i < 4; i++) this.smoke(pos, CHIMNEY_Y - 0.1 - i * 0.12, -1.2 - i * 0.3, 0.26, 0.9);
    this.lunge = Math.min(1, this.lunge + 0.35);
    if (!dark)
      this.words.push({
        text: rating === 'early' ? 'Early' : rating === 'late' ? 'Late' : 'Extra',
        colour: rating === 'late' ? LATE_COLOUR : EARLY_COLOUR,
        x: pos,
        age: 0,
      });
  }

  private smoke(x: number, y: number, vy: number, size: number, life: number): void {
    const vx = (Math.random() - 0.5) * 0.7;
    this.puffs.push({ x, y, vx, vy, size, age: 0, life, kind: 'smoke', colour: '46, 42, 66' });
  }

  private sparks(x: number, y: number, n: number, colour: string): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random();
      const fast = 2.6 + Math.random() * 3.2;
      this.puffs.push({
        ...{ x, y, vx: Math.cos(a) * fast, vy: Math.sin(a) * fast, size: 0.07 + Math.random() * 0.07 },
        ...{ age: 0, life: 0.35 + Math.random() * 0.3, kind: 'spark', colour },
      });
    }
  }

  miss(target: Target, pos: number): void {
    this.lunge = Math.min(1, this.lunge + 0.6);
    if (target.ring) this.sparks(target.beat, RING_Y, 5, '255, 80, 80');
    if (!this.calm) this.shake.speed += 1.6;
    this.smoke(pos, CHIMNEY_Y, -1, 0.3, 0.9);
  }

  /** A run of hits: the speakers fire, and one more comes on (up to all of them). */
  blast(speakers: number): void {
    while (this.speakers.length < speakers) this.speakers.push(this.time);
    this.blastAt = this.time;
    this.lunge = 0;
    if (!this.calm) this.shake.speed += 3;
  }

  /** The band comes back in after a tunnel. */
  drop(): void {
    if (!this.calm) this.shake.speed += 4;
  }

  caught(): void {
    this.caughtAt = this.time;
    if (!this.calm) this.shake.speed += 6;
  }

  beaten(speakers: number): void {
    this.blast(speakers);
    this.beatenAt = this.time;
  }

  step(dt: number, pos: number, gap: number, speed: number): void {
    this.time += dt;
    // Small steps keep the springs steady when a frame takes long.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const d = Math.min(left, 1 / 120);
      this.bounce.step(d);
      this.tilt.step(d);
      this.shake.step(d);
    }
    this.needle += (this.needleTo - this.needle) * Math.min(1, dt * 11);
    this.gap += (gap - this.gap) * Math.min(1, dt * 2.6);
    this.lunge = Math.max(0, this.lunge - dt * 0.9);
    // Exhaust: a dark ribbon behind the pipes.
    this.idle -= dt;
    if (this.idle < 0 && dt > 0) {
      this.idle = speed < 0.05 ? 0.4 : 0.13;
      this.smoke(pos - 0.02, CHIMNEY_Y - 0.1, -1.1, 0.2, 1.1);
    }
    for (const p of this.puffs) {
      p.age += dt;
      p.y += p.vy * dt;
      p.vy *= 1 - Math.min(1, dt * 1.8);
      if (p.kind === 'spark') p.vy += dt * 9;
    }
    this.puffs = this.puffs.filter((p) => p.age < p.life);
    for (const word of this.words) word.age += dt;
    this.words = this.words.filter((word) => word.age < 0.9);
  }

  /** Where the tip of the monster's nose is, in train units from the chimney. */
  get monsterX(): number {
    if (this.caughtAt !== null) {
      const t = smooth((this.time - this.caughtAt) / 0.55);
      return this.restX + (-3.4 - this.restX) * t;
    }
    if (this.beatenAt !== null) return this.restX - (this.time - this.beatenAt) ** 1.4 * 7;
    const since = this.time - this.blastAt;
    const recoil = since < 1.2 ? Math.sin(Math.min(1, since / 0.25) * (Math.PI / 2)) * (1 - since / 1.2) * 2.2 : 0;
    return this.restX + this.lunge * 1.2 - recoil;
  }

  private get restX(): number {
    return WAGON_X - 0.15 - this.gap * 4.4;
  }

  /** How shut the jaws are over the screen, 0–1. */
  get bite(): number {
    if (this.caughtAt === null) return 0;
    const t = this.time - this.caughtAt;
    return t < 0.5 ? 0 : Math.min(1, (t - 0.5) / 0.32) ** 2;
  }
}

export interface TrainPicture {
  level: TrainLevel;
  game: TrainGame;
  /** Where the chimney is, in beats along the track. */
  pos: number;
  /** Speed of the train compared with full speed, 0–1. */
  speed: number;
  /** The colour of the engine's lights. */
  colour: string;
  /** Beats counted in at the start (sets where the station is). */
  lead: number;
  /** Beat of the music now, for everything that moves in time (null while standing). */
  beat: number | null;
  /** Just the picture, without the gauges (for the level tiles). */
  bare?: boolean;
}

const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/** Soft round sprites for smoke and fog, drawn once. */
const sprites = new Map<string, HTMLCanvasElement>();
function sprite(rgb: string): HTMLCanvasElement {
  let s = sprites.get(rgb);
  if (!s) {
    s = document.createElement('canvas');
    s.width = s.height = 64;
    const c = s.getContext('2d')!;
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${rgb}, 1)`);
    g.addColorStop(0.55, `rgba(${rgb}, 0.75)`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    sprites.set(rgb, s);
  }
  return s;
}

function soft(c: Ctx, rgb: string, x: number, y: number, rx: number, ry: number, alpha: number): void {
  c.globalAlpha = Math.max(0, Math.min(1, alpha));
  c.drawImage(sprite(rgb), x - rx, y - ry, rx * 2, ry * 2);
  c.globalAlpha = 1;
}

/* ---------------- The train ---------------- */

/** A line of light: a wide faint one under a thin bright one. */
function neonLine(c: Ctx, colour: string, wide: number, path: () => void): void {
  c.strokeStyle = colour;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  path();
  const alpha = c.globalAlpha;
  c.globalAlpha = alpha * 0.28;
  c.lineWidth = wide * 3.4;
  c.stroke();
  c.globalAlpha = alpha;
  c.lineWidth = wide;
  c.stroke();
}

function wheel(c: Ctx, x: number, r: number, angle: number, colour: string, spokes: number): void {
  c.save();
  c.translate(x, -r);
  c.fillStyle = '#080914';
  blob(c, 0, 0, r);
  c.strokeStyle = '#5A6188';
  c.lineWidth = r * 0.1;
  c.beginPath();
  c.arc(0, 0, r * 0.93, 0, Math.PI * 2);
  c.stroke();
  neonLine(c, colour, r * 0.09, () => c.arc(0, 0, r * 0.72, 0, Math.PI * 2));
  c.rotate(angle);
  c.strokeStyle = '#6B739C';
  c.lineWidth = r * 0.17;
  c.beginPath();
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    c.moveTo(0, 0);
    c.lineTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
  }
  c.stroke();
  c.fillStyle = CHROME;
  blob(c, 0, 0, r * 0.2);
  c.restore();
}

/** The driver: hood up, headphones on, nodding to the beat. */
function driver(c: Ctx, colour: string, worried: boolean, blink: boolean): void {
  c.fillStyle = '#1A1C33';
  box(c, -0.62, 0.28, 1.25, 0.8, 0.3);
  // Hood.
  c.fillStyle = '#2E3158';
  c.beginPath();
  c.ellipse(-0.06, -0.04, 0.58, 0.6, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#C98A62';
  c.beginPath();
  c.ellipse(0.12, 0.05, 0.4, 0.44, 0, 0, Math.PI * 2);
  c.fill();
  // A fringe in the engine's colour.
  c.fillStyle = colour;
  poly(c, -0.3, -0.12, -0.2, -0.44, 0.2, -0.48, 0.5, -0.2, 0.3, -0.24, 0.16, -0.04, 0.02, -0.24, -0.12, 0);
  c.fillStyle = '#12142A';
  const tall = blink ? 0.03 : worried ? 0.13 : 0.08;
  for (const x of [0.1, 0.38]) blob(c, x, 0.08, 0.06, tall);
  c.strokeStyle = '#12142A';
  c.lineWidth = 0.05;
  c.lineCap = 'round';
  c.beginPath();
  if (worried) c.ellipse(0.26, 0.33, 0.07, 0.08, 0, 0, Math.PI * 2);
  else {
    // Half a smile. Never a whole one.
    c.moveTo(0.14, 0.32);
    c.quadraticCurveTo(0.3, 0.36, 0.4, 0.25);
  }
  c.stroke();
  // Headphones.
  c.strokeStyle = CHROME;
  c.lineWidth = 0.09;
  c.beginPath();
  c.arc(-0.06, -0.06, 0.6, -Math.PI * 0.95, -Math.PI * 0.2);
  c.stroke();
  c.fillStyle = STEEL;
  box(c, -0.36, -0.18, 0.3, 0.46, 0.12);
  c.fillStyle = colour;
  blob(c, -0.21, 0.05, 0.09);
}

/** The engine. (0, 0) is on the rail under the chimney; sizes are in train units. */
function engine(c: Ctx, colour: string, turn: number, fx: TrainFx, nod: number, worried: boolean): void {
  const lift = -Math.abs(fx.bounce.value) * 0.55;
  c.fillStyle = STEEL;
  box(c, -5.25, -1.5, 6.3, 0.45, 0.06);
  // The plough: a jaw of steel spikes.
  c.fillStyle = '#3C426B';
  poly(c, 0.75, -1.65, 1.35, -1.5, 2.35, -0.12, 0.75, -0.12);
  c.fillStyle = CHROME;
  for (let i = 0; i < 4; i++) {
    const x = 0.95 + i * 0.32;
    const y = -1.15 + i * 0.32;
    poly(c, x, y - 0.14, x, y + 0.14, x + 0.72, y + 0.12);
  }

  c.save();
  c.translate(-2, -1.2);
  c.rotate(fx.tilt.value * 0.1);
  c.translate(2, 1.2 + lift);

  // Boiler: black plates with a hard edge of light along the top.
  const metal = c.createLinearGradient(0, -3.5, 0, -1.3);
  metal.addColorStop(0, '#5A628F');
  metal.addColorStop(0.16, '#343A60');
  metal.addColorStop(0.55, '#1D2039');
  metal.addColorStop(1, '#0D0E1C');
  c.fillStyle = metal;
  poly(c, -3.6, -3.45, 0.45, -3.45, 1.12, -2.75, 1.2, -1.35, -3.6, -1.35);
  c.fillStyle = 'rgba(8, 9, 20, 0.7)';
  for (const x of [-2.7, -1.55, -0.45]) c.fillRect(x, -3.45, 0.07, 2.1);
  c.fillStyle = CHROME;
  for (const x of [-3.25, -2.15, -1, 0.15]) for (const y of [-3.2, -1.6]) blob(c, x, y, 0.045);
  // Lightning down the side.
  c.fillStyle = colour;
  poly(
    c,
    ...[-3.3, -2.75, -1.7, -2.75, -1.95, -2.4, -0.55, -2.4, -0.8, -2.08, 0.95, -2.02],
    ...[-1.35, -1.72, -1.1, -2.06, -2.45, -2.06, -2.2, -2.42, -3.3, -2.42],
  );
  c.fillStyle = 'rgba(255, 255, 255, 0.4)';
  poly(c, -3.3, -2.75, -1.7, -2.75, -1.75, -2.67, -3.3, -2.67);
  // Slanted headlights: it looks angry because it is.
  c.fillStyle = '#080914';
  poly(c, 0.42, -3.2, 1.1, -2.62, 1.12, -2.3, 0.5, -2.62);
  c.fillStyle = '#FFF4B8';
  poly(c, 0.56, -3, 1.06, -2.58, 1.06, -2.42, 0.62, -2.7);

  // Side pipes, spitting a little fire.
  c.strokeStyle = CHROME;
  c.lineWidth = 0.2;
  c.lineCap = 'round';
  for (const [x, y] of [
    [-3.1, -3.9],
    [-2.55, -4.12],
  ] as const) {
    c.beginPath();
    c.moveTo(x + 0.9, -3.3);
    c.lineTo(x + 0.55, y);
    c.lineTo(x, y);
    c.stroke();
    const f = 0.35 + 0.25 * Math.sin(fx.time * 31 + x * 9);
    c.fillStyle = 'rgba(255, 150, 50, 0.85)';
    poly(c, x - 0.05, y - 0.1, x - 0.05, y + 0.1, x - 0.2 - f, y - 0.04);
  }

  // The chimney, kicking with every shot.
  const squash = 1 + Math.max(-0.14, Math.min(0.14, fx.bounce.value * 0.9));
  c.save();
  c.translate(0, -3.4);
  c.scale(2 - squash, squash);
  c.fillStyle = '#1A1D35';
  poly(c, -0.3, 0, 0.3, 0, 0.42, -1.12, -0.42, -1.12);
  c.fillStyle = 'rgba(255, 255, 255, 0.18)';
  poly(c, -0.2, 0, -0.06, 0, -0.1, -1.1, -0.28, -1.1);
  c.fillStyle = CHROME;
  box(c, -0.52, -1.2, 1.04, 0.2, 0.06);
  box(c, -0.4, -0.42, 0.8, 0.1, 0.04);
  const hot = Math.max(0, 1 - (fx.time - fx.flame.at) / 0.6);
  c.fillStyle = `rgba(${fx.flame.rgb}, ${0.35 + hot * 0.65})`;
  c.beginPath();
  c.ellipse(0, -1.17, 0.36, 0.07, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();

  // Cab.
  c.fillStyle = '#4A2F52';
  poly(c, -5.05, -4.3, -3.3, -4.3, -3.15, -2.9, -5.05, -2.9);
  c.save();
  c.beginPath();
  c.moveTo(-4.8, -4.35);
  c.lineTo(-3.62, -4.35);
  c.lineTo(-3.4, -2.95);
  c.lineTo(-4.8, -2.95);
  c.clip();
  c.translate(-4.16, -3.42 + nod * 0.1);
  c.rotate(nod * -0.1);
  driver(c, colour, worried, Math.sin(fx.time * 1.3) > 0.985);
  c.restore();
  c.fillStyle = metal;
  poly(c, -5.15, -3.05, -3.2, -3.05, -3.2, -1.35, -5.15, -1.35);
  c.fillStyle = '#1D2039';
  poly(c, -5.15, -4.4, -4.8, -4.4, -4.8, -2.9, -5.15, -2.9);
  poly(c, -3.62, -4.4, -3.35, -4.4, -3.12, -2.9, -3.4, -2.9);
  // A heartbeat on the cab door.
  neonLine(c, colour, 0.07, () => {
    c.moveTo(-4.75, -2.1);
    c.lineTo(-4.55, -2.1);
    c.lineTo(-4.4, -2.65);
    c.lineTo(-4.15, -1.6);
    c.lineTo(-3.98, -2.1);
    c.lineTo(-3.55, -2.1);
  });
  // Roof with a fin.
  c.fillStyle = STEEL;
  poly(c, -5.6, -4.25, -5.3, -4.62, -3.5, -4.62, -2.8, -4.25);
  poly(c, -5.3, -4.6, -5.55, -5.15, -4.5, -4.6);
  neonLine(c, colour, 0.06, () => {
    c.moveTo(-5.5, -4.24);
    c.lineTo(-2.9, -4.24);
  });
  c.restore();

  wheel(c, -4.35, 0.52, turn / 0.52, colour, 5);
  wheel(c, 0.35, 0.52, turn / 0.52, colour, 5);
  wheel(c, -2.8, 0.88, turn / 0.88, colour, 6);
  wheel(c, -0.95, 0.88, turn / 0.88, colour, 6);
  const a = turn / 0.88;
  const px = Math.cos(a) * 0.46;
  const py = Math.sin(a) * 0.46;
  c.fillStyle = PLATE;
  poly(c, -0.05, -1.25, 1.05, -1.25, 1.05, -0.62, 0.1, -0.62);
  c.strokeStyle = CHROME;
  c.lineCap = 'round';
  c.lineWidth = 0.18;
  c.beginPath();
  c.moveTo(-2.8 + px, -0.88 + py);
  c.lineTo(-0.95 + px, -0.88 + py);
  c.stroke();
  c.lineWidth = 0.12;
  c.beginPath();
  c.moveTo(-0.95 + px, -0.88 + py);
  c.lineTo(-0.3 + px * 0.9, -0.94);
  c.lineTo(0.1, -0.94);
  c.stroke();
}

/** The wagon: six speakers in a stack, switched on one by one, thumping on the beat. */
function soundWagon(c: Ctx, colour: string, turn: number, fx: TrainFx, beat: number | null): void {
  const long = WAGON_LONG;
  const kick = beat === null ? 0 : Math.exp(-(((beat % 1) + 1) % 1) * 5);
  c.fillStyle = STEEL;
  box(c, -0.1, -0.98, long + 0.75, 0.18, 0.05);
  poly(c, 0, -1.32, long, -1.32, long - 0.2, -0.85, 0.2, -0.85);
  c.save();
  c.translate(long / 2, -1);
  c.rotate(fx.tilt.value * -0.05);
  c.translate(-long / 2, 1 - Math.abs(fx.bounce.value) * 0.15);
  const w = long / COLUMNS;
  for (let i = 0; i < MAX_SPEAKERS; i++) {
    const x = (i % COLUMNS) * w;
    const y = i < COLUMNS ? -2.72 : -4.1;
    const since = fx.speakers[i] === undefined ? -1 : fx.time - fx.speakers[i]!;
    const on = since >= 0;
    c.fillStyle = '#090A16';
    box(c, x + 0.02, y, w - 0.04, 1.36, 0.08);
    c.fillStyle = on ? '#2A2E50' : '#1B1D33';
    box(c, x + 0.07, y + 0.05, w - 0.14, 1.26, 0.06);
    const cx = x + w / 2;
    const cy = y + 0.8;
    const push = on ? 1 + kick * 0.14 + Math.max(0, 0.5 - since) * 0.5 : 1;
    c.fillStyle = '#07080F';
    blob(c, cx, cy, 0.44);
    c.fillStyle = on ? '#454C7C' : '#2B2E48';
    blob(c, cx, cy, 0.34 * push);
    c.fillStyle = on ? colour : '#15172A';
    blob(c, cx, cy, 0.14 * push);
    if (on) neonLine(c, colour, 0.055 + kick * 0.03, () => c.arc(cx, cy, 0.46, 0, Math.PI * 2));
    c.fillStyle = on ? colour : '#0D0E1C';
    blob(c, cx - 0.2, y + 0.21, 0.09);
    blob(c, cx + 0.2, y + 0.21, 0.09);
  }
  c.restore();
  // Lights along the edge, jumping like a meter.
  const bars = 14;
  const loud = 0.25 + (fx.speakers.length / MAX_SPEAKERS) * 0.75;
  for (let i = 0; i < bars; i++) {
    const up =
      beat === null ? 0.1 : (0.25 + 0.75 * kick) * (0.4 + 0.6 * Math.abs(Math.sin(i * 1.7 + fx.time * 7))) * loud;
    c.fillStyle = up * bars > i * 0.5 ? colour : '#2B2E48';
    box(c, 0.12 + (i * (long - 0.24)) / bars, -1.24, (long - 0.24) / bars - 0.07, 0.2, 0.03);
  }
  for (const x of [0.6, 1.5, long - 1.5, long - 0.6]) wheel(c, x, 0.42, turn / 0.42, colour, 4);
}

/** The blast from the speakers: hoops of sound flying back at the monster. */
function drawBlast(c: Ctx, colour: string, since: number): void {
  if (since > 0.8) return;
  for (let i = 0; i < 4; i++) {
    const t = since / 0.55 - i * 0.14;
    if (t < 0 || t > 1) continue;
    c.globalAlpha = (1 - t) * 0.95;
    neonLine(c, colour, 0.2 * (1 - t * 0.6), () =>
      c.ellipse(WAGON_X - t * 5.5, -2.8, 0.5 + t * 0.8, 1.2 + t * 2.4, 0, Math.PI * 0.5, Math.PI * 1.5),
    );
  }
  c.globalAlpha = 1;
}

/* ---------------- Track, rings, stations and tunnels ---------------- */

function drawTrack(c: Ctx, v: View, look: SceneLook, along: number): void {
  const { w, h, u, rail } = v;
  c.fillStyle = look.ballast;
  c.fillRect(0, rail - u * 0.12, w, u * 0.75);
  c.fillStyle = 'rgba(0, 0, 0, 0.1)';
  const stones = u * 0.5;
  for (let i = Math.floor(along / stones); i * stones - along < w + stones; i++) {
    const s = u * (0.05 + rnd(i, 91) * 0.06);
    blob(c, i * stones - along + rnd(i, 92) * stones, rail + u * (0.2 + rnd(i, 93) * 0.38), s * 1.3, s);
  }
  const gap = u * 0.95;
  c.fillStyle = '#241F35';
  for (let i = Math.floor(along / gap) - 1; i * gap - along < w + gap; i++)
    box(c, i * gap - along, rail + u * 0.08, u * 0.5, u * 0.2, u * 0.04);
  c.fillStyle = '#3F456B';
  c.fillRect(0, rail, w, u * 0.14);
  c.fillStyle = '#A9B3D8';
  c.fillRect(0, rail, w, u * 0.05);
  // The bank in front.
  c.fillStyle = look.ground;
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= w + 12; x += 12)
    c.lineTo(
      x,
      rail + u * (0.62 + Math.sin((x + along) / (u * 1.7)) * 0.07 + Math.sin((x + along) / (u * 0.61)) * 0.04),
    );
  c.lineTo(w, h);
  c.fill();
}

/** Black blades of grass right at the front, rushing past. */
function drawVerge(c: Ctx, v: View, look: SceneLook, along: number): void {
  const { w, h, u, rail } = v;
  const shift = along * 1.35;
  const gap = u * 0.8;
  c.fillStyle = look.groundDark;
  for (let i = Math.floor(shift / gap) - 1; i * gap - shift < w + gap; i++) {
    const r = rnd(i, 61);
    if (r < 0.35) continue;
    const x = i * gap - shift + r * gap;
    const y = rail + u * (1.15 + rnd(i, 62) * 0.9);
    if (y > h + u) continue;
    const s = u * (0.3 + rnd(i, 63) * 0.35);
    c.beginPath();
    for (const [dx, tall] of [
      [-0.45, 0.6],
      [0, 1],
      [0.45, 0.65],
    ] as const) {
      c.moveTo(x + dx * s - s * 0.12, y);
      c.quadraticCurveTo(x + dx * s, y - s * tall * 0.6, x + dx * s * 1.6, y - s * tall);
      c.quadraticCurveTo(x + dx * s + s * 0.1, y - s * tall * 0.5, x + dx * s + s * 0.12, y);
    }
    c.fill();
  }
}

/** Sizes of rings: quick notes have small ones close together. */
const ringSize = (every: number) => (every < 1 ? 0.74 : every > 1 ? 1.28 : 1);

/** The post a ring hangs from, and the back half of the ring. Drawn in train units at the ring's place. */
function drawRing(
  c: Ctx,
  target: Target,
  neon: string,
  lit: { at: number; rating: Rating } | undefined,
  time: number,
  front: boolean,
): void {
  const size = ringSize(target.every);
  const missed = target.state === 'missed';
  const good = !!lit && (lit.rating === 'perfect' || lit.rating === 'good');
  const since = lit ? time - lit.at : 0;
  if (!front) {
    c.strokeStyle = '#171930';
    c.lineWidth = 0.17;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(1.15 * size, 0);
    c.lineTo(1.15 * size, -6.5);
    c.lineTo(0.72 * size, RING_Y);
    c.stroke();
    c.strokeStyle = '#4A5078';
    c.lineWidth = 0.05;
    c.stroke();
  }
  c.save();
  c.translate(0, RING_Y);
  if (missed) c.rotate(0.35);
  const pop = good ? 1 + 0.35 * Math.exp(-since * 7) : 1;
  c.scale(size * pop, size * pop);
  if (good && front) {
    const glow = 0.25 + 0.75 * Math.exp(-since * 3);
    soft(c, lit.rating === 'perfect' ? '140, 225, 255' : '255, 190, 90', 0, 0, 1.5, 0.9, glow * 0.7);
  }
  const from = front ? 0 : Math.PI;
  // A missed ring is dead and broken.
  const to = front ? (missed ? Math.PI * 0.62 : Math.PI) : Math.PI * 2;
  c.strokeStyle = missed ? '#3A3D55' : '#0C0D1C';
  c.lineCap = 'round';
  c.lineWidth = 0.3;
  c.beginPath();
  c.ellipse(0, 0, 0.78, 0.27, 0, from, to);
  c.stroke();
  if (!missed)
    neonLine(c, good ? (lit.rating === 'perfect' ? '#D6F6FF' : '#FFE3A0') : neon, good ? 0.15 : 0.11, () =>
      c.ellipse(0, 0, 0.78, 0.27, 0, from, to),
    );
  c.restore();
}

/** The jet of fire from the chimney, up through the ring. */
function drawFlame(c: Ctx, fx: TrainFx): void {
  const t = (fx.time - fx.flame.at) / 0.42;
  if (t < 0 || t >= 1) return;
  const { rgb, size } = fx.flame;
  const tall = 3.9 * Math.sin(Math.min(1, t * 3.2) * (Math.PI / 2)) * (1 - t * t * 0.55) * size;
  const wide = 0.62 * (1 - t) ** 0.6 * size;
  const base = CHIMNEY_Y - 0.05 - t * t * 1.4;
  const tongue = (k: number, high: number, colour: string) => {
    const lick = Math.sin(fx.time * 47) * 0.14 * k;
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(-wide * 0.55 * k, base);
    c.bezierCurveTo(
      -wide * 1.5 * k,
      base - tall * 0.4 * high,
      -wide * 0.4 * k,
      base - tall * 0.6 * high,
      lick,
      base - tall * high,
    );
    c.bezierCurveTo(
      wide * 0.5 * k,
      base - tall * 0.62 * high,
      wide * 1.5 * k,
      base - tall * 0.36 * high,
      wide * 0.55 * k,
      base,
    );
    c.fill();
  };
  soft(c, rgb, 0, base - tall * 0.45, 1.9 * size, tall * 0.75 + 0.5, 0.5 * (1 - t));
  tongue(1.25, 1, `rgba(${rgb}, ${0.6 * (1 - t)})`);
  tongue(0.9, 0.82, `rgba(${rgb}, ${0.95 * (1 - t * 0.6)})`);
  tongue(0.52, 0.6, `rgba(255, 250, 225, ${1 - t * 0.7})`);
}

/** A stop on the line: a bunker with its name in lights. (0, 0) is where the chimney stops. */
function drawStation(c: Ctx, name: string, neon: string, fx: TrainFx, cheering: boolean): void {
  c.fillStyle = '#1B1D33';
  poly(c, -11.5, -0.4, -10.8, -5.4, -2.8, -5.4, -2.1, -0.4);
  c.fillStyle = '#272A48';
  poly(c, -10.8, -5.4, -10.3, -6, -3.3, -6, -2.8, -5.4);
  c.fillStyle = 'rgba(0, 0, 0, 0.28)';
  for (const x of [-9, -7, -5]) c.fillRect(x, -5.4, 0.08, 5);
  // Slit windows and a heavy door.
  for (const x of [-10, -4.7]) {
    c.fillStyle = '#0A0B18';
    box(c, x - 0.1, -4.2, 1.7, 0.6, 0.08);
    c.fillStyle = '#FFC861';
    box(c, x, -4.1, 1.5, 0.4, 0.05);
  }
  c.fillStyle = '#3B3F66';
  box(c, -7.7, -3.6, 1.6, 3.1, 0.1);
  for (let i = 0; i < 6; i++) {
    c.fillStyle = i % 2 ? '#14152B' : '#FFB52E';
    poly(c, -7.7 + i * 0.27, -0.95, -7.43 + i * 0.27, -0.95, -7.33 + i * 0.27, -1.35, -7.6 + i * 0.27, -1.35);
  }
  // Spikes along the roof.
  c.fillStyle = '#4A5078';
  for (let i = 0; i < 12; i++) poly(c, -10.2 + i * 0.58, -5.95, -9.95 + i * 0.58, -5.95, -10.08 + i * 0.58, -6.6);
  // People who made it, with their arms up if you did too.
  for (const [i, x] of [2.5, 3.4, 9.6, 10.6, 11.4].entries()) {
    const hop = cheering ? Math.abs(Math.sin(fx.time * 6.5 + i * 1.3)) * 0.5 : 0;
    const tall = 0.9 + rnd(i, 9) * 0.25;
    c.save();
    c.translate(x, -0.55 - hop);
    c.scale(tall, tall);
    c.fillStyle = ['#3B3F72', '#5A2E62', '#234E5E', '#4B3A7A', '#6A2A4A'][i]!;
    box(c, -0.38, -1.5, 0.76, 1.5, 0.28);
    c.fillStyle = ['#B9805A', '#E3B48C', '#7A4E38', '#D59C74', '#94613F'][i]!;
    blob(c, 0.02, -1.85, 0.34);
    c.fillStyle = ['#1B1D33', '#FF5AA5', '#2B1B16', '#36D6C4', '#C94A2E'][i]!;
    c.beginPath();
    c.ellipse(-0.04, -1.98, 0.4, 0.3, -0.2, Math.PI * 0.95, Math.PI * 2.02);
    c.fill();
    if (cheering) {
      c.strokeStyle = c.fillStyle = '#C89070';
      c.lineWidth = 0.17;
      c.lineCap = 'round';
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(0.3 * s, -1.25);
        c.lineTo(0.52 * s, -2.3);
      }
      c.stroke();
      neonLine(c, neon, 0.09, () => {
        c.moveTo(0.52, -2.35);
        c.lineTo(0.7, -3);
      });
    }
    c.restore();
  }
  // The name, in lights.
  c.font = `800 0.72px ${FONT}`;
  const wide = Math.max(3, c.measureText(name.toUpperCase()).width + 0.9);
  c.fillStyle = '#171930';
  for (const x of [4.9, 4.4 + wide - 0.4]) box(c, x, -3.4, 0.16, 3);
  c.fillStyle = '#0A0B18';
  box(c, 4.4, -4.5, wide, 1.4, 0.16);
  neonLine(c, neon, 0.06, () => c.roundRect(4.55, -4.35, wide - 0.3, 1.1, 0.1));
  c.fillStyle = neon;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(name.toUpperCase(), 4.4 + wide / 2, -3.77);
  // Platform.
  c.fillStyle = '#34385C';
  box(c, -24, -0.55, 40, 0.6, 0.06);
  for (let i = 0; i < 56; i++) {
    c.fillStyle = i % 2 ? '#14152B' : '#FFB52E';
    const x = -24 + i * 0.71;
    poly(c, x, -0.35, x + 0.71, -0.35, x + 0.86, -0.55, x + 0.15, -0.55);
  }
}

/** Where a tunnel's mouths are, in beats: halfway between the rings on either side. */
const mouths = (s: Stretch) => ({ from: s.from - 0.5, to: s.to - 0.5 });

/** The hillside a tunnel runs through, with its brick inside (behind the train). */
function drawTunnelBack(c: Ctx, v: View, look: SceneLook, xa: number, xb: number): void {
  const { u, rail } = v;
  const slope = u * 3.2;
  c.fillStyle = look.rockDark;
  c.beginPath();
  c.moveTo(xa - slope, rail);
  c.quadraticCurveTo(xa - u, rail - u * 5, xa + u * 0.4, -u);
  c.lineTo(xb - u * 0.4, -u);
  c.quadraticCurveTo(xb + u, rail - u * 5, xb + slope, rail);
  c.fill();
  c.fillStyle = look.rock;
  c.beginPath();
  c.moveTo(xa - slope * 0.8, rail);
  c.quadraticCurveTo(xa - u * 0.2, rail - u * 5, xa + u * 1.6, -u);
  c.lineTo(xb - u * 0.9, -u);
  c.quadraticCurveTo(xb + u * 0.5, rail - u * 5, xb + slope * 0.7, rail);
  c.fill();
  // Inside: bricks fading into the dark.
  const top = rail + CEILING * u;
  c.fillStyle = '#1C1630';
  c.fillRect(xa, top, xb - xa, rail - top + u * 0.1);
  const bw = u * 1.1;
  const bh = u * 0.5;
  c.save();
  c.beginPath();
  c.rect(Math.max(0, xa), top, Math.min(v.w, xb) - Math.max(0, xa), rail - top);
  c.clip();
  for (let row = 0; row * bh < rail - top; row++)
    for (let col = Math.floor(Math.max(0, -xa) / bw) - 1; xa + col * bw < Math.min(v.w, xb); col++) {
      c.fillStyle = `rgba(170, 150, 255, ${0.04 + rnd(col * 13 + row, 17) * 0.09})`;
      box(c, xa + col * bw + (row % 2) * bw * 0.5, top + row * bh, bw * 0.93, bh * 0.88, u * 0.05);
    }
  c.restore();
}

/** The stone arch at a tunnel's mouth; the train passes behind it. */
function drawMouth(c: Ctx, v: View, x: number): void {
  const { u, rail } = v;
  const top = rail + CEILING * u;
  c.fillStyle = '#5C5F86';
  box(c, x - u * 0.55, top - u * 0.2, u * 1.1, rail - top + u * 0.6, u * 0.08);
  box(c, x - u * 0.85, top - u * 0.95, u * 1.7, u * 0.85, u * 0.12);
  c.fillStyle = 'rgba(10, 8, 26, 0.4)';
  for (let y = 0; top + y * u < rail; y++) {
    c.fillRect(x - u * 0.55, top + y * u + u * 0.62, u * 1.1, u * 0.06);
    c.fillRect(x + (y % 2 ? 0.12 : -0.2) * u, top + (y - 0.35) * u + u * 0.05, u * 0.06, u * 0.92);
  }
  c.fillStyle = 'rgba(255, 255, 255, 0.18)';
  c.fillRect(x - u * 0.55, top, u * 0.12, rail - top);
}

/** The roof of rock over the tunnel, in front of the train's steam. */
function drawTunnelRoof(c: Ctx, v: View, look: SceneLook, xa: number, xb: number): void {
  const { u, rail } = v;
  const top = rail + CEILING * u;
  const a = Math.max(-u, xa);
  const b = Math.min(v.w + u, xb);
  if (b <= a) return;
  c.fillStyle = look.rockDark;
  c.fillRect(a, top - u * 0.3, b - a, u * 0.35);
  // Little stalactites.
  const gap = u * 1.4;
  for (let i = Math.floor((a - xa) / gap); xa + i * gap < b; i++) {
    const x = xa + (i + rnd(i, 81)) * gap;
    if (x < xa + u || x > xb - u) continue;
    const s = u * (0.2 + rnd(i, 82) * 0.5);
    c.beginPath();
    c.moveTo(x - s * 0.4, top);
    c.lineTo(x + s * 0.4, top);
    c.lineTo(x, top + s);
    c.fill();
  }
}

/** Slime that glows and eyes that blink on a tunnel's walls: something to find, never on the beat. */
function drawTunnelLife(c: Ctx, v: View, xa: number, xb: number, time: number, alpha: number): void {
  const { u, rail } = v;
  const top = rail + CEILING * u;
  const gap = u * 1.9;
  for (let i = Math.max(0, Math.floor(-xa / gap)); xa + i * gap < Math.min(xb, v.w); i++) {
    const x = xa + (i + rnd(i, 101)) * gap;
    if (x > xb - u || x < xa + u) continue;
    const y = top + u * (0.7 + rnd(i, 102) * 2);
    if (rnd(i, 103) < 0.4) {
      const glow = 0.5 + 0.5 * Math.sin(time * (0.6 + rnd(i, 104)) + i * 2.4);
      soft(c, '120, 255, 200', x, y, u * 0.45, u * 0.45, alpha * 0.4 * glow);
      c.fillStyle = `rgba(190, 255, 225, ${alpha * (0.35 + 0.5 * glow)})`;
      blob(c, x, y, u * 0.07);
    } else if (Math.sin(time * 0.9 + i * 5) > -0.75) {
      c.fillStyle = `rgba(255, 90, 80, ${alpha * 0.9})`;
      const open = Math.sin(time * 1.7 + i) > 0.93 ? 0.02 : 0.13;
      for (const dx of [-0.19, 0.19]) blob(c, x + dx * u, y, u * 0.12, u * open);
      c.fillStyle = `rgba(20, 16, 34, ${alpha})`;
      for (const dx of [-0.17, 0.21]) blob(c, x + dx * u, y, u * 0.05, Math.min(u * 0.08, u * open));
    }
  }
}

/* ---------------- Gauges ---------------- */

function gauge(c: Ctx, x: number, y: number, r: number): void {
  c.fillStyle = 'rgba(4, 5, 14, 0.5)';
  blob(c, x, y + r * 0.06, r * 1.12);
  c.fillStyle = '#5A628F';
  blob(c, x, y, r * 1.06);
  c.fillStyle = '#11132A';
  blob(c, x, y, r * 0.98);
}

function needle(c: Ctx, x: number, y: number, r: number, angle: number): void {
  c.save();
  c.translate(x, y + r * 0.22);
  c.rotate(angle);
  c.fillStyle = '#FFFFFF';
  poly(c, -r * 0.06, 0, 0, -r * 0.84, r * 0.06, 0);
  c.restore();
  c.fillStyle = CHROME;
  blob(c, x, y + r * 0.22, r * 0.11);
}

function arc(c: Ctx, x: number, y: number, r: number, from: number, to: number, colour: string, wide: number): void {
  c.strokeStyle = colour;
  c.lineWidth = wide;
  c.lineCap = 'butt';
  c.beginPath();
  c.arc(x, y + r * 0.22, r * 0.78, -Math.PI / 2 + from, -Math.PI / 2 + to);
  c.stroke();
}

function drawGauges(c: Ctx, v: View, scene: TrainPicture, fx: TrainFx, dark: number): void {
  const r = Math.max(30, Math.min(54, v.u * 1.45));
  const pad = r * 0.34;
  const y = pad + r;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const label = Math.max(10, r * 0.25);

  // Early / late.
  const x = pad + r;
  gauge(c, x, y, r);
  arc(c, x, y, r, -1.25, -0.38, EARLY_COLOUR, r * 0.18);
  arc(c, x, y, r, -0.38, 0.38, '#2EE58F', r * 0.18);
  arc(c, x, y, r, 0.38, 1.25, LATE_COLOUR, r * 0.18);
  c.fillStyle = CHROME;
  c.font = `800 ${label}px ${FONT}`;
  c.fillText(dark > 0.5 ? '?' : 'beat', x, y + r * 0.62);
  c.globalAlpha = 1 - dark * 0.85;
  needle(c, x, y, r, fx.needle * 1.2);
  c.globalAlpha = 1;
  // How far away the monster is.
  const x2 = v.w - pad - r;
  gauge(c, x2, y, r);
  arc(c, x2, y, r, -1.25, -0.65, '#FF3D5A', r * 0.18);
  arc(c, x2, y, r, -0.65, 0, '#FFC23D', r * 0.18);
  arc(c, x2, y, r, 0, 1.25, '#2EE58F', r * 0.18);
  const danger = fx.gap < 0.28 && Math.sin(fx.time * 9) > 0;
  c.fillStyle = danger ? '#FF5A70' : CHROME;
  c.font = `800 ${label}px ${FONT}`;
  c.fillText(danger ? 'run!' : 'gap', x2, y + r * 0.62);
  const shiver = fx.gap < 0.28 ? Math.sin(fx.time * 40) * 0.04 : 0;
  needle(c, x2, y, r, -1.2 + fx.gap * 2.4 + shiver);

  // The line on a map: stops at the ends, tunnels and mist on the way, and what is behind you.
  const from = x + r * 1.75;
  const to = x2 - r * 1.75;
  const { game } = scene;
  if (to - from < 60) return;
  const my = pad + r * 0.5;
  const at = (beat: number) => from + (Math.max(0, Math.min(game.length, beat)) / game.length) * (to - from);
  const t = Math.max(6, r * 0.2);
  c.fillStyle = 'rgba(6, 7, 18, 0.72)';
  box(c, from - t * 1.6, my - t * 1.7, to - from + t * 3.2, t * 3.4, t * 1.7);
  for (const s of game.stretches) {
    const xa = at(s.from);
    const wide = at(s.to) - xa;
    c.fillStyle = s.kind === 'tunnel' ? '#000000' : s.kind === 'mist' ? '#8FA3B5' : '#5A628F';
    if (s.kind === 'tunnel') {
      box(c, xa, my - t * 0.95, wide, t * 1.9, t * 0.4);
      c.strokeStyle = '#8D92B8';
      c.lineWidth = 1.5;
      c.stroke();
    } else if (s.kind === 'mist')
      for (let q = 0; q < wide - 2; q += t * 1.2) box(c, xa + q, my - t * 0.22, t * 0.7, t * 0.44, 2);
    else c.fillRect(xa, my - t * 0.22, wide, t * 0.44);
  }
  c.fillStyle = CHROME;
  blob(c, from, my, t * 0.65);
  blob(c, to, my, t * 0.65);
  const here = at(scene.pos);
  if (fx.beatenAt === null) {
    const back = Math.max(from - t, here - t * (1.7 + fx.gap * 3.4));
    c.fillStyle = 'rgba(255, 61, 90, 0.35)';
    blob(c, back, my, t * (1.15 + 0.25 * Math.sin(fx.time * 6)));
    c.fillStyle = '#FF3D5A';
    blob(c, back, my, t * 0.72);
  }
  c.fillStyle = '#FFFFFF';
  blob(c, here, my, t * 1.25);
  c.fillStyle = scene.colour;
  blob(c, here, my, t * 0.92);
}

/* ---------------- The whole picture ---------------- */

/** Where everything goes for a canvas this big. */
export function trainView(w: number, h: number, bare = false): View & { chimney: number; perBeat: number } {
  // On a tall phone screen the train gets bigger and the ground higher, so the sky doesn't take over.
  const tall = h > w;
  // The pictures on the menu move in close on the monster and the speakers.
  const u = bare ? Math.min(h / 8.8, w / 15) : Math.max(7, Math.min(h / 11.8, w / (tall ? 21 : 26), 46));
  return {
    w,
    h,
    u,
    rail: h - Math.max(u * 1.7, h * (tall ? 0.2 : 0.13)),
    // Room behind the train for what is chasing it.
    chimney: w * (bare ? 0.96 : tall ? 0.68 : 0.6),
    perBeat: Math.max(u * (tall ? 3.6 : 4.4), w * 0.12),
  };
}

export function drawTrainScene(canvas: HTMLCanvasElement, scene: TrainPicture, fx: TrainFx): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const c = canvas.getContext('2d');
  if (!c) return;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);

  const v = trainView(w, h, scene.bare);
  // A knock of the camera on blasts and drops.
  const knock = Math.max(-0.3, Math.min(0.3, fx.shake.value)) * v.u;
  c.translate(knock * 0.5, knock);
  const { u, rail, chimney, perBeat } = v;
  const { game, level, pos } = scene;
  const look = LOOKS[level.scene];
  const along = pos * perBeat + 10000;
  const xOf = (beat: number) => chimney + (beat - pos) * perBeat;
  const onScreen = (x: number, margin: number) => x > -margin && x < w + margin;
  /** Draw in train units with (0, 0) on the rail at `x`. */
  const at = (x: number, draw: () => void) => {
    c.save();
    c.translate(x, rail);
    c.scale(u, u);
    draw();
    c.restore();
  };

  // How far into the dark, and into the mist, the engine is (0–1).
  let dark = 0;
  let mist = 0;
  for (const s of game.stretches) {
    const m = mouths(s);
    const inside = Math.min(smooth((pos - m.from) / 0.9), smooth((m.to - pos) / 0.7));
    if (s.kind === 'tunnel') dark = Math.max(dark, inside);
    if (s.kind === 'mist')
      mist = Math.max(mist, Math.min(smooth((pos - m.from + 2) / 2), smooth((m.to - pos + 1) / 2)));
  }

  drawBackdrop(c, v, look, along, fx.time);

  const starts = -scene.lead / 2;
  const ends = game.length + STOP_BEATS / 2;
  for (const [place, name] of [
    [starts, level.from],
    [ends, level.to],
  ] as const) {
    const x = xOf(place);
    if (onScreen(x, u * 26)) at(x, () => drawStation(c, name, look.neon, fx, place === ends && game.won));
  }
  drawTrack(c, v, look, along);

  const tunnels = game.stretches
    .filter((s) => s.kind === 'tunnel')
    .map((s) => {
      const m = mouths(s);
      return { xa: xOf(m.from), xb: xOf(m.to) };
    });
  const near = tunnels.filter((t) => t.xb > -u * 5 && t.xa < w + u * 5);
  for (const t of near) drawTunnelBack(c, v, look, t.xa, t.xb);

  for (const target of game.targets) {
    const x = xOf(target.beat);
    if (!onScreen(x, u * 3)) continue;
    if (target.ring) at(x, () => drawRing(c, target, look.neon, fx.lit.get(target.beat), fx.time, false));
  }

  // The monster, then the train it is after.
  const turn = (along / u) % 100000;
  const mood: MonsterMood = {
    time: fx.time,
    beat: scene.beat ?? fx.time * 1.2,
    near: 1 - fx.gap,
    hurt: Math.max(0, 1 - (fx.time - fx.blastAt) / 0.8),
  };
  const monsterAt = chimney + fx.monsterX * u;
  const monsterShows = monsterAt > -u * 1.5;
  const chase = (draw: () => void) => {
    if (monsterShows) at(monsterAt, () => (c.scale(MONSTER_SIZE, MONSTER_SIZE), draw()));
  };
  const nod = scene.beat === null ? 0 : Math.abs(Math.sin(scene.beat * Math.PI));
  at(chimney + WAGON_X * u, () => soundWagon(c, scene.colour, turn, fx, scene.beat));
  at(chimney, () => engine(c, scene.colour, turn, fx, nod, fx.gap < 0.3));
  chase(() => drawMonster(c, level.monster, mood));
  at(chimney, () => drawBlast(c, scene.colour, fx.time - fx.blastAt));

  drawVerge(c, v, look, along);
  // Long notes: a numbered lamp on each beat they are held for.
  for (const target of game.targets) {
    const x = xOf(target.beat);
    if (!onScreen(x, u * 3) && !onScreen(xOf(target.beat + target.every), u * 3)) continue;
    if (target.kind !== 'open' || target.every <= 1) continue;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `800 ${u * 0.62}px ${FONT}`;
    for (let i = 0; i < target.every; i++) {
      const lx = xOf(target.beat + i);
      const passed = lx <= chimney;
      c.fillStyle = passed ? look.neon : 'rgba(255, 255, 255, 0.9)';
      blob(c, lx, rail + u * 0.95, u * 0.48);
      c.fillStyle = STEEL;
      c.fillText(String(i + 1), lx, rail + u * 0.98);
    }
  }
  for (const t of near) {
    // Bare rock underfoot instead of grass.
    c.fillStyle = '#14101F';
    c.fillRect(t.xa, rail + u * 0.6, t.xb - t.xa, h);
    drawTunnelRoof(c, v, look, t.xa, t.xb);
  }
  if (dark < 1) {
    c.save();
    if (dark > 0 || near.length) {
      // No snow or bats inside a tunnel.
      c.beginPath();
      c.rect(0, 0, w, h);
      for (const t of near) c.rect(t.xa, 0, t.xb - t.xa, h);
      c.clip('evenodd');
    }
    drawWeather(c, v, look, along, fx.time);
    c.restore();
  }

  // Mist rolls in from the front, thickest where the next rings would be.
  if (mist > 0) {
    c.fillStyle = `rgba(120, 165, 150, ${0.16 * mist})`;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const size = u * (4 + rnd(i, 111) * 4);
      const span = w + size * 2;
      const drift = along * (0.2 + rnd(i, 112) * 0.35) + fx.time * u * 0.4;
      const x = ((((rnd(i, 113) * span - drift) % span) + span) % span) - size;
      const y = rail - u * rnd(i, 114) * 6.5;
      soft(c, '176, 214, 200', x, y, size, size * 0.42, mist * (x > chimney + u * 3 ? 0.78 : 0.13));
    }
  }

  // The dark: everything fades except a pool of light round the engine.
  if (dark > 0) {
    const cx = chimney - u * 1.4;
    const cy = rail - u * 2.4;
    const g = c.createRadialGradient(cx, cy, u * 2.6, cx, cy, u * 10.5);
    g.addColorStop(0, `rgba(8, 8, 24, ${0.12 * dark})`);
    g.addColorStop(0.55, `rgba(8, 8, 24, ${0.72 * dark})`);
    g.addColorStop(1, `rgba(6, 6, 18, ${0.97 * dark})`);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    chase(() => drawMonsterEyes(c, level.monster, mood, dark));
    // Each shot lights up the walls.
    const flash = Math.max(0, 1 - (fx.time - fx.flame.at) / 0.4);
    if (flash > 0) soft(c, fx.flame.rgb, chimney, rail - u * 5.4, u * 7, u * 5, dark * flash * 0.4);
    for (const t of near) {
      drawTunnelLife(c, v, t.xa, t.xb, fx.time, dark);
      // The way out, growing at the far end.
      const ahead = (t.xb - chimney) / perBeat;
      if (ahead > 0 && ahead < 1.6)
        soft(c, '210, 220, 255', t.xb, rail - u * 3, u * 7, u * 6, dark * (1 - ahead / 1.6) * 0.9);
    }
  }
  drawLights(c, v, chimney, 0.55 + dark * 0.45);
  for (const t of near)
    for (const x of [t.xa, t.xb])
      if (onScreen(x, u * 2)) {
        c.globalAlpha = 1 - dark * 0.92;
        drawMouth(c, v, x);
        c.globalAlpha = 1;
      }

  drawPuffs(c, v, fx, xOf);
  at(chimney, () => drawFlame(c, fx));
  // The near side of each ring goes over the fire, so it shoots through.
  for (const target of game.targets) {
    const x = xOf(target.beat);
    if (!target.ring || !onScreen(x, u * 3)) continue;
    c.globalAlpha = 1 - dark * 0.7;
    at(x, () => drawRing(c, target, look.neon, fx.lit.get(target.beat), fx.time, true));
    c.globalAlpha = 1;
  }
  drawWords(c, v, fx);
  if (!scene.bare) drawGauges(c, v, scene, fx, dark);
  drawBite(c, level.monster, w, h, fx.bite);
}

/** Monsters are drawn a bit bigger than life. */
const MONSTER_SIZE = 1.12;

/** The headlights' beam. */
function drawLights(c: Ctx, v: View, chimney: number, strength: number): void {
  const { u, rail } = v;
  c.save();
  c.globalCompositeOperation = 'lighter';
  const x = chimney + u * 0.95;
  const y = rail - u * 2.65;
  const g = c.createLinearGradient(x, 0, x + u * 9, 0);
  g.addColorStop(0, `rgba(255, 240, 180, ${0.42 * strength})`);
  g.addColorStop(1, 'rgba(255, 240, 180, 0)');
  c.fillStyle = g;
  poly(c, x, y - u * 0.2, x + u * 9, y - u * 1.4, x + u * 9, rail + u * 0.5, x, y + u * 0.2);
  soft(c, '255, 240, 190', x, y, u * 0.9, u * 0.9, strength * 0.9);
  c.restore();
}

function drawPuffs(c: Ctx, v: View, fx: TrainFx, xOf: (beat: number) => number): void {
  const { u, rail } = v;
  for (const p of fx.puffs) {
    const t = p.age / p.life;
    const x = xOf(p.x) + p.vx * p.age * u;
    const y = rail + p.y * u;
    if (p.kind === 'spark') {
      c.strokeStyle = `rgba(${p.colour}, ${1 - t})`;
      c.lineWidth = u * p.size;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x - p.vx * u * 0.06, y - p.vy * u * 0.06);
      c.stroke();
    } else {
      const r = u * p.size * (0.8 + t * 2.6);
      soft(c, p.colour, x, y, r, r, 0.62 * (1 - t) ** 1.3);
    }
  }
}

function drawWords(c: Ctx, v: ReturnType<typeof trainView>, fx: TrainFx): void {
  const { u, rail, chimney } = v;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `800 ${Math.max(15, u * 0.72)}px ${FONT}`;
  for (const word of fx.words) {
    c.globalAlpha = Math.min(1, (0.9 - word.age) * 3);
    const y = rail + (CHIMNEY_Y - 3 - word.age * 1.3) * u;
    c.lineWidth = Math.max(4, u * 0.2);
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(8, 9, 22, 0.9)';
    c.strokeText(word.text, chimney, y);
    c.fillStyle = word.colour;
    c.fillText(word.text, chimney, y);
    c.globalAlpha = 1;
  }
}
