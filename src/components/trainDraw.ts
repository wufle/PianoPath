/**
 * Draws Train Driver: the engine and its carriages, the bells over the track,
 * tunnels, stations, steam and the gauges. The countryside behind is in
 * trainScenery.ts.
 *
 * The chimney never moves on screen: the world slides past it, so a bell is
 * straight above the chimney exactly when it should ring.
 */
import {
  MAX_PASSENGERS,
  STOP_BEATS,
  type Rating,
  type Stretch,
  type Target,
  type TrainGame,
  type TrainLevel,
} from '../music/train';
import { LOOKS, blob, box, drawBackdrop, drawWeather, rnd, type SceneLook, type View } from './trainScenery';

type Ctx = CanvasRenderingContext2D;

const BRASS = '#F4B740';
const BRASS_DARK = '#C98A22';
const IRON = '#2B3050';
export const EARLY_COLOUR = '#FF9F45';
export const LATE_COLOUR = '#3D9BE9';
const FONT = "'Bricolage Grotesque', 'Figtree', system-ui, sans-serif";

/** Bells hang this high over the rail; the chimney's top is just below (in train units). */
const BELL_Y = -5.75;
const CHIMNEY_Y = -4.55;
const CEILING = -7.1;
/** Carriages behind the engine, and seats in each. */
const CARRIAGES = 3;
const SEATS = MAX_PASSENGERS / CARRIAGES;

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
  kind: 'steam' | 'smoke' | 'spark' | 'ring';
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

/** Everything that moves by itself between frames: springs, steam and glows. */
export class TrainFx {
  readonly bounce = new Spring(190, 13);
  readonly tilt = new Spring(120, 7);
  /** The needle of the early/late gauge, −1 to 1. */
  needle = 0;
  needleTo = 0;
  steam = 0.75;
  puffs: Puff[] = [];
  words: FloatingWord[] = [];
  /** When each bell was rung (screen time), by its beat. */
  rung = new Map<number, { at: number; rating: Rating }>();
  boarded: number[] = [];
  time = 0;
  whistleUntil = 0;
  /** Seconds left of worried faces. */
  worry = 0;
  private idle = 0;

  constructor(private readonly calm: boolean) {}

  puff(rating: Rating | 'extra', target: Target | null, off: number, room: number, pos: number, dark: boolean): void {
    const good = rating === 'perfect' || rating === 'good';
    this.bounce.speed += good ? 2.1 : 0.9;
    if (!good && !this.calm) this.tilt.speed += rating === 'late' ? -0.55 : 0.55;
    if (!good) this.worry = 1.1;
    this.needleTo = Math.max(-1, Math.min(1, off / room));
    const n = good ? 6 : 3;
    for (let i = 0; i < n; i++)
      this.puffs.push({
        x: pos + (Math.random() - 0.5) * 0.02,
        y: CHIMNEY_Y - 0.1 - i * 0.12,
        vx: (Math.random() - 0.5) * 0.8,
        vy: good ? -3.1 - i * 0.55 : -1.3 - i * 0.3,
        size: good ? 0.42 + i * 0.09 : 0.24,
        age: 0,
        life: good ? 1.9 : 0.9,
        kind: good ? 'steam' : 'smoke',
      });
    if (target && rating !== 'extra') this.rung.set(target.beat, { at: this.time, rating });
    if (rating === 'perfect' && !dark)
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + Math.random();
        this.puffs.push({
          x: pos,
          y: BELL_Y,
          vx: Math.cos(a) * 3.4,
          vy: Math.sin(a) * 3.4,
          size: 0.13 + Math.random() * 0.08,
          age: 0,
          life: 0.55,
          kind: 'spark',
        });
      }
    if (good && !dark)
      this.puffs.push({ x: pos, y: BELL_Y, vx: 0, vy: 0, size: 0.6, age: 0, life: 0.45, kind: 'ring' });
    // In the dark nobody says how close it was: that's the challenge.
    if (!good && !dark)
      this.words.push({
        text: rating === 'early' ? 'Early' : rating === 'late' ? 'Late' : 'Extra puff',
        colour: rating === 'late' ? LATE_COLOUR : EARLY_COLOUR,
        x: pos,
        age: 0,
      });
  }

  board(): void {
    this.boarded.push(this.time);
  }

  /** A steam whistle: a jet from the top of the boiler. */
  toot(seconds: number): void {
    this.whistleUntil = this.time + seconds;
  }

  step(dt: number, pos: number, steam: number, speed: number): void {
    this.time += dt;
    // Small steps keep the springs steady when a frame takes long.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const d = Math.min(left, 1 / 120);
      this.bounce.step(d);
      this.tilt.step(d);
    }
    this.needle += (this.needleTo - this.needle) * Math.min(1, dt * 11);
    this.steam += (steam - this.steam) * Math.min(1, dt * 5);
    this.worry = Math.max(0, this.worry - dt);
    if (this.time < this.whistleUntil && Math.random() < dt * 60)
      this.puffs.push({
        x: pos - 0.35,
        y: -3.95,
        vx: -0.4 + Math.random() * 0.3,
        vy: -5 - Math.random() * 2,
        size: 0.13,
        age: 0,
        life: 0.55,
        kind: 'steam',
      });
    // A lazy curl of smoke while standing at the station.
    this.idle -= dt;
    if (speed < 0.05 && this.idle < 0) {
      this.idle = 0.42;
      this.puffs.push({
        x: pos,
        y: CHIMNEY_Y - 0.1,
        vx: 0.25,
        vy: -1.1,
        size: 0.2,
        age: 0,
        life: 1.7,
        kind: 'smoke',
      });
    }
    for (const p of this.puffs) {
      p.age += dt;
      p.y += p.vy * dt;
      p.vy *= 1 - Math.min(1, dt * (p.kind === 'spark' ? 2 : 1.7));
    }
    this.puffs = this.puffs.filter((p) => p.age < p.life);
    for (const word of this.words) word.age += dt;
    this.words = this.words.filter((word) => word.age < 0.9);
  }
}

