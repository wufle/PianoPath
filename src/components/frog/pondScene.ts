/**
 * The moving picture for Frog Leap. The game (`music/frog.ts`) decides what
 * happens at once; this scene acts it out: leaps, dunkings, fireflies flying
 * to the jar, the camera following the frog, the gator behind it, and the replay at the end.
 *
 * Pads line up with the on-screen keyboard: `u` is a place across the pond
 * (0–1, the same fractions as the keys) and `v` counts rows, 0 = first pad.
 */
import { TOO_CLOSE, type FrogGame, type FrogSkinId } from '../../music/frog';
import { layoutKeyboard } from '../../music/keyboardLayout';
import { noteName } from '../../music/notes';
import { LOOKS, SITTING, drawFrog, type FrogLook, type FrogPose } from './frogDraw';
import {
  PONDS,
  TILT,
  drawBank,
  drawFly,
  drawGlow,
  drawGator,
  drawJaws,
  drawPad,
  drawReeds,
  drawShrooms,
  drawWatcher,
  fitCanvas,
  type PadKind,
  type PondColours,
} from './pondArt';

/** Moments the screen adds sound to. */
export type SceneEvent = 'land' | 'splash' | 'climb' | 'fly' | 'bank' | 'chomp' | 'eaten';

interface Leap {
  fromU: number;
  fromV: number;
  /** Height already in the air when this leap began (a quick player leaps mid-leap). */
  fromH: number;
  toU: number;
  toV: number;
  t: number;
  dur: number;
  /** How high, in row heights. */
  rise: number;
  then: 'land' | 'splash' | 'climb' | 'bank';
}

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  colour: string;
  gravity: number;
}

interface Ripple {
  u: number;
  v: number;
  t: number;
  size: number;
}

interface CaughtFly {
  u: number;
  v: number;
  t: number;
  golden: boolean;
  delay: number;
}

/** Words that jump off the frog: "+250", "x3". */
interface Pop {
  text: string;
  u: number;
  v: number;
  t: number;
  size: number;
  colour: string;
}