export interface TrainScene {
  level: TrainLevel;
  game: TrainGame;
  /** Where the chimney is, in beats along the track. */
  pos: number;
  /** Speed of the train compared with full speed, 0–1. */
  speed: number;
  /** The engine's paint. */
  colour: string;
  /** Beats counted in at the start (sets where the station is). */
  lead: number;
  /** Beat of the music now, for heads bobbing in time (null while standing). */
  beat: number | null;
  /** Just the picture, without the gauges (for the level tiles). */
  bare?: boolean;
}

/** Mix a #rrggbb colour with black (amount < 0) or white (> 0). */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const to = amount < 0 ? 0 : 255;
  const a = Math.abs(amount);
  const ch = (s: number) => Math.round(((n >> s) & 255) * (1 - a) + to * a);
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/** Soft round sprites for steam and fog, drawn once. */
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

/* ---------------- Passengers ---------------- */

type Animal = { fur: string; ear: 'round' | 'long' | 'point' | 'none'; inner: string; nose: string };
const ANIMALS: readonly Animal[] = [
  { fur: '#F4F0EA', ear: 'long', inner: '#F8B8C4', nose: '#F08CA0' },
  { fur: '#B07B4F', ear: 'round', inner: '#DDB48D', nose: '#3B2A22' },
  { fur: '#F2A65A', ear: 'point', inner: '#FBD9B0', nose: '#C4573E' },
  { fur: '#FFD84D', ear: 'none', inner: '#FFD84D', nose: '#FF8A3D' },
  { fur: '#8FD08A', ear: 'round', inner: '#FFFFFF', nose: '#4C8E50' },
  { fur: '#9AA3B8', ear: 'round', inner: '#E4B9C4', nose: '#4C5266' },
];

/** A face, `r` across, looking right. */
function face(c: Ctx, a: Animal, r: number, worried: boolean, blink: boolean): void {
  c.fillStyle = a.fur;
  if (a.ear === 'long') {
    for (const x of [-0.42, 0.3]) {
      c.fillStyle = a.fur;
      blob(c, r * x, -r * 1.35, r * 0.24, r * 0.68);
      c.fillStyle = a.inner;
      blob(c, r * x, -r * 1.3, r * 0.11, r * 0.45);
    }
  } else if (a.ear === 'round') {
    for (const x of [-0.68, 0.62]) {
      c.fillStyle = a.fur;
      blob(c, r * x, -r * 0.78, r * 0.36);
      c.fillStyle = a.inner;
      blob(c, r * x, -r * 0.78, r * 0.2);
    }
  } else if (a.ear === 'point') {
    for (const x of [-0.56, 0.52]) {
      c.beginPath();
      c.moveTo(r * (x - 0.36), -r * 0.55);
      c.lineTo(r * x, -r * 1.4);
      c.lineTo(r * (x + 0.36), -r * 0.6);
      c.fill();
    }
  }
  c.fillStyle = a.fur;
  blob(c, 0, 0, r, r * 0.94);
  c.fillStyle = 'rgba(255, 255, 255, 0.3)';
  blob(c, r * 0.12, r * 0.36, r * 0.56, r * 0.44);
  c.fillStyle = '#1B1F3B';
  for (const x of [-0.24, 0.44]) {
    if (blink) box(c, r * (x - 0.13), -r * 0.14, r * 0.26, r * 0.08);
    else {
      c.fillStyle = '#1B1F3B';
      blob(c, r * x, -r * 0.12, r * 0.15 * (worried ? 1.3 : 1));
      c.fillStyle = '#FFFFFF';
      blob(c, r * (x + 0.05), -r * 0.18, r * 0.055);
      c.fillStyle = '#1B1F3B';
    }
  }
  c.fillStyle = a.nose;
  blob(c, r * 0.12, r * 0.16, r * 0.16, r * 0.11);
  c.strokeStyle = c.fillStyle = '#1B1F3B';
  c.lineWidth = r * 0.09;
  c.lineCap = 'round';
  if (worried) blob(c, r * 0.12, r * 0.52, r * 0.13, r * 0.16);
  else {
    c.beginPath();
    c.arc(r * 0.12, r * 0.28, r * 0.26, 0.35, Math.PI - 0.35);
    c.stroke();
  }
}

/* ---------------- The train ---------------- */

function wheel(c: Ctx, x: number, r: number, angle: number, colour: string, spokes: number): void {
  c.save();
  c.translate(x, -r);
  c.fillStyle = '#20243F';
  blob(c, 0, 0, r);
  c.fillStyle = '#9AA2BC';
  blob(c, 0, 0, r * 0.9);
  c.fillStyle = colour;
  blob(c, 0, 0, r * 0.8);
  c.fillStyle = 'rgba(15, 18, 45, 0.55)';
  blob(c, 0, 0, r * 0.66);
  c.rotate(angle);
  c.strokeStyle = colour;
  c.lineWidth = r * 0.14;
  c.beginPath();
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    c.moveTo(0, 0);
    c.lineTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
  }
  c.stroke();
  c.fillStyle = '#E9ECF5';
  blob(c, 0, 0, r * 0.18);
  c.restore();
}

/** The engine. (0, 0) is on the rail under the chimney; sizes are in train units. */
function engine(c: Ctx, colour: string, turn: number, fx: TrainFx, lit: boolean, bob: number): void {
  const dark = shade(colour, -0.32);
  const light = shade(colour, 0.35);
  const lift = -Math.abs(fx.bounce.value) * 0.55;

  // Frame and buffers stay on the rail; the body bounces over them.
  c.fillStyle = IRON;
  box(c, -5.15, -1.45, 6.2, 0.38, 0.08);
  c.fillStyle = '#C93B40';
  box(c, 0.95, -1.55, 0.28, 0.75, 0.06);
  c.fillStyle = '#9AA2BC';
  box(c, 1.2, -1.36, 0.3, 0.16);
  box(c, 1.45, -1.5, 0.12, 0.44, 0.05);
  // Cow-catcher.
  c.fillStyle = BRASS;
  c.beginPath();
  c.moveTo(0.85, -0.85);
  c.lineTo(1.2, -0.85);
  c.lineTo(1.95, -0.14);
  c.lineTo(0.85, -0.14);
  c.fill();
  c.strokeStyle = BRASS_DARK;
  c.lineWidth = 0.06;
  c.beginPath();
  for (const x of [1.05, 1.28, 1.52]) {
    c.moveTo(1.02 + (x - 1.05) * 0.3, -0.82);
    c.lineTo(x, -0.16);
  }
  c.stroke();

  c.save();
  c.translate(-2, -1.2);
  c.rotate(fx.tilt.value * 0.1);
  c.translate(2, 1.2 + lift);

  // Boiler, with light along the top.
  const metal = c.createLinearGradient(0, -3.45, 0, -1.4);
  metal.addColorStop(0, light);
  metal.addColorStop(0.28, colour);
  metal.addColorStop(1, dark);
  c.fillStyle = metal;
  box(c, -3.5, -3.4, 4.1, 2, 0.3);
  c.fillStyle = 'rgba(255, 255, 255, 0.4)';
  box(c, -3.1, -3.2, 3.3, 0.14, 0.07);
  c.fillStyle = BRASS;
  for (const x of [-2.75, -1.62, -0.62]) box(c, x, -3.42, 0.13, 2.04, 0.03);
  // Smokebox: the dark front, with its round door.
  c.fillStyle = IRON;
  box(c, 0.4, -3.45, 0.62, 2.1, 0.22);
  c.fillStyle = '#434A72';
  box(c, 0.86, -3.15, 0.28, 1.5, 0.14);
  c.fillStyle = BRASS;
  blob(c, 1.12, -2.4, 0.1, 0.16);

  // Chimney, squashing a little with each puff.
  const squash = 1 + Math.max(-0.12, Math.min(0.12, fx.bounce.value * 0.9));
  c.save();
  c.translate(0, -3.38);
  c.scale(2 - squash, squash);
  c.fillStyle = IRON;
  c.beginPath();
  c.moveTo(-0.27, 0);
  c.lineTo(-0.36, -0.85);
  c.lineTo(0.36, -0.85);
  c.lineTo(0.27, 0);
  c.fill();
  c.fillStyle = BRASS;
  box(c, -0.48, -1.1, 0.96, 0.3, 0.1);
  c.fillStyle = 'rgba(255, 255, 255, 0.4)';
  box(c, -0.38, -1.05, 0.5, 0.08, 0.04);
  c.restore();

  // Steam dome, whistle and hand rail.
  c.fillStyle = BRASS;
  c.beginPath();
  c.moveTo(-1.98, -3.36);
  c.quadraticCurveTo(-1.95, -4.02, -1.55, -4.02);
  c.quadraticCurveTo(-1.15, -4.02, -1.12, -3.36);
  c.fill();
  c.fillStyle = 'rgba(255, 255, 255, 0.5)';
  blob(c, -1.68, -3.78, 0.12, 0.1);
  c.fillStyle = BRASS_DARK;
  box(c, -2.6, -3.85, 0.13, 0.5);
  box(c, -2.67, -3.98, 0.27, 0.18, 0.05);

  // Headlamp.
  c.fillStyle = BRASS_DARK;
  box(c, 0.55, -3.98, 0.5, 0.52, 0.1);
  c.fillStyle = lit ? '#FFF6C9' : '#FFFFFF';
  blob(c, 1.06, -3.72, 0.13, 0.22);

  // Cab: walls round an open window, with the driver in it.
  c.fillStyle = lit ? '#6B3B2A' : '#3A4166';
  box(c, -5.0, -4.3, 1.7, 1.6);
  c.save();
  c.beginPath();
  c.rect(-4.72, -4.35, 1.18, 1.38);
  c.clip();
  c.translate(-4.08, -3.38 + bob * 0.08);
  face(c, ANIMALS[1]!, 0.47, fx.worry > 0, Math.sin(fx.time * 1.3) > 0.985);
  // The driver's cap.
  c.fillStyle = '#34508F';
  c.beginPath();
  c.arc(0, -0.26, 0.47, Math.PI, 0);
  c.fill();
  box(c, -0.05, -0.33, 0.74, 0.13, 0.06);
  c.fillStyle = BRASS;
  blob(c, 0.15, -0.5, 0.08);
  c.restore();
  c.fillStyle = metal;
  box(c, -5.05, -3.0, 1.75, 1.62, 0.1);
  c.fillStyle = colour;
  box(c, -5.05, -4.35, 0.32, 1.6);
  box(c, -3.56, -4.35, 0.26, 1.6);
  c.fillStyle = BRASS;
  box(c, -4.78, -3.06, 1.24, 0.1, 0.04);
  c.strokeStyle = BRASS;
  c.lineWidth = 0.06;
  c.beginPath();
  c.roundRect(-4.82, -2.74, 1.3, 1.06, 0.12);
  c.stroke();
  // A quaver painted on the side.
  c.fillStyle = '#FFFFFF';
  c.save();
  c.translate(-4.24, -1.98);
  c.rotate(-0.35);
  blob(c, 0, 0, 0.16, 0.12);
  c.restore();
  box(c, -4.13, -2.55, 0.055, 0.56);
  c.beginPath();
  c.moveTo(-4.13, -2.55);
  c.quadraticCurveTo(-3.86, -2.42, -3.93, -2.16);
  c.quadraticCurveTo(-3.98, -2.33, -4.13, -2.35);
  c.fill();
  // Roof.
  c.fillStyle = IRON;
  c.beginPath();
  c.moveTo(-5.4, -4.3);
  c.quadraticCurveTo(-4.2, -4.95, -2.95, -4.3);
  c.lineTo(-2.95, -4.17);
  c.lineTo(-5.4, -4.17);
  c.fill();
  c.restore();

  // Wheels, cylinder and rods.
  const red = '#D8494C';
  wheel(c, -4.25, 0.5, turn / 0.5, red, 6);
  wheel(c, 0.35, 0.5, turn / 0.5, red, 6);
  wheel(c, -2.75, 0.85, turn / 0.85, red, 8);
  wheel(c, -0.95, 0.85, turn / 0.85, red, 8);
  const a = turn / 0.85;
  const px = Math.cos(a) * 0.46;
  const py = Math.sin(a) * 0.46;
  c.fillStyle = dark;
  box(c, 0.05, -1.2, 0.95, 0.56, 0.12);
  c.fillStyle = BRASS;
  box(c, 0.05, -1.2, 0.12, 0.56, 0.04);
  c.strokeStyle = '#C9CFE0';
  c.lineCap = 'round';
  c.lineWidth = 0.17;
  c.beginPath();
  c.moveTo(-2.75 + px, -0.85 + py);
  c.lineTo(-0.95 + px, -0.85 + py);
  c.stroke();
  c.lineWidth = 0.13;
  c.strokeStyle = '#EEF1F8';
  c.beginPath();
  c.moveTo(-0.95 + px, -0.85 + py);
  c.lineTo(-0.3 + px * 0.9, -0.92);
  c.lineTo(0.1, -0.92);
  c.stroke();
  c.fillStyle = IRON;
  blob(c, -2.75 + px, -0.85 + py, 0.11);
  blob(c, -0.95 + px, -0.85 + py, 0.11);
}