/** Seconds from the jaws opening to the gator sinking away. */
const CHOMP_TIME = 1.7;
const BANK_START = -1.05;
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** A fixed "random" number for decorating row `n`. */
const scatter = (n: number, salt: number) => {
  const x = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export class PondScene {
  private time = 0;
  /** Row at the bottom of the picture, following the frog. */
  private cam = BANK_START;
  private u = 0.5;
  private v = BANK_START;
  /** Height above the water, in row heights. */
  private air = 0;
  private leap: Leap | null = null;
  /** Seconds left under water. */
  private under = 0;
  /** Where it swims back to. */
  private squash = 0;
  private squashV = 0;
  private croaking = 0;
  private cheer = 0;
  private nextBlink = 2;
  private lean = 0;
  private drops: Drop[] = [];
  private ripples: Ripple[] = [];
  private flying: CaughtFly[] = [];
  /** Fireflies that have reached the jar. */
  jar = 0;
  private jarPop = 0;
  private events: SceneEvent[] = [];
  /** The replay: which note of the tune is sounding (null = not replaying). */
  private replay: { index: number; at: number } | null = null;
  /** The other frogs, waiting on the far bank. Each nods on its notes. */
  private crew: { look: FrogLook; nod: number }[];
  private look: FrogLook;
  private pops: Pop[] = [];
  private shake = 0;
  /** Where the gator is swimming: `near` follows the game's danger smoothly. */
  private gator = { u: 0.5, near: 0 };
  private chomping: number | null = null;
  private missed: { u: number; v: number; t: number } | null = null;
  private helpShown = 0;
  private keys: Map<number, { u: number; black: boolean }>;
  private colours: PondColours;
  private pads = new Map<string, HTMLCanvasElement>();
  private water: { key: string; canvas: HTMLCanvasElement } | null = null;
  /** Fewer moving bits for people who ask their device for less motion. */
  private readonly calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  constructor(
    private game: FrogGame,
    private names: boolean,
    skin: FrogSkinId,
  ) {
    this.look = LOOKS[skin];
    this.crew = (Object.keys(LOOKS) as FrogSkinId[])
      .filter((id) => id !== skin)
      .slice(-4)
      .map((id) => ({ look: LOOKS[id], nod: 0 }));
    this.keys = new Map(
      layoutKeyboard(game.level.low, game.level.high)
        .filter((k) => game.pads.includes(k.midi))
        .map((k) => [k.midi, { u: k.left + k.width / 2, black: k.black }]),
    );
    this.colours = PONDS[game.level.sky];
    this.u = this.place(game.level.start, 0).u;
    this.gator.u = this.u;
  }

  /** Where a note's pad is in a row. Notes off the edge are just outside. */
  private place(midi: number, row: number): { u: number; v: number } {
    const k = this.keys.get(midi);
    if (k) return { u: k.u, v: row + (k.black ? 0.3 : 0) };
    if (midi < this.game.level.low) return { u: 0.02, v: row };
    if (midi > this.game.level.high) return { u: 0.98, v: row };
    // A black key where only white ones have pads: the gap between two pads.
    const below = this.keys.get(midi - 1)!;
    const above = this.keys.get(midi + 1)!;
    return { u: (below.u + above.u) / 2, v: row };
  }

  private jump(to: { u: number; v: number }, then: Leap['then'], rise = 0.5, dur?: number) {
    const far = Math.abs(to.u - this.u);
    this.under = 0;
    this.leap = {
      fromU: this.u,
      fromV: this.v,
      fromH: this.air,
      toU: to.u,
      toV: to.v,
      t: 0,
      dur: dur ?? 0.34 + far * 0.35,
      rise: rise + far * 0.5,
      then,
    };
    this.squashV = 5;
  }

  /** The frog hops to the next pad (or onto the first one). */
  hop(clean: boolean, golden: boolean) {
    const row = this.game.done;
    const to = this.place(this.game.at, row);
    this.missed = null;
    this.jump(to, 'land');
    if (clean && row > 0) this.flying.push({ ...to, t: 0, golden, delay: this.leap!.dur });
  }

  /** It leaps for the wrong place and falls in. */
  miss(midi: number) {
    const to = this.place(midi, this.game.started ? this.game.done + 1 : 0);
    this.missed = { ...to, t: 0 };
    this.shake = Math.max(this.shake, 0.35);
    this.jump(to, 'splash');
  }

  /** Points, multipliers and other shouting. */
  pop(text: string, big = false) {
    const p = this.place(this.game.at, this.game.done);
    this.pops.push({
      text,
      u: p.u,
      v: p.v + (big ? 0.75 : 0.45),
      t: 0,
      size: big ? 2.1 : 1,
      colour: big ? `rgb(${this.look.glow})` : '#FFFFFF',
    });
    if (big) this.shake = Math.max(this.shake, 0.5);
  }

  /** The gator wins. */
  chomp() {
    this.chomping = 0;
    this.leap = null;
    this.under = 0;
    this.air = 0;
    this.shake = 1;
    this.events.push('chomp');
  }

  croak() {
    this.croaking = 1;
  }

  /** The last leap, onto the far bank. */
  finish() {
    this.jump({ u: 0.5, v: this.bankRow + 0.42 }, 'bank', 0.8, 0.75);
  }

  /** Replay the crossing: the camera goes to pad `index` and it rings. */
  ring(index: number) {
    this.replay = { index, at: this.time };
    this.crew[index % this.crew.length]!.nod = 1;
    const p = this.place(this.game.tune[index]!, index);
    this.ripples.push({ ...p, t: 0, size: 1.2 });
  }

  /** Back to the frog and the crew on the bank. */
  endReplay() {
    this.replay = null;
    this.cheer = 6;
    for (const f of this.crew) f.nod = 1;
  }

  private get bankRow() {
    return this.game.total + 0.75;
  }

  private splashAt(u: number, v: number, size: number) {
    this.events.push('splash');
    this.ripples.push({ u, v, t: 0, size: 1.5 * size }, { u, v, t: -0.15, size: 2.1 * size });
    this.burst(u, v, this.calm ? 8 : 34, size);
  }

  /** Water drops thrown up. Kept in units of the frog's size, from where it fell. */
  private burst(u: number, v: number, n: number, size: number) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2;
      const speed = (5 + Math.random() * 8) * size;
      this.drops.push({
        x: u,
        y: v,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: 0,
        max: 0.5 + Math.random() * 0.4,
        size: 0.06 + Math.random() * 0.12,
        colour: '#FFFFFF',
        gravity: 24,
      });
    }
  }

  private trail() {
    this.drops.push({
      x: this.u,
      y: this.v,
      vx: (Math.random() - 0.5) * 1.2,
      vy: -this.air * 5 - 0.8 + (Math.random() - 0.5),
      life: 0,
      max: 0.45 + Math.random() * 0.2,
      size: 0.12 + Math.random() * 0.1 * this.game.multiplier,
      colour: `rgb(${this.look.glow})`,
      gravity: 0,
    });
  }

  private move(dt: number) {
    this.time += dt;
    // Squash is a spring: leaps stretch it, landings press it flat.
    this.squashV += (-this.squash * 260 - this.squashV * 15) * dt;
    this.squash = clamp(this.squash + this.squashV * dt, -1, 1);
    this.croaking = Math.max(0, this.croaking - dt * 2.4);
    this.cheer = Math.max(0, this.cheer - dt);
    this.jarPop = Math.max(0, this.jarPop - dt * 3);
    for (const f of this.crew) f.nod = Math.max(0, f.nod - dt * 3.2);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter((p) => p.t < 1);
    this.gator.near += (this.game.danger - this.gator.near) * (1 - Math.exp(-dt * 5));
    this.gator.u += (this.u - this.gator.u) * (1 - Math.exp(-dt * (1 + this.gator.near * 2.5)));
    if (this.chomping !== null) {
      const was = this.chomping;
      this.chomping += dt;
      if (was < 0.32 && this.chomping >= 0.32) this.splashAt(this.u, this.v, 1.4);
      if (was < CHOMP_TIME && this.chomping >= CHOMP_TIME) this.events.push('eaten');
    }
    this.helpShown = clamp(this.helpShown + (this.game.help && this.game.hop && !this.leap ? dt * 5 : -dt * 8), 0, 1);

    // On a streak, the frog leaves a trail.
    if (this.leap && this.game.multiplier > 1 && !this.calm && Math.random() < dt * 60) this.trail();

    const l = this.leap;
    if (l) {
      l.t = Math.min(1, l.t + dt / l.dur);
      this.u = l.fromU + (l.toU - l.fromU) * l.t;
      this.v = l.fromV + (l.toV - l.fromV) * ease(l.t);
      this.air = l.fromH * (1 - l.t) + Math.sin(l.t * Math.PI) * l.rise;
      this.lean = clamp((l.toU - l.fromU) * 1.6, -0.5, 0.5) * Math.sin(l.t * Math.PI);
      if (l.t >= 1) {
        this.leap = null;
        this.air = 0;
        this.lean = 0;
        if (l.then === 'splash') {
          this.under = 0.6;
          this.splashAt(this.u, this.v, 1);
        } else {
          this.squashV = -13;
          this.events.push(l.then);
          if (l.then !== 'bank') this.ripples.push({ u: this.u, v: this.v, t: 0, size: 1.25 });
          else this.cheer = 60;
        }
      }
    } else if (this.under > 0) {
      this.under -= dt;
      if (this.under <= 0) {
        // Climb back out onto its own pad, or the bank if it never left.
        const home = this.game.started
          ? this.place(this.game.at, this.game.done)
          : { u: this.place(this.game.level.start, 0).u, v: BANK_START };
        this.jump(home, 'climb', 0.35);
      }
    }

    const camTo = this.replay
      ? Math.max(-0.2, this.replay.index - 0.4)
      : this.cheer > 0
        ? this.game.total - 0.45
        : this.game.started
          ? this.game.done
          : BANK_START + 0.02;
    const k = this.replay ? 9 : 5;
    this.cam += (camTo - this.cam) * (1 - Math.exp(-k * dt));

    for (const d of this.drops) {
      d.life += dt;
      d.vy += d.gravity * dt;
    }
    this.drops = this.drops.filter((d) => d.life < d.max);
    this.ripples.forEach((r) => (r.t += dt));
    this.ripples = this.ripples.filter((r) => r.t < 1.1);
    if (this.missed) this.missed.t += dt;
    if (this.missed && this.missed.t > 1.6) this.missed = null;
    for (const f of this.flying) {
      if (f.delay > 0) f.delay -= dt;
      else f.t += dt / 0.75;
      if (f.t >= 1) {
        this.jar += f.golden ? 2 : 1;
        this.jarPop = 1;
        this.events.push('fly');
      }
    }
    this.flying = this.flying.filter((f) => f.t < 1);
    if (this.time > this.nextBlink + 0.13) this.nextBlink = this.time + 1.5 + Math.random() * 3;
  }

  /** Move on by `dt` seconds and draw. Returns what just happened, for the sounds. */
  frame(canvas: HTMLCanvasElement, dt: number): SceneEvent[] {
    // Small slices, so a slow frame doesn't upset the spring.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 90) this.move(Math.min(left, 1 / 90));
    this.draw(canvas);
    const out = this.events;
    this.events = [];
    return out;
  }

  private sprite(kind: PadKind, variant: number, r: number): HTMLCanvasElement {
    const key = `${kind}${variant}:${Math.round(r)}`;
    let s = this.pads.get(key);
    if (!s) {
      if (this.pads.size > 40) this.pads.clear();
      s = document.createElement('canvas');
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      s.width = Math.ceil(r * 2.3 * dpr);
      s.height = Math.ceil(r * 1.6 * dpr);
      const c = s.getContext('2d')!;
      c.scale(dpr, dpr);
      drawPad(c, r * 1.15, r * 0.68, r, this.colours, kind, [0.7, 2.3, 5.2, 3.9][variant]);
      this.pads.set(key, s);
    }
    return s;
  }

  private paintWater(w: number, h: number): HTMLCanvasElement {
    const key = `${w}x${h}`;
    if (this.water?.key !== key) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(w);
      canvas.height = Math.ceil(h);
      const c = canvas.getContext('2d')!;
      const g = c.createLinearGradient(0, 0, 0, h);
      this.colours.water.forEach((col, i) => g.addColorStop(i / 2, col));
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Sun or moonlight lying on the water.
      const l = c.createRadialGradient(w * 0.74, 0, 0, w * 0.74, 0, h * 1.05);
      l.addColorStop(0, `${this.colours.light}B0`);
      l.addColorStop(0.4, `${this.colours.light}30`);
      l.addColorStop(1, `${this.colours.light}00`);
      c.fillStyle = l;
      c.fillRect(0, 0, w, h);
      // Deeper at the sides.
      const side = c.createLinearGradient(0, 0, w, 0);
      side.addColorStop(0, 'rgba(6, 20, 45, 0.28)');
      side.addColorStop(0.16, 'rgba(6, 20, 45, 0)');
      side.addColorStop(0.84, 'rgba(6, 20, 45, 0)');
      side.addColorStop(1, 'rgba(6, 20, 45, 0.28)');
      c.fillStyle = side;
      c.fillRect(0, 0, w, h);
      this.water = { key, canvas };
    }
    return this.water.canvas;
  }

  private draw(canvas: HTMLCanvasElement) {
    const fit = fitCanvas(canvas);
    if (!fit) return;
    const { ctx, w, h } = fit;
    const { game, colours: c, time } = this;
    const night = game.level.sky === 'night' || game.level.sky === 'blackout';
    const rowH = clamp(h * 0.3, 74, 215);
    // Room below the frog for whatever is behind it.
    const baseY = h * 0.73;
    const X = (u: number) => u * w;
    const Y = (v: number) => baseY - (v - this.cam) * rowH;
    const whites = [...this.keys.values()].filter((k) => !k.black).length;
    const padR = Math.min((w / whites) * 0.47, rowH * 0.46);
    const frogS = clamp(padR * 0.56, 17, 42);
    const bob = (n: number) => (this.calm ? 0 : Math.sin(time * 1.6 + n * 1.9) * rowH * 0.012);

    if (this.shake > 0 && !this.calm) {
      const k = this.shake * this.shake * 9;
      ctx.translate(Math.sin(time * 71) * k, Math.cos(time * 83) * k);
    }
    ctx.drawImage(this.paintWater(w, h), -12, -12, w + 24, h + 24);

    // Glints sliding on the water.
    ctx.lineCap = 'round';
    ctx.strokeStyle = c.glint;
    const spacing = rowH * 0.34;
    const first = Math.floor((this.cam * rowH - (h - baseY)) / spacing) - 1;
    for (let i = first; i < first + h / spacing + 3; i++) {
      const y = baseY - i * spacing + this.cam * rowH;
      for (let j = 0; j < Math.max(3, w / 190); j++) {
        const n = i * 13 + j;
        const drift = this.calm ? 0 : Math.sin(time * 0.35 + n) * 16;
        const x = ((scatter(n, 1) + j) / Math.max(3, w / 190)) * w + drift;
        const twinkle = 0.5 + 0.5 * Math.sin(time * (0.8 + scatter(n, 2)) + n * 2.2);
        const len = 10 + scatter(n, 3) * 34;
        ctx.globalAlpha = (this.calm ? 0.12 : 0.05 + 0.2 * twinkle) * (0.5 + 0.5 * scatter(n, 4));
        ctx.lineWidth = 1.2 + scatter(n, 5) * 1.6;
        ctx.beginPath();
        ctx.moveTo(x - len / 2, y);
        ctx.quadraticCurveTo(x, y - 4, x + len / 2, y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // Fish below the surface.
    for (let i = 0; i < 3 && !this.calm; i++) {
      const speed = 14 + i * 7;
      const dir = i % 2 ? -1 : 1;
      const span = w + 200;
      const fx = ((((time * speed * dir + i * 420) % span) + span) % span) - 100;
      const slide = h + 160;
      const fy =
        ((((h * (0.3 + i * 0.27) + this.cam * rowH * 0.8) % slide) + slide) % slide) -
        80 +
        Math.sin(time * 0.7 + i) * 12;
      this.fish(ctx, fx, fy, 11 + i * 4, dir, time * 5 + i);
    }

    // Plants at the edges, drifting by.
    const top = Math.ceil(this.cam + (baseY + rowH) / rowH);
    for (let r = top; r >= Math.floor(this.cam) - 1; r--) {
      for (const side of [0, 1]) {
        const n = r * 2 + side;
        if (r < 0 || r > game.total || scatter(n, 7) < 0.3) continue;
        const x = side ? w - 6 - scatter(n, 8) * w * 0.02 : 6 + scatter(n, 8) * w * 0.02;
        const y = Y(r + 0.42 + scatter(n, 9) * 0.2);
        const sway = this.calm ? 0 : Math.sin(time * 0.9 + n);
        if (scatter(n, 10) < 0.6) drawReeds(ctx, x, y, clamp(rowH * 0.55, 40, 90), c, sway, Math.abs(n));
        else {
          drawReeds(ctx, x, y, clamp(rowH * 0.4, 30, 64), c, sway, Math.abs(n) + 3);
          const awake = Math.sin(time * 0.7 + n * 3) > -0.3 && Math.sin(time * 1.9 + n) < 0.97 ? 1 : 0;
          drawWatcher(ctx, x + (side ? -16 : 16), y - rowH * 0.12, clamp(rowH * 0.045, 4, 8), awake);
        }
      }
    }

    // Ripples.
    ctx.strokeStyle = c.glint;
    for (const r of this.ripples) {
      if (r.t < 0) continue;
      const p = r.t / 1.1;
      ctx.globalAlpha = 0.65 * (1 - p);
      ctx.lineWidth = 2.4 * (1 - p) + 0.4;
      for (const k of [1, 0.66]) {
        ctx.beginPath();
        const rx = padR * r.size * (0.55 + p * 1.1) * k;
        ctx.ellipse(X(r.u), Y(r.v), rx, rx * TILT, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // The near bank, behind the first pads.
    if (this.cam < 0.9) drawBank(ctx, w, Y(-0.62), rowH * 2, c, true);

    const target = game.started ? game.target : game.level.start;
    const targetRow = game.started ? game.done + 1 : 0;
    const showTarget = !game.finished && !this.replay && (!game.started || !!game.level.show || game.help);
    const tune = game.tune;

    // Lily pads, far rows first. Rows ahead have a pad for every key; behind, only the frog's path is left.
    for (let row = Math.min(game.total, top); row >= Math.max(0, Math.floor(this.cam) - 1); row--) {
      const ahead = row - Math.max(0, game.started ? this.cam : this.cam + 1);
      const near = ahead <= 0 ? 0 : ahead <= 1 ? ahead : Math.max(0, 1 - (ahead - 1) * 0.62);
      const been = game.started && row <= game.done;
      const golden = row > 0 && game.path[row - 1]!.golden;
      // Black keys' pads sit further away, so draw them first.
      const order = [...this.keys].sort((a, b) => Number(b[1].black) - Number(a[1].black));
      for (const [midi, key] of order) {
        const mine = been && midi === tune[row];
        if (row === 0 && !mine && midi !== game.level.start) continue; // the first row is just the first pad
        const alpha = mine || row === 0 ? 1 : this.replay || game.over ? 0 : been ? near * 0.6 : near;
        if (alpha <= 0.02) continue;
        const p = this.place(midi, row);
        const wet = this.missed && Math.abs(this.missed.u - p.u) < 0.001 && Math.abs(this.missed.v - p.v) < 0.001;
        const dip = wet ? Math.sin(Math.min(1, this.missed!.t / 1.6) * Math.PI) : 0;
        const r = padR * (key.black ? 0.68 : 0.93 + scatter(row * 17 + midi, 3) * 0.1) * (0.9 + 0.1 * alpha);
        const x = X(p.u);
        const y = Y(p.v) + bob(row * 5 + midi) + dip * r * 0.4;
        const kind: PadKind = golden ? 'gold' : key.black ? 'plum' : 'plain';
        const isTarget = showTarget && row === targetRow && midi === target;
        if (isTarget) drawGlow(ctx, x, y, r * 1.7, '255, 255, 255', 0.4 + Math.sin(time * 5) * 0.2);
        const rung =
          this.replay && this.replay.index === row && mine ? Math.max(0, 1 - (time - this.replay.at) / 0.5) : 0;
        if (rung > 0) drawGlow(ctx, x, y, r * 2.1, '255, 236, 140', rung);
        ctx.globalAlpha = alpha * (1 - dip * 0.75);
        const img = this.sprite(kind, Math.floor(scatter(row * 31 + midi, 5) * 4), r);
        const pop = 1 + rung * 0.18;
        ctx.drawImage(img, x - r * 1.15 * pop, y - r * 0.68 * pop, r * 2.3 * pop, r * 1.6 * pop);
        if (isTarget) {
          ctx.strokeStyle = '#FFF3A6';
          ctx.lineWidth = Math.max(2, r * 0.07);
          ctx.beginPath();
          ctx.ellipse(x, y, r * 1.08, r * 1.08 * TILT, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = alpha;
        // Now and then a clump of toadstools.
        if (!key.black && !mine && scatter(row * 11 + midi, 6) > 0.86 && r > 20)
          drawShrooms(ctx, x + r * 0.55, y - r * 0.02, r * 0.2, c.shroom);
        ctx.globalAlpha = 1;
        // The letter: only on pads the frog has reached, so finding the hop stays the player's job.
        if (mine && this.names && (row !== game.done || this.replay || r > frogS * 1.5)) {
          const text = noteName(midi);
          ctx.font = `800 ${clamp(r * 0.5, 12, 24)}px 'Bricolage Grotesque', system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
          const side = row === game.done && !this.replay && !game.finished ? r * 0.72 : 0;
          ctx.fillText(text, x + side, y);
        }
      }
      // The path so far, as dotted hops.
      if (been && row > 0 && row <= game.done) {
        const a = this.place(tune[row - 1]!, row - 1);
        const b = this.place(tune[row]!, row);
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = 0.5;
        for (let k = 1; k < 6; k++) {
          const t = k / 6;
          ctx.beginPath();
          ctx.arc(X(a.u + (b.u - a.u) * t), Y(a.v + (b.v - a.v) * t) - Math.sin(t * Math.PI) * rowH * 0.14, 2.2, 0, 7);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }

    // The far bank, and the crew waiting there.
    const bankY = Y(this.bankRow);
    if (bankY > -rowH) {
      drawBank(ctx, w, bankY, Math.max(rowH * 2, bankY + 40), c, false);
      const cs = clamp(frogS * 0.8, 15, 32);
      const apart = clamp(w * 0.11, cs * 2.3, 120);
      const cy = Y(this.bankRow + 0.3);
      this.crew.forEach((f, i) => {
        const o = [-2.15, -1.15, 1.15, 2.15][i]!;
        const beat = this.cheer > 0 && !this.calm ? Math.abs(Math.sin(time * 5.8)) : 0;
        this.shadow(ctx, X(0.5) + o * apart, cy, cs * 1.1);
        drawFrog(
          ctx,
          X(0.5) + o * apart,
          cy - f.nod * cs * 0.35,
          cs * (1 + f.nod * 0.08),
          { ...SITTING, lookX: o < 0 ? 0.8 : -0.8, stretch: f.nod * 0.4 - beat * 0.18, throat: f.nod * 0.8 },
          f.look,
        );
      });
    }

    if (this.helpShown > 0) this.drawHelp(ctx, X, Y, padR, rowH);

    // The firefly waiting on the first level's pad.
    if (game.level.show && game.hop && !this.leap) {
      const p = this.place(game.target, game.done + 1);
      drawFly(
        ctx,
        X(p.u) + Math.sin(time * 1.7) * 8,
        Y(p.v) - padR * 0.55 + Math.sin(time * 2.9) * 5,
        clamp(padR * 0.13, 5, 9),
        time,
        game.hop.golden,
      );
    }

    this.drawHunter(ctx, X, Y, rowH, frogS);

    for (const d of this.drops) {
      ctx.globalAlpha = 1 - d.life / d.max;
      ctx.fillStyle = d.colour;
      const px = X(d.x) + d.vx * d.life * frogS;
      const py = Y(d.y) + (d.vy - d.gravity * d.life * 0.5) * d.life * frogS;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.2, d.size * frogS), 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Lights out: only the space around the frog is lit.
    if (game.level.sky === 'blackout' && !game.finished) {
      const fx = X(this.u);
      const fy = Y(this.cam);
      const dark = ctx.createRadialGradient(fx, fy, rowH * 0.6, fx, fy, Math.max(w * 0.62, rowH * 2.6));
      dark.addColorStop(0, 'rgba(2, 2, 8, 0)');
      dark.addColorStop(1, 'rgba(2, 2, 8, 0.78)');
      ctx.fillStyle = dark;
      ctx.fillRect(-12, -12, w + 24, h + 24);
    }

    // Red closing in from the edges when the gator is close.
    if (game.hop && this.gator.near > 0.5) {
      const k = (this.gator.near - 0.5) * 2 * (this.calm ? 0.7 : 0.75 + 0.25 * Math.sin(time * 8));
      const red = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.62);
      red.addColorStop(0, 'rgba(255, 30, 40, 0)');
      red.addColorStop(1, `rgba(255, 30, 40, ${0.55 * k})`);
      ctx.fillStyle = red;
      ctx.fillRect(-12, -12, w + 24, h + 24);
    }

    for (const p of this.pops) {
      const grow = 1 + 0.5 * Math.max(0, 1 - p.t * 7);
      const size = clamp(frogS * 0.62, 15, 24) * p.size * grow;
      ctx.globalAlpha = Math.min(1, (1 - p.t) * 2.5);
      ctx.font = `800 ${size}px 'Bricolage Grotesque', system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.28;
      ctx.strokeStyle = 'rgba(4, 5, 16, 0.85)';
      const px = clamp(X(p.u), size * 1.6, w - size * 1.6);
      const py = Y(p.v) - p.t * rowH * 0.25;
      ctx.strokeText(p.text, px, py);
      ctx.fillStyle = p.colour;
      ctx.fillText(p.text, px, py);
    }
    ctx.globalAlpha = 1;

    // Mist far away, so rows fade in instead of popping.
    const fog = ctx.createLinearGradient(0, 0, 0, h * 0.3);
    fog.addColorStop(0, `${c.water[0]}E0`);
    fog.addColorStop(1, `${c.water[0]}00`);
    if (bankY < 0) {
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, w, h * 0.3);
    }

    // Fireflies drifting about in the evening.
    if (!this.calm) {
      for (let i = 0; i < (night ? 12 : 6); i++) {
        const x = (scatter(i, 21) + Math.sin(time * 0.23 + i) * 0.05) * w;
        const y = (scatter(i, 22) + Math.sin(time * 0.31 + i * 2) * 0.05) * h;
        drawGlow(ctx, x, y, 9, '255, 240, 150', 0.5 * Math.max(0, Math.sin(time * 1.3 + i * 2.4)));
      }
    }

    this.drawJar(ctx, X, Y, w, padR);
  }

  /** The frog, the gator behind it, and the jaws when it's over. */
  private drawHunter(
    ctx: CanvasRenderingContext2D,
    X: (u: number) => number,
    Y: (v: number) => number,
    rowH: number,
    frogS: number,
  ) {
    const { game } = this;
    const s = clamp(rowH * 0.26, 20, 52);
    const t = this.chomping;
    if (t !== null) {
      // Jaws up around the frog, snap, then down into the dark with a last few bubbles.
      const x = clamp(X(this.u), s * 1.6, X(1) - s * 1.6);
      const y = Y(this.v);
      const shut = clamp((t - 0.12) / 0.2, 0, 1);
      const down = Math.max(0, t - 0.75);
      if (shut < 1) this.drawFrogNow(ctx, X, Y, rowH, frogS);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - s * 5, y - s * 12, s * 10, s * 12 + s * 1.5);
      ctx.clip();
      drawJaws(ctx, x, y + down * s * 12, s * 1.8, shut * shut);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 5 && t > 0.9; i++) {
        const k = (t * 1.3 + i * 0.21) % 1;
        ctx.beginPath();
        ctx.arc(x + Math.sin(i * 5) * s, y - k * s * 0.8, 2 + (1 - k) * 4, 0, 7);
        ctx.stroke();
      }
      return;
    }
    if (game.started && !game.finished && !this.replay) {
      // Its nose is on the frog's pad at 1, and off the bottom of the picture near 0.
      const x = clamp(X(this.gator.u), s, X(1) - s);
      const bite = this.gator.near > TOO_CLOSE && !this.calm ? Math.sin(this.time * 9) * s * 0.08 : 0;
      const y = Y(this.cam) + s * 0.5 + (1 - this.gator.near) * rowH * 1.25 + bite;
      drawGator(ctx, x, y, s, this.time, this.gator.near);
    }
    this.drawFrogNow(ctx, X, Y, rowH, frogS);
  }

  private shadow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha = 0.22) {
    ctx.fillStyle = `rgba(8, 24, 40, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.3, 0, 0, 7);
    ctx.fill();
  }

  private fish(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, dir: number, wag: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 0.8);
    ctx.fillStyle = 'rgba(6, 24, 50, 0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 1.5, s * 0.55, 0, 0, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-s * 1.2, 0);
    ctx.lineTo(-s * 2.2, -s * 0.5 + Math.sin(wag) * s * 0.3);
    ctx.lineTo(-s * 2.2, s * 0.5 + Math.sin(wag) * s * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** Help: the hop as a dotted leap, with the pads counted out. */
  private drawHelp(
    ctx: CanvasRenderingContext2D,
    X: (u: number) => number,
    Y: (v: number) => number,
    padR: number,
    rowH: number,
  ) {
    const { game } = this;
    const hop = game.hop;
    if (!hop) return;
    const row = game.done + 1;
    const a = this.place(hop.from, game.done);
    const b = this.place(hop.to, row);
    ctx.globalAlpha = this.helpShown;
    ctx.fillStyle = '#FFF3A6';
    const n = 12;
    for (let k = 2; k < n; k++) {
      const t = k / n;
      const grow = 0.6 + 0.4 * Math.sin(this.time * 6 - k * 0.7);
      ctx.beginPath();
      ctx.arc(
        X(a.u + (b.u - a.u) * t),
        Y(a.v + (b.v - a.v) * t) - Math.sin(t * Math.PI) * rowH * 0.3,
        2.6 + grow * 1.6,
        0,
        7,
      );
      ctx.fill();
    }
    // Count from the frog's own column: 1, 2, 3…
    const i0 = game.pads.indexOf(hop.from);
    const i1 = game.pads.indexOf(hop.to);
    const dir = Math.sign(i1 - i0);
    const half = game.level.unit === 'half';
    const size = clamp(padR * 0.36, 9, 17);
    for (let k = 0; k <= Math.abs(i1 - i0); k++) {
      const midi = game.pads[i0 + k * dir]!;
      const p = this.place(midi, row);
      const last = k === Math.abs(i1 - i0);
      const x = X(p.u);
      const y = Y(p.v);
      ctx.fillStyle = last ? '#FFC23D' : 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.arc(x, y, size, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#1B1F3B';
      ctx.font = `800 ${size * 1.25}px 'Bricolage Grotesque', system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Half steps are counted as moves, white keys as pads with both ends.
      const label = half ? (k === 0 ? '·' : String(k)) : String(k + 1);
      ctx.fillText(label, x, y + 1);
    }
    ctx.globalAlpha = 1;
  }

  private drawFrogNow(
    ctx: CanvasRenderingContext2D,
    X: (u: number) => number,
    Y: (v: number) => number,
    rowH: number,
    s: number,
  ) {
    const { game, time } = this;
    const x = clamp(X(this.u), s * 1.05, X(1) - s * 1.05);
    const ground = Y(this.v);
    const flying = !!this.leap;
    const blink = time > this.nextBlink ? 1 : 0;

    if (this.under > 0) {
      // Just the eyes above the water, and bubbles.
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - s * 2, ground - s * 3, s * 4, s * 3);
      ctx.clip();
      const dip = Math.max(0, this.under - 0.4) * 5;
      drawFrog(
        ctx,
        x,
        ground + s * (1.22 + dip),
        s,
        { ...SITTING, alarm: 1, lookX: Math.sin(time * 9) * 0.6 },
        this.look,
      );
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(x, ground, s * 1.05, s * 0.3, 0, 0, 7);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const t = (time * 1.6 + i * 0.27) % 1;
        ctx.beginPath();
        ctx.arc(x + Math.sin(i * 4) * s * 1.1, ground - t * s * 0.7, 1.5 + (1 - t) * 3, 0, 7);
        ctx.stroke();
      }
      return;
    }

    const lift = this.air * rowH;
    const bob = this.calm || flying ? 0 : Math.sin(time * 1.6) * 1.2;
    const cheering = game.finished && !flying && !this.replay && this.cheer > 0 && !this.calm;
    const bounce = cheering ? Math.abs(Math.sin(time * 5)) * s * 0.5 : 0;
    if (game.multiplier > 1)
      drawGlow(
        ctx,
        x,
        ground - lift - s * 0.8,
        s * (1.6 + game.multiplier * 0.3),
        this.look.glow,
        0.16 * game.multiplier,
      );
    this.shadow(ctx, x, ground + 1, s * (1.05 - Math.min(0.45, this.air * 0.4)), flying ? 0.16 : 0.24);

    // Look where the action is: where it's going, or the row ahead.
    let lookX = Math.sin(time * 0.8) * 0.5;
    if (flying) lookX = clamp((this.leap!.toU - this.leap!.fromU) * 8, -1, 1);
    else if (this.helpShown > 0.5 && game.hop) lookX = game.hop.up ? 0.9 : -0.9;
    const breathe = this.calm ? 0 : Math.sin(time * 2.6) * 0.04;
    const scared = game.danger > TOO_CLOSE && !game.finished;
    const pose: FrogPose = {
      stretch: clamp(this.squash * 1.1 + breathe + (flying ? 0.35 : 0), -0.9, 1),
      legs: flying ? Math.min(1, Math.sin(this.leap!.t * Math.PI) * 1.5) : bounce > s * 0.25 ? 0.4 : 0,
      lean: this.lean,
      lookX,
      lookY: flying ? -0.8 : -0.5,
      blink: flying ? 0 : blink,
      mouth: scared ? 'oh' : flying || cheering ? 'open' : 'smirk',
      alarm: scared ? 1 : flying ? 0.5 : 0,
      throat: Math.sin(Math.min(1, this.croaking) * Math.PI),
    };
    drawFrog(ctx, x, ground - lift - bounce + bob, s * (1 + this.air * 0.22), pose, this.look);
  }

  /** The firefly jar in the corner, and the ones on their way to it. */
  private drawJar(
    ctx: CanvasRenderingContext2D,
    X: (u: number) => number,
    Y: (v: number) => number,
    w: number,
    padR: number,
  ) {
    const s = w < 560 ? 0.78 : 1;
    const jx = 14 + 26 * s;
    const jy = 14 + 36 * s;
    const full = Math.min(1, this.jar / 20);
    ctx.save();
    ctx.translate(jx, jy);
    ctx.scale(s * (1 + this.jarPop * 0.14), s * (1 + this.jarPop * 0.14));
    drawGlow(ctx, 0, 4, 34 + full * 34, '255, 226, 110', 0.15 + full * 0.6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-21, -20, 42, 48, 12);
    ctx.fill();
    ctx.stroke();
    // Each firefly inside glows on its own.
    for (let i = 0; i < Math.min(this.jar, 24); i++) {
      const t = this.calm ? 0 : this.time;
      const x = Math.sin(t * (0.6 + scatter(i, 31)) + i * 2.1) * 14;
      const y = 5 + Math.cos(t * (0.5 + scatter(i, 32)) + i * 1.7) * 16;
      drawGlow(ctx, x, y, 8, '255, 236, 120', 0.95);
      ctx.fillStyle = '#FFFBD6';
      ctx.beginPath();
      ctx.arc(x, y, 1.9, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = '#2B2F45';
    ctx.beginPath();
    ctx.roundRect(-17, -30, 34, 11, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.roundRect(-15, -12, 4, 26, 2);
    ctx.fill();
    ctx.restore();
    ctx.font = `800 ${15 * s + 2}px 'Bricolage Grotesque', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(12, 24, 50, 0.65)';
    ctx.strokeText(String(this.jar), jx, jy + 44 * s);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(String(this.jar), jx, jy + 44 * s);

    for (const f of this.flying) {
      if (f.delay > 0) continue;
      const t = ease(f.t);
      const x0 = X(f.u);
      const y0 = Y(f.v) - padR * 0.8;
      const x = x0 + (jx - x0) * t + Math.sin(f.t * 9) * 12 * (1 - t);
      const y = y0 + (jy - y0) * t - Math.sin(t * Math.PI) * 50;
      drawFly(ctx, x, y, clamp(padR * 0.16, 6, 10) * (1 - t * 0.35), this.time, f.golden);
    }
  }
}