const CARRIAGE_PAINT = ['#F2C14E', '#4DB6AC', '#EF7B8E'];

function carriage(c: Ctx, index: number, turn: number, fx: TrainFx, lit: boolean, beat: number | null): void {
  const paint = CARRIAGE_PAINT[index % CARRIAGE_PAINT.length]!;
  const w = 4.3;
  // Each carriage follows the engine's bounce a little later and softer.
  const wave = beat === null ? 0 : Math.max(0, Math.sin(beat * Math.PI * 2 - index * 0.9 - 0.6)) * 0.05;
  c.fillStyle = IRON;
  box(c, -0.1, -0.98, w + 0.45, 0.16, 0.05);
  box(c, 0.1, -1.18, w - 0.2, 0.3, 0.06);
  c.save();
  c.translate(w / 2, -1);
  c.rotate(fx.tilt.value * 0.05 * (index % 2 ? -1 : 1));
  c.translate(-w / 2, 1 - wave - Math.abs(fx.bounce.value) * 0.15);
  const g = c.createLinearGradient(0, -3.6, 0, -1.1);
  g.addColorStop(0, shade(paint, 0.22));
  g.addColorStop(0.5, paint);
  g.addColorStop(1, shade(paint, -0.2));
  c.fillStyle = g;
  box(c, 0, -3.6, w, 2.52, 0.22);
  c.fillStyle = 'rgba(255, 255, 255, 0.85)';
  box(c, 0.02, -1.66, w - 0.04, 0.13);
  for (let seat = 0; seat < SEATS; seat++) {
    const x = 0.42 + seat * 1.86;
    c.fillStyle = shade(paint, -0.3);
    box(c, x - 0.09, -3.27, 1.68, 1.44, 0.24);
    c.fillStyle = lit ? '#FFDF94' : '#BFE3F5';
    box(c, x, -3.18, 1.5, 1.26, 0.18);
    // The seats nearest the engine fill first.
    const who = index * SEATS + (SEATS - 1 - seat);
    const since = fx.boarded[who] === undefined ? -1 : fx.time - fx.boarded[who]!;
    c.save();
    c.beginPath();
    c.roundRect(x, -3.18, 1.5, 1.26, 0.18);
    c.clip();
    if (!lit) {
      c.fillStyle = 'rgba(255, 255, 255, 0.45)';
      c.beginPath();
      c.moveTo(x + 0.2, -1.92);
      c.lineTo(x + 0.75, -3.18);
      c.lineTo(x + 1.05, -3.18);
      c.lineTo(x + 0.5, -1.92);
      c.fill();
    }
    if (since >= 0) {
      const pop = Math.min(1, since / 0.35);
      const jump = Math.sin(pop * Math.PI) * 0.22;
      const nod = beat === null ? 0 : Math.abs(Math.sin(beat * Math.PI)) * 0.1;
      c.translate(x + 0.72, -2.3 + (1 - smooth(pop)) * 1.3 - jump - nod);
      face(c, ANIMALS[who % ANIMALS.length]!, 0.47, fx.worry > 0, Math.sin(fx.time * 1.1 + who * 2) > 0.985);
    }
    c.restore();
  }
  c.fillStyle = shade(paint, -0.42);
  c.beginPath();
  c.moveTo(-0.16, -3.5);
  c.quadraticCurveTo(0.1, -4.02, 0.9, -4.02);
  c.lineTo(w - 0.9, -4.02);
  c.quadraticCurveTo(w - 0.1, -4.02, w + 0.16, -3.5);
  c.fill();
  c.restore();
  for (const x of [0.75, 1.65, w - 1.65, w - 0.75]) wheel(c, x, 0.42, turn / 0.42, '#7D86A6', 5);
}

/* ---------------- Track, bells, stations and tunnels ---------------- */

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
  c.fillStyle = '#7B5B45';
  for (let i = Math.floor(along / gap) - 1; i * gap - along < w + gap; i++)
    box(c, i * gap - along, rail + u * 0.08, u * 0.5, u * 0.2, u * 0.04);
  c.fillStyle = '#6E7690';
  c.fillRect(0, rail, w, u * 0.14);
  c.fillStyle = '#C9D0E2';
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

/** Blades and tufts right at the front, rushing past. */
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

/** A bell on a post beside the track, hanging over it. Drawn in train units at the bell's place. */
function drawBell(c: Ctx, target: Target, rung: { at: number; rating: Rating } | undefined, time: number): void {
  const since = rung ? time - rung.at : 0;
  const good = rung && (rung.rating === 'perfect' || rung.rating === 'good');
  // Quick puffs have small bells close together.
  const size = target.every < 1 ? 0.72 : target.every > 1 ? 1.25 : 1;
  c.strokeStyle = '#4A5072';
  c.lineWidth = 0.15;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0.75 * size, 0);
  c.lineTo(0.75 * size, -6.35);
  c.quadraticCurveTo(0.75 * size, -6.95, 0.2, -6.95);
  c.lineTo(0, -6.95);
  c.stroke();
  c.save();
  c.translate(0, -6.9);
  if (rung) c.rotate(Math.sin(since * 13) * (good ? 0.6 : 0.2) * Math.exp(-since * 2.4));
  c.scale(size, size);
  if (good) {
    const glow = 0.3 + 0.6 * Math.exp(-since * 2.5);
    soft(c, '255, 225, 120', 0, 0.75, 1.15, 1.15, glow * 0.8);
  }
  const missed = target.state === 'missed';
  c.fillStyle = missed ? '#8E93A8' : good ? '#FFE07A' : BRASS;
  c.beginPath();
  c.moveTo(-0.13, 0.12);
  c.quadraticCurveTo(-0.44, 0.22, -0.44, 0.72);
  c.quadraticCurveTo(-0.45, 0.98, -0.66, 1.1);
  c.lineTo(0.66, 1.1);
  c.quadraticCurveTo(0.45, 0.98, 0.44, 0.72);
  c.quadraticCurveTo(0.44, 0.22, 0.13, 0.12);
  c.fill();
  c.fillStyle = missed ? '#747A92' : BRASS_DARK;
  box(c, -0.68, 1.04, 1.36, 0.14, 0.06);
  blob(c, 0, 1.25, 0.15);
  blob(c, 0, 0.1, 0.12);
  c.fillStyle = 'rgba(255, 255, 255, 0.55)';
  blob(c, -0.2, 0.52, 0.07, 0.24);
  c.restore();
}

/** A station, with its name and friends waiting. Drawn in train units; (0, 0) is where the chimney stops. */
function drawStation(c: Ctx, name: string, look: SceneLook, fx: TrainFx, cheering: boolean): void {
  // Building.
  c.fillStyle = look.dark ? '#4A4F80' : '#F7E3C3';
  box(c, -10.5, -4.6, 7.4, 4.2);
  c.fillStyle = look.dark ? '#33386A' : '#D9694F';
  c.beginPath();
  c.moveTo(-11.1, -4.5);
  c.lineTo(-10.1, -6.1);
  c.lineTo(-3.5, -6.1);
  c.lineTo(-2.5, -4.5);
  c.fill();
  c.fillStyle = look.dark ? '#FFD977' : '#BFE3F5';
  for (const x of [-9.8, -5.1]) box(c, x, -3.6, 1.3, 1.5, 0.15);
  c.fillStyle = '#8A5A44';
  box(c, -7.6, -3.5, 1.5, 3, 0.15);
  // Clock.
  c.fillStyle = '#FFFFFF';
  blob(c, -6.85, -5.3, 0.5);
  c.strokeStyle = IRON;
  c.lineWidth = 0.09;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(-6.85, -5.3, 0.5, 0, Math.PI * 2);
  c.moveTo(-6.85, -5.3);
  c.lineTo(-6.85, -5.62);
  c.moveTo(-6.85, -5.3);
  c.lineTo(-6.6, -5.2);
  c.stroke();
  // Canopy with a scalloped edge.
  c.fillStyle = '#5E6690';
  for (const x of [-10.9, -6.6, -2.4]) box(c, x, -4.2, 0.16, 3.8);
  for (let i = 0; i < 15; i++) {
    c.fillStyle = i % 2 ? '#FFFFFF' : '#E4605E';
    const x = -11.4 + i * 0.64;
    c.fillRect(x, -4.35, 0.65, 0.4);
    c.beginPath();
    c.arc(x + 0.32, -3.96, 0.32, 0, Math.PI);
    c.fill();
  }
  // Friends on the platform.
  for (const [i, x] of [2.9, 3.95, 7.1].entries()) {
    const hop = cheering
      ? Math.abs(Math.sin(fx.time * 7 + i * 1.3)) * 0.45
      : Math.abs(Math.sin(fx.time * 1.8 + i)) * 0.05;
    c.save();
    c.translate(x, -1.45 - hop);
    c.fillStyle = ['#5AB8FF', '#FF8A3D', '#A98BFF'][i]!;
    box(c, -0.36, 0.3, 0.72, 0.85, 0.26);
    face(c, ANIMALS[(i * 2 + 3) % ANIMALS.length]!, 0.46, false, Math.sin(fx.time + i * 2) > 0.98);
    c.restore();
  }
  // Name board.
  c.font = `800 0.62px ${FONT}`;
  const wide = Math.max(3, c.measureText(name).width + 0.8);
  c.fillStyle = '#5E6690';
  for (const x of [4.8, 4.5 + wide - 0.45]) box(c, x, -3.1, 0.15, 2.7);
  c.fillStyle = '#FFFFFF';
  box(c, 4.4, -3.55, wide + 0.2, 1.15, 0.2);
  c.fillStyle = '#24407E';
  box(c, 4.5, -3.45, wide, 0.95, 0.14);
  c.fillStyle = '#FFFFFF';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(name, 4.5 + wide / 2, -2.95);
  // Platform.
  c.fillStyle = look.dark ? '#5A628C' : '#D8CFC2';
  box(c, -24, -0.55, 37, 0.6, 0.08);
  c.fillStyle = '#FFFFFF';
  c.fillRect(-24, -0.55, 37, 0.1);
}

/** Where a tunnel's mouths are, in beats: halfway between the bells on either side. */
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
  c.fillStyle = '#3A2F3C';
  c.fillRect(xa, top, xb - xa, rail - top + u * 0.1);
  const bw = u * 1.1;
  const bh = u * 0.5;
  c.save();
  c.beginPath();
  c.rect(Math.max(0, xa), top, Math.min(v.w, xb) - Math.max(0, xa), rail - top);
  c.clip();
  for (let row = 0; row * bh < rail - top; row++)
    for (let col = Math.floor(Math.max(0, -xa) / bw) - 1; xa + col * bw < Math.min(v.w, xb); col++) {
      c.fillStyle = `rgba(255, 190, 150, ${0.04 + rnd(col * 13 + row, 17) * 0.09})`;
      box(c, xa + col * bw + (row % 2) * bw * 0.5, top + row * bh, bw * 0.93, bh * 0.88, u * 0.05);
    }
  c.restore();
}

/** The stone arch at a tunnel's mouth; the train passes behind it. */
function drawMouth(c: Ctx, v: View, look: SceneLook, x: number): void {
  const { u, rail } = v;
  const top = rail + CEILING * u;
  c.fillStyle = look.dark ? '#59608C' : '#C9BFB2';
  box(c, x - u * 0.55, top - u * 0.2, u * 1.1, rail - top + u * 0.6, u * 0.08);
  box(c, x - u * 0.85, top - u * 0.95, u * 1.7, u * 0.85, u * 0.12);
  c.fillStyle = 'rgba(40, 30, 50, 0.22)';
  for (let y = 0; top + y * u < rail; y++) {
    c.fillRect(x - u * 0.55, top + y * u + u * 0.62, u * 1.1, u * 0.06);
    c.fillRect(x + (y % 2 ? 0.12 : -0.2) * u, top + (y - 0.35) * u + u * 0.05, u * 0.06, u * 0.92);
  }
  c.fillStyle = 'rgba(255, 255, 255, 0.35)';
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

/** Glow-worms and blinking eyes on a tunnel's walls: something to find, never on the beat. */
function drawTunnelLife(c: Ctx, v: View, xa: number, xb: number, time: number, alpha: number): void {
  const { u, rail } = v;
  const top = rail + CEILING * u;
  const gap = u * 1.9;
  for (let i = Math.max(0, Math.floor(-xa / gap)); xa + i * gap < Math.min(xb, v.w); i++) {
    const x = xa + (i + rnd(i, 101)) * gap;
    if (x > xb - u || x < xa + u) continue;
    const y = top + u * (0.7 + rnd(i, 102) * 2);
    if (rnd(i, 103) < 0.68) {
      const glow = 0.5 + 0.5 * Math.sin(time * (0.6 + rnd(i, 104)) + i * 2.4);
      soft(c, '120, 255, 200', x, y, u * 0.45, u * 0.45, alpha * 0.4 * glow);
      c.fillStyle = `rgba(190, 255, 225, ${alpha * (0.35 + 0.5 * glow)})`;
      blob(c, x, y, u * 0.07);
    } else if (Math.sin(time * 0.9 + i * 5) > -0.75) {
      c.fillStyle = `rgba(255, 230, 120, ${alpha * 0.9})`;
      const open = Math.sin(time * 1.7 + i) > 0.93 ? 0.02 : 0.13;
      for (const dx of [-0.19, 0.19]) blob(c, x + dx * u, y, u * 0.12, u * open);
      c.fillStyle = `rgba(20, 16, 34, ${alpha})`;
      for (const dx of [-0.17, 0.21]) blob(c, x + dx * u, y, u * 0.05, Math.min(u * 0.08, u * open));
    }
  }
}

/* ---------------- Gauges ---------------- */

function gauge(c: Ctx, x: number, y: number, r: number): void {
  c.fillStyle = 'rgba(12, 16, 40, 0.28)';
  blob(c, x, y + r * 0.08, r * 1.1);
  c.fillStyle = BRASS_DARK;
  blob(c, x, y, r * 1.08);
  c.fillStyle = BRASS;
  blob(c, x, y - r * 0.03, r * 1.04);
  c.fillStyle = '#FFFDF6';
  blob(c, x, y, r * 0.92);
}

function needle(c: Ctx, x: number, y: number, r: number, angle: number): void {
  c.save();
  c.translate(x, y + r * 0.22);
  c.rotate(angle);
  c.fillStyle = '#C93B40';
  c.beginPath();
  c.moveTo(-r * 0.07, 0);
  c.lineTo(0, -r * 0.82);
  c.lineTo(r * 0.07, 0);
  c.fill();
  c.restore();
  c.fillStyle = IRON;
  blob(c, x, y + r * 0.22, r * 0.12);
}

function arc(c: Ctx, x: number, y: number, r: number, from: number, to: number, colour: string, wide: number): void {
  c.strokeStyle = colour;
  c.lineWidth = wide;
  c.lineCap = 'butt';
  c.beginPath();
  c.arc(x, y + r * 0.22, r * 0.78, -Math.PI / 2 + from, -Math.PI / 2 + to);
  c.stroke();
}

function drawGauges(c: Ctx, v: View, scene: TrainScene, fx: TrainFx, dark: number): void {
  const r = Math.max(30, Math.min(54, v.u * 1.45));
  const pad = r * 0.34;
  const y = pad + r;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const label = Math.max(10, r * 0.24);

  // Early / late.
  const x = pad + r;
  gauge(c, x, y, r);
  arc(c, x, y, r, -1.25, -0.38, EARLY_COLOUR, r * 0.2);
  arc(c, x, y, r, -0.38, 0.38, '#22B573', r * 0.2);
  arc(c, x, y, r, 0.38, 1.25, LATE_COLOUR, r * 0.2);
  c.fillStyle = IRON;
  c.font = `800 ${label}px ${FONT}`;
  c.fillText(dark > 0.5 ? '?' : 'beat', x, y + r * 0.62);
  c.globalAlpha = 1 - dark * 0.85;
  needle(c, x, y, r, fx.needle * 1.2);
  c.globalAlpha = 1;
  // Steam left.
  const x2 = v.w - pad - r;
  gauge(c, x2, y, r);
  arc(c, x2, y, r, -1.25, -0.65, '#F2545B', r * 0.2);
  arc(c, x2, y, r, -0.65, 0, '#FFC23D', r * 0.2);
  arc(c, x2, y, r, 0, 1.25, '#22B573', r * 0.2);
  c.fillStyle = IRON;
  c.font = `800 ${label}px ${FONT}`;
  c.fillText('steam', x2, y + r * 0.62);
  const shiver = fx.steam < 0.25 ? Math.sin(fx.time * 40) * 0.04 : 0;
  needle(c, x2, y, r, -1.2 + fx.steam * 2.4 + shiver);

  // The line on a map: stations at the ends, tunnels and mist on the way.
  const from = x + r * 1.75;
  const to = x2 - r * 1.75;
  const { game } = scene;
  if (to - from < 60) return;
  const my = pad + r * 0.5;
  const at = (beat: number) => from + (Math.max(0, Math.min(game.length, beat)) / game.length) * (to - from);
  const t = Math.max(6, r * 0.2);
  c.fillStyle = 'rgba(12, 16, 40, 0.55)';
  box(c, from - t * 1.6, my - t * 1.7, to - from + t * 3.2, t * 3.4, t * 1.7);
  for (const s of game.stretches) {
    const xa = at(s.from);
    const wide = at(s.to) - xa;
    c.fillStyle = s.kind === 'tunnel' ? '#0B0E22' : s.kind === 'mist' ? '#A9B9C6' : '#FFFFFF';
    if (s.kind === 'tunnel') {
      box(c, xa, my - t * 0.95, wide, t * 1.9, t * 0.5);
      c.strokeStyle = '#8D92B8';
      c.lineWidth = 1.5;
      c.stroke();
    } else if (s.kind === 'mist')
      for (let q = 0; q < wide - 2; q += t * 1.2) box(c, xa + q, my - t * 0.22, t * 0.7, t * 0.44, 2);
    else c.fillRect(xa, my - t * 0.22, wide, t * 0.44);
  }
  c.fillStyle = BRASS;
  blob(c, from, my, t * 0.75);
  blob(c, to, my, t * 0.75);
  const here = at(scene.pos);
  c.fillStyle = '#FFFFFF';
  blob(c, here, my, t * 1.25);
  c.fillStyle = scene.colour;
  blob(c, here, my, t * 0.92);
}

/* ---------------- The whole picture ---------------- */

/** Where everything goes for a canvas this big. */
export function trainView(w: number, h: number): View & { chimney: number; perBeat: number } {
  // On a tall phone screen the train gets bigger and the ground higher, so the sky doesn't take over.
  const tall = h > w;
  const u = Math.max(7, Math.min(h / 11.6, w / (tall ? 19 : 23), 46));
  return {
    w,
    h,
    u,
    rail: h - Math.max(u * 1.7, h * (tall ? 0.2 : 0.13)),
    chimney: w * 0.5,
    perBeat: Math.max(u * (tall ? 4.1 : 4.6), w * 0.13),
  };
}

export function drawTrainScene(canvas: HTMLCanvasElement, scene: TrainScene, fx: TrainFx): void {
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

  const v = trainView(w, h);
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
  const lit = dark > 0.25 || !!look.dark;

  drawBackdrop(c, v, look, along, fx.time);

  const starts = -scene.lead / 2;
  const ends = game.length + STOP_BEATS / 2;
  for (const [place, name] of [
    [starts, level.from],
    [ends, level.to],
  ] as const) {
    const x = xOf(place);
    if (onScreen(x, u * 26)) at(x, () => drawStation(c, name, look, fx, place === ends && game.won));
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
    if (target.bell) at(x, () => drawBell(c, target, fx.rung.get(target.beat), fx.time));
  }

  // The train.
  const turn = (along / u) % 100000;
  const bob = scene.beat === null ? 0 : -Math.abs(Math.sin(scene.beat * Math.PI));
  for (let i = CARRIAGES - 1; i >= 0; i--) {
    const x = chimney + (-5.55 - (i + 1) * 4.3 - i * 0.4) * u;
    if (x > -u * 5) at(x, () => carriage(c, i, turn, fx, lit, scene.beat));
  }
  at(chimney, () => engine(c, scene.colour, turn, fx, lit, bob));

  if (look.tint) {
    c.fillStyle = look.tint;
    c.fillRect(0, 0, w, h);
  }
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
      c.fillStyle = passed ? BRASS : 'rgba(255, 255, 255, 0.92)';
      blob(c, lx, rail + u * 0.95, u * 0.48);
      c.fillStyle = IRON;
      c.fillText(String(i + 1), lx, rail + u * 0.98);
    }
  }
  for (const t of near) {
    // Bare rock underfoot instead of grass.
    c.fillStyle = '#2C2636';
    c.fillRect(t.xa, rail + u * 0.6, t.xb - t.xa, h);
    drawTunnelRoof(c, v, look, t.xa, t.xb);
  }
  if (dark < 1) {
    c.save();
    if (dark > 0 || near.length) {
      // No snow or fireflies inside a tunnel.
      c.beginPath();
      c.rect(0, 0, w, h);
      for (const t of near) c.rect(t.xa, 0, t.xb - t.xa, h);
      c.clip('evenodd');
    }
    drawWeather(c, v, look, along, fx.time);
    c.restore();
  }

  // Mist rolls in from the front, thickest where the next bells would be.
  if (mist > 0) {
    c.fillStyle = `rgba(224, 233, 234, ${0.2 * mist})`;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const size = u * (4 + rnd(i, 111) * 4);
      const span = w + size * 2;
      const drift = along * (0.2 + rnd(i, 112) * 0.35) + fx.time * u * 0.4;
      const x = ((((rnd(i, 113) * span - drift) % span) + span) % span) - size;
      const y = rail - u * rnd(i, 114) * 6.5;
      soft(c, '236, 242, 242', x, y, size, size * 0.42, mist * (x > chimney + u * 3 ? 0.78 : 0.13));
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
    for (const t of near) {
      drawTunnelLife(c, v, t.xa, t.xb, fx.time, dark);
      // Daylight growing at the far end.
      const ahead = (t.xb - chimney) / perBeat;
      if (ahead > 0 && ahead < 1.6)
        soft(c, '255, 250, 225', t.xb, rail - u * 3, u * 7, u * 6, dark * (1 - ahead / 1.6) * 0.9);
    }
  }
  if (lit) drawLights(c, v, chimney, Math.max(dark, look.dark ? 0.7 : 0), game.steam);
  for (const t of near)
    for (const x of [t.xa, t.xb])
      if (onScreen(x, u * 2)) {
        c.globalAlpha = 1 - dark * 0.92;
        drawMouth(c, v, look, x);
        c.globalAlpha = 1;
      }

  drawPuffs(c, v, fx, xOf, lit);
  if (!scene.bare) drawGauges(c, v, scene, fx, dark);
}

/** The headlamp's beam, the glow of the fire and light from the windows. */
function drawLights(c: Ctx, v: View, chimney: number, strength: number, steam: number): void {
  const { u, rail } = v;
  c.save();
  c.globalCompositeOperation = 'lighter';
  const x = chimney + u * 1.1;
  const y = rail - u * 3.7;
  const g = c.createLinearGradient(x, 0, x + u * 9, 0);
  g.addColorStop(0, `rgba(255, 236, 170, ${0.4 * strength})`);
  g.addColorStop(1, 'rgba(255, 236, 170, 0)');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x, y - u * 0.15);
  c.lineTo(x + u * 9, y - u * 1.6);
  c.lineTo(x + u * 9, rail + u * 0.5);
  c.lineTo(x, y + u * 0.2);
  c.fill();
  soft(c, '255, 240, 190', x, y, u * 0.9, u * 0.9, strength * 0.9);
  soft(c, '255, 140, 60', chimney - u * 4.1, rail - u * 3.4, u * 1.7, u * 1.4, strength * (0.12 + steam * 0.2));
  for (let i = 0; i < CARRIAGES; i++)
    for (let seat = 0; seat < SEATS; seat++)
      soft(
        c,
        '255, 205, 120',
        chimney + u * (-5.55 - (i + 1) * 4.3 - i * 0.4 + 1.17 + seat * 1.86),
        rail - u * 2.5,
        u * 1.25,
        u * 1.1,
        strength * 0.3,
      );
  c.restore();
}

function drawPuffs(c: Ctx, v: View, fx: TrainFx, xOf: (beat: number) => number, lit: boolean): void {
  const { u, rail } = v;
  for (const p of fx.puffs) {
    const t = p.age / p.life;
    // Steam is carried along a little at first, then left behind.
    const x = xOf(p.x) + p.vx * p.age * u;
    const y = rail + p.y * u;
    if (p.kind === 'ring') {
      c.strokeStyle = `rgba(255, 236, 150, ${1 - t})`;
      c.lineWidth = u * 0.14 * (1 - t);
      c.beginPath();
      c.arc(x, y, u * (0.7 + t * 1.7), 0, Math.PI * 2);
      c.stroke();
    } else if (p.kind === 'spark') {
      c.fillStyle = `rgba(255, 226, 110, ${1 - t})`;
      c.save();
      c.translate(x, y);
      c.rotate(t * 3 + p.vx);
      const s = u * p.size * (1.5 - t);
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 ? s * 0.4 : s * 1.3;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.fill();
      c.restore();
    } else {
      const r = u * p.size * (0.8 + t * 2.4);
      const colour = p.kind === 'smoke' ? '150, 156, 176' : lit ? '255, 226, 196' : '255, 255, 255';
      soft(c, colour, x, y, r, r, (p.kind === 'smoke' ? 0.6 : 0.92) * (1 - t) ** 1.3);
    }
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `800 ${Math.max(15, u * 0.72)}px ${FONT}`;
  for (const word of fx.words) {
    c.globalAlpha = Math.min(1, (0.9 - word.age) * 3);
    const x = v.w * 0.5;
    const y = rail + (CHIMNEY_Y - 3.1 - word.age * 1.3) * u;
    c.lineWidth = Math.max(4, u * 0.2);
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(20, 24, 54, 0.85)';
    c.strokeText(word.text, x, y);
    c.fillStyle = word.colour;
    c.fillText(word.text, x, y);
    c.globalAlpha = 1;
  }
}
