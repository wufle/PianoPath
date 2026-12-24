/**
 * The stage: lays a level out as one long corridor, moves everybody about in
 * answer to the player's notes, and lights it all by lantern. The rules live in
 * music/ghosthouse.ts; this only shows them. Units: the stage is 10 tall.
 */
import type { Encounter, GhostGame, GhostLevel, GhostResult } from '../../music/ghosthouse';
import { drawGhost, tone, type GhostMood } from './ghost';
import { drawHero, type HeroLook, type HeroPose } from './hero';
import { ROOMS, drawForeground, drawProps, drawWalls, fixed, type LightSpot } from './house';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const FLOOR = 8.35;
const HERO = 2.3;
/** How far each good note moves the hero, by what the room asks for. */
const STRIDE = { soft: 1.25, grow: 1.65, fade: 0.7 } as const;

export const TOUCH_COLOURS = { soft: '#7FE3D4', medium: '#FFD166', loud: '#FF6B8B' } as const;
/** Colour for a loudness, sliding from soft to loud. */
export function touchColour(level: number): string {
  return level <= 0.42 ? TOUCH_COLOURS.soft : level < 0.68 ? TOUCH_COLOURS.medium : TOUCH_COLOURS.loud;
}

const TINTS = ['#B9A8FF', '#8FD3FF', '#FFB3D1', '#A8F0D0', '#FFD9A0'];

interface Sleeper {
  x: number;
  y: number;
  r: number;
  seat: 'hammock' | 'pillow';
  tint: string;
}

interface Spot {
  e: Encounter;
  x0: number;
  x1: number;
  sleepers: Sleeper[];
  /** Where the ghost, door or crying ghost is. */
  at: number;
  /** Brightness of each lamp that's lit. */
  lamps: number[];
  doneAt: number | null;
}

interface Effect {
  kind: 'word' | 'ring' | 'bit' | 'puff';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  colour: string;
  text?: string;
  shape?: 'star' | 'note' | 'heart' | 'dot';
  spin?: number;
}

const ease = (v: number, to: number, dt: number, rate: number) => v + (to - v) * (1 - Math.exp(-dt * rate));
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

export class Stage {
  private t = 0;
  private spots: Spot[] = [];
  private end: number;
  private hero = 1;
  private heroTo = 1;
  private cam = -2.5;
  private stride = 0;
  private pose: HeroPose = 'idle';
  private poseAge = 9;
  private poseLen = 1;
  private effects: Effect[] = [];
  /** Extra light after a loud note, fading. */
  private pulse = 0;
  private shake = 0;
  private lantern = 1;
  /** Seconds since the ghosts were woken, or stirred. */
  private woken = 9;
  private stirred = 9;
  private laughed = 9;
  private flinched = 9;
  private struck = 9;
  private lightning = 0;
  private nextLightning = 9;
  private near = 0;
  private finale: 'won' | 'lost' | null = null;
  private finaleAge = 0;
  private dark: HTMLCanvasElement;
  private steps = 0;

  constructor(
    private level: GhostLevel,
    private look: HeroLook,
    /** Less movement: no shaking, no flashes. */
    private calm = false,
  ) {
    this.dark = document.createElement('canvas');
    let x = 2.2;
    level.encounters.forEach((e, i) => {
      const len =
        e.ask === 'soft'
          ? e.count * STRIDE.soft + 1.2
          : e.ask === 'grow'
            ? e.count * STRIDE.grow + 2.6
            : e.ask === 'fade'
              ? e.count * STRIDE.fade + 4.6
              : e.ask === 'medium'
                ? 3.9
                : e.boss
                  ? 5.6
                  : 4;
      const spot: Spot = { e, x0: x, x1: x + len, sleepers: [], at: x, lamps: [], doneAt: null };
      if (e.ask === 'soft') {
        const n = Math.max(1, Math.round((e.count * STRIDE.soft) / 3));
        for (let k = 0; k < n; k++) {
          const q = i * 7 + k;
          spot.sleepers.push({
            x: x + ((k + 0.55) / n) * e.count * STRIDE.soft,
            y: FLOOR - 3.7 - fixed(q) * 0.9,
            r: 0.78 + fixed(q + 3) * 0.2,
            seat: fixed(q + 9) > 0.45 ? 'hammock' : 'pillow',
            tint: TINTS[q % TINTS.length]!,
          });
        }
      }
      if (e.ask === 'loud') spot.at = x + (e.boss ? 5 : 3.9);
      if (e.ask === 'medium') spot.at = x + 1.75;
      if (e.ask === 'fade') spot.at = x + e.count * STRIDE.fade + 2.1;
      if (e.ask === 'grow') spot.at = x + e.count * STRIDE.grow + 1.7;
      this.spots.push(spot);
      x += len;
    });
    this.end = x + 1.2;
  }

  // ------------------------------------------------------------ reactions

  private setPose(pose: HeroPose, len: number) {
    this.pose = pose;
    this.poseAge = 0;
    this.poseLen = len;
  }

  private word(text: string, x: number, y: number, size: number, colour: string, life = 0.9) {
    this.effects.push({
      kind: 'word',
      text,
      x,
      y,
      vx: 0,
      vy: -0.9,
      age: 0,
      life,
      size,
      colour,
      spin: (fixed(this.steps++) - 0.5) * 0.3,
    });
  }

  private burst(x: number, y: number, n: number, shape: Effect['shape'], colours: string[], speed: number, size = 0.2) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.effects.push({
        kind: 'bit',
        shape,
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - speed * 0.4,
        age: 0,
        life: 0.7 + Math.random() * 0.7,
        size: size * (0.7 + Math.random() * 0.6),
        colour: colours[i % colours.length]!,
        spin: Math.random() * 6 - 3,
      });
    }
  }

  private puff(x: number, y: number, n = 7, colour = '#CFC8E8') {
    for (let i = 0; i < n; i++)
      this.effects.push({
        kind: 'puff',
        x: x + (Math.random() - 0.5) * 0.3,
        y,
        vx: (Math.random() - 0.5) * 0.9,
        vy: -0.5 - Math.random() * 0.9,
        age: 0,
        life: 0.9 + Math.random() * 0.6,
        size: 0.22 + Math.random() * 0.2,
        colour,
      });
  }

  private ring(x: number, y: number, size: number, colour: string) {
    this.effects.push({ kind: 'ring', x, y, vx: 0, vy: 0, age: 0, life: 0.55, size, colour });
  }

  /** Show what a note did. `at` is the encounter it was played in. */
  played(r: Extract<GhostResult, { type: 'played' }>, at: number, tune: boolean): void {
    const s = this.spots[at];
    if (!s) return;
    const hx = this.heroTo;
    const top = FLOOR - 2.9;
    const colour = touchColour(r.level);

    // Every note makes a splash as big as it was loud.
    this.ring(this.hero, FLOOR - 1.1, 0.6 + r.level * r.level * 6, colour);
    if (tune)
      this.burst(
        this.hero + 0.4,
        FLOOR - 2.4,
        1 + Math.round(r.level * 3),
        'note',
        [colour],
        1 + r.level * 3,
        0.2 + r.level * 0.2,
      );
    this.pulse = Math.max(this.pulse, r.level * r.level * 0.9);

    if (r.verdict === 'good') {
      switch (r.ask) {
        case 'soft':
          this.setPose('sneak', 0.42);
          this.word(this.steps % 2 ? 'tip' : 'toe', hx + 1.5, FLOOR + 0.3, 0.5, TOUCH_COLOURS.soft, 0.8);
          break;
        case 'loud': {
          this.setPose('boo', 0.6);
          this.struck = 0;
          this.shake = 0.12 + r.level * 0.16;
          this.word(
            r.passed && r.encounter.boss ? 'BOOOO!' : 'BOO!',
            hx + 1.6,
            top - 0.6,
            1.15 + r.level * 0.7,
            TOUCH_COLOURS.loud,
            1,
          );
          this.burst(s.at, FLOOR - 2.8, 12, 'star', ['#FFD166', '#FF6B8B', '#FFFFFF'], 4.5, 0.26);
          break;
        }
        case 'medium':
          this.setPose('knock', 0.32);
          this.struck = 0;
          this.word('knock', s.at - 0.5, FLOOR - 4.6 - r.index * 0.25, 0.62, TOUCH_COLOURS.medium);
          break;
        case 'grow':
          s.lamps[r.index] = r.level;
          this.setPose('sneak', 0.42);
          this.burst(
            this.lampX(s, r.index),
            FLOOR - 4.1,
            5 + Math.round(r.level * 9),
            'star',
            ['#FFE9A8', '#FFB547'],
            1.5 + r.level * 3,
            0.13 + r.level * 0.12,
          );
          break;
        case 'fade':
          this.setPose('sneak', 0.42);
          this.burst(s.at - 0.6, FLOOR - 3.4, 3, 'note', ['#BFD4FF', '#FFC9DE'], 1.2, 0.3);
          break;
      }
      if (r.passed) this.passed(s);
    } else {
      switch (r.ask) {
        case 'soft':
          if (!r.candleLost) {
            this.stirred = 0;
            this.word('hm?', this.nearestSleeper(s), FLOOR - 5.6, 0.6, '#FFFFFF');
          }
          break;
        case 'loud':
          if (r.verdict === 'miss') {
            this.laughed = 0;
            this.word('hee hee', s.at - 0.8, FLOOR - 4.9, 0.6, '#FFFFFF');
          } else this.flinched = 0;
          break;
        case 'medium':
          this.word(
            r.fix === 'louder' ? '…tap' : 'BANG!',
            s.at - 0.5,
            FLOOR - 4.6,
            r.fix === 'louder' ? 0.4 : 1.1,
            colour,
          );
          this.flinched = 0;
          break;
        case 'grow':
          if (r.restarted) {
            s.lamps.forEach((_, i) => this.puff(this.lampX(s, i), FLOOR - 4.3, 4));
            s.lamps = [];
          } else this.puff(this.lampX(s, r.index), FLOOR - 4.3, 2);
          break;
        case 'fade':
          this.flinched = 0;
          break;
      }
      if (r.candleLost) this.fright(r.ask === 'soft' ? 'BOO!' : 'Eek!');
    }
  }

  /** The tune's wrong key: only a creaky floorboard. */
  wrongKey(): void {
    this.word('creak', this.hero + 0.3, FLOOR - 0.4, 0.42, '#C9B8E8', 0.7);
    this.shake = Math.max(this.shake, 0.03);
  }

  caught(): void {
    this.fright('Boo!');
  }

  private fright(text: string) {
    this.woken = 0;
    this.setPose('fright', 1.1);
    this.word(text, this.hero + 1.6, FLOOR - 4.8, 1.3, '#FFFFFF', 1.1);
    this.puff(this.hero + 1, FLOOR - 1.4, 9);
    this.shake = 0.22;
  }

  private passed(s: Spot) {
    s.doneAt = this.t;
    if (s.e.ask === 'medium') this.puff(s.at, FLOOR - 0.4, 6, '#E8DCC8');
    if (s.e.ask === 'grow') this.pulse = 1;
    if (s.e.ask === 'fade') this.burst(s.at, FLOOR - 3.4, 7, 'heart', ['#FFB3D1', '#FF7AA2'], 1.6, 0.24);
  }

  finish(won: boolean): void {
    this.finale = won ? 'won' : 'lost';
    this.finaleAge = 0;
  }

  private nearestSleeper(s: Spot): number {
    return s.sleepers.reduce((a, g) => (Math.abs(g.x - this.hero) < Math.abs(a - this.hero) ? g.x : a), 1e9);
  }

  private lampX = (s: Spot, i: number) => s.x0 + 1.3 + i * STRIDE.grow;

  // ------------------------------------------------------------ movement

  update(dt: number, game: GhostGame): void {
    dt = Math.max(0, Math.min(dt, 0.1));
    this.t += dt;
    const s = this.spots[game.at];
    if (this.finale === 'won') this.heroTo = this.end;
    else if (s) {
      const k = s.e.ask;
      this.heroTo = s.x0 + (k === 'soft' || k === 'grow' || k === 'fade' ? game.done * STRIDE[k] : 0);
    }
    // Stand still for a moment while a ghost flies off or a door swings open.
    const past = this.spots[game.at - 1];
    if (
      past?.doneAt &&
      this.t - past.doneAt < 0.55 &&
      (past.e.ask === 'loud' || past.e.ask === 'medium') &&
      !this.finale
    )
      this.heroTo = past.x0;
    // Walk briskly over gaps, tiptoe over single steps.
    const before = this.hero;
    const gap = this.heroTo - this.hero;
    this.hero += Math.sign(gap) * Math.min(Math.abs(gap), dt * Math.max(2.2, Math.abs(gap) * 4.2));
    const moved = Math.abs(this.hero - before);
    this.stride += moved / 0.75;
    if (moved > 0.004 && this.poseAge > this.poseLen) this.setPose('sneak', 0.36);

    for (const k of ['poseAge', 'woken', 'stirred', 'laughed', 'flinched', 'struck', 'finaleAge'] as const)
      this[k] += dt;
    this.pulse = ease(this.pulse, 0, dt, 3.2);
    this.shake = ease(this.shake, 0, dt, 7);
    this.lantern = ease(this.lantern, this.finale === 'lost' ? 0 : 0.25 + 0.75 * (game.candles / 4), dt, 3);
    this.near = ease(this.near, game.near, dt, 6);

    this.lightning = ease(this.lightning, 0, dt, 5);
    if (!this.calm && this.t > this.nextLightning) {
      this.lightning = 0.8;
      this.nextLightning = this.t + 14 + Math.random() * 18;
    }
    if (this.finale === 'won' && this.finaleAge < 4 && Math.abs(gap) < 0.3 && Math.random() < dt * 14)
      this.burst(
        this.end + 1.2 + (Math.random() - 0.5) * 5,
        FLOOR - 4 - Math.random() * 2.5,
        3,
        Math.random() < 0.4 ? 'heart' : 'star',
        ['#FFD166', '#FF7AA2', '#7FE3D4', '#B9A8FF'],
        2.4,
        0.24,
      );

    for (const e of this.effects) {
      e.age += dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.kind === 'bit') e.vy += (e.shape === 'star' ? 5 : e.shape === 'note' ? -0.6 : 0.6) * dt;
      if (e.kind === 'word') e.vy *= 1 - dt * 1.5;
    }
    this.effects = this.effects.filter((e) => e.age < e.life);
  }

  // ------------------------------------------------------------ drawing

  draw(canvas: HTMLCanvasElement, game: GhostGame): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = canvas.clientWidth;
    const ph = canvas.clientHeight;
    if (!pw || !ph) return;
    if (canvas.width !== Math.round(pw * dpr) || canvas.height !== Math.round(ph * dpr)) {
      canvas.width = Math.round(pw * dpr);
      canvas.height = Math.round(ph * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const u = ph / 10;
    const w = pw / u;
    const room = ROOMS[this.level.room];
    const t = this.t;

    // The hero sits left of centre, but on narrow screens leave room to see what's ahead.
    const lead = Math.min(w * 0.3, 5.5);
    // At the end, the door and the new friend share the middle.
    const camTo = this.finale === 'won' && this.finaleAge > 0.6 ? this.end + 1.7 - w / 2 : this.hero - lead;
    this.cam += (camTo - this.cam) * 0.09;
    if (Math.abs(camTo - this.cam) > w) this.cam = camTo;
    const cam = this.cam;

    ctx.setTransform(dpr * u, 0, 0, dpr * u, 0, 0);
    ctx.save();
    if (!this.calm && this.shake > 0.004)
      ctx.translate((Math.random() - 0.5) * this.shake * 1.6, (Math.random() - 0.5) * this.shake * 1.2);

    drawWalls(ctx, room, cam, w, FLOOR, u);
    const lights: LightSpot[] = drawProps(ctx, room, {
      cam,
      w,
      floorY: FLOOR,
      t,
      heroX: this.hero,
      flash: this.lightning,
      keepClear: this.spots
        .filter((s) => s.e.ask === 'medium' || s.e.ask === 'grow')
        .map((s) => (s.e.ask === 'medium' ? { from: s.at - 0.6, to: s.at + 1.6 } : { from: s.x0 + 1, to: s.x1 - 1 }))
        .concat({ from: this.end + 1, to: this.end + 4 }),
    });

    const seen = this.spots.map((s, i) => ({ s, i })).filter(({ s }) => s.x1 > cam - 3 && s.x0 < cam + w + 3);
    for (const { s } of seen) if (s.e.ask === 'grow') this.drawLamps(ctx, s, cam, lights);
    this.drawExit(ctx, cam, lights);
    for (const { s, i } of seen) {
      if (s.e.ask === 'soft')
        s.sleepers.forEach((g, k) => this.drawSleeper(ctx, g, i * 5 + k, cam, i === game.at, lights));
      if (s.e.ask === 'medium') this.drawDoor(ctx, s, cam, i === game.at);
      if (s.e.ask === 'loud') this.drawBlocker(ctx, s, i, cam, game, lights);
      if (s.e.ask === 'fade') this.drawCrier(ctx, s, i, cam, game, lights);
      if (s.e.ask === 'grow') this.drawShade(ctx, s, i, cam);
    }

    const lamp = this.drawHeroNow(ctx, cam);
    ctx.restore();

    this.drawLight(ctx, w, lamp, lights);
    this.drawMotes(ctx, w, cam, lamp);
    drawForeground(ctx, cam, w, t);
    this.drawEffects(ctx, cam);
  }

  private drawHeroNow(ctx: Ctx, cam: number): { x: number; y: number } {
    let pose: HeroPose = this.poseAge <= this.poseLen ? this.pose : 'idle';
    let p = clamp(this.poseAge / this.poseLen);
    if (this.finale === 'won' && Math.abs(this.end - this.hero) < 0.2) pose = 'cheer';
    if (this.finale === 'lost') {
      pose = 'fright';
      p = 1;
    }
    const x = this.hero - cam + (this.finale === 'lost' ? Math.sin(this.t * 40) * 0.025 : 0);
    return drawHero(ctx, this.look, {
      x,
      y: FLOOR + 0.62,
      size: HERO,
      t: this.t,
      pose,
      p,
      stride: this.stride,
      light: this.lantern,
    });
  }

  private zzz(ctx: Ctx, x: number, y: number, n: number) {
    ctx.fillStyle = '#EDE8FF';
    ctx.textAlign = 'center';
    for (let k = 0; k < 3; k++) {
      const p = (this.t * 0.35 + k / 3 + fixed(n)) % 1;
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.9;
      ctx.font = `800 ${0.34 + p * 0.4}px 'Bricolage Grotesque', system-ui, sans-serif`;
      ctx.fillText('z', x + p * 0.9 + Math.sin(p * 7) * 0.12, y - p * 1.5);
    }
    ctx.globalAlpha = 1;
  }

  private drawSleeper(ctx: Ctx, g: Sleeper, n: number, cam: number, current: boolean, lights: LightSpot[]) {
    const x = g.x - cam;
    if (x < -3 || x > 60) return;
    const t = this.t + n * 1.7;
    const upset = current && this.woken < 1.25;
    const peeking = current && this.stirred < 1 && Math.abs(g.x - this.hero) < 3.2;
    const breath = Math.sin(t * 1.6) * 0.035;
    let y = g.y + (g.seat === 'pillow' ? Math.sin(t * 0.9) * 0.14 : Math.sin(t * 0.8) * 0.05);
    const jump = upset ? Math.sin(clamp(this.woken / 0.5) * Math.PI) : 0;
    y -= jump * 0.7;
    const sway = Math.sin(t * 0.8) * 0.06;

    if (g.seat === 'hammock') {
      // Ropes and the back of the cloth.
      ctx.strokeStyle = '#C9B48A';
      ctx.lineWidth = 0.06;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + s * 2.0, 0);
        ctx.lineTo(x + s * 1.45 + sway, g.y - 0.25);
        ctx.stroke();
      }
    }
    drawGhost(ctx, {
      x: x + sway,
      y,
      r: g.r,
      t,
      mood: upset ? 'shock' : peeking ? 'peek' : 'sleep',
      hat: 'nightcap',
      tint: g.tint,
      look: upset ? Math.sign(this.hero - g.x) : 0,
      stretch: 1 + breath + jump * 0.2,
      lean: g.seat === 'hammock' ? sway : 0.12 + Math.sin(t * 0.9) * 0.05,
    });
    if (g.seat === 'hammock') {
      ctx.fillStyle = tone(g.tint, -0.45);
      ctx.beginPath();
      ctx.moveTo(x - 1.45 + sway, g.y - 0.3);
      ctx.quadraticCurveTo(x + sway, g.y + 2.3, x + 1.45 + sway, g.y - 0.3);
      ctx.quadraticCurveTo(x + sway, g.y + 1.05, x - 1.45 + sway, g.y - 0.3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 0.07;
      ctx.setLineDash([0.14, 0.12]);
      ctx.beginPath();
      ctx.moveTo(x - 1.3 + sway, g.y - 0.12);
      ctx.quadraticCurveTo(x + sway, g.y + 1.3, x + 1.3 + sway, g.y - 0.12);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Asleep on a cloud of a pillow.
      ctx.fillStyle = tone(g.tint, 0.62);
      for (const [dx, q] of [
        [-0.75, 0.42],
        [0.75, 0.42],
        [-0.28, 0.5],
        [0.32, 0.52],
      ] as const) {
        ctx.beginPath();
        ctx.ellipse(x + sway + dx * g.r, y + g.r * 1.25, q * g.r * 1.1, q * g.r * 0.72, 0, 0, TAU);
        ctx.fill();
      }
    }
    if (!upset && !peeking) this.zzz(ctx, x + g.r * 0.9, y - g.r * 1.3, n);
    lights.push({ x, y, r: 1.9, strength: 0.34 });
  }

  /** A grumpy ghost in the way. */
  private drawBlocker(ctx: Ctx, s: Spot, i: number, cam: number, game: GhostGame, lights: LightSpot[]) {
    const t = this.t + i;
    const big = s.e.boss ? 1.85 : 1.15;
    const current = i === game.at && !this.finale;
    let x = s.at - cam;
    let y = FLOOR - 0.5 - big * 1.35 + Math.sin(t * 1.7) * 0.16;
    let mood: GhostMood = 'grump';
    let stretch = 1 + Math.sin(t * 2.1) * 0.025;
    let lean = Math.sin(t * 1.2) * 0.05;
    let alpha = 1;
    let r = big;
    if (s.doneAt !== null) {
      // Whoosh: off like a let-go balloon.
      const age = this.t - s.doneAt;
      if (age > 1.5) return;
      const p = age / 1.5;
      mood = 'shock';
      const q = Math.max(0, p - 0.16) / 0.84;
      x += Math.sin(q * 15) * (1 - q) * 1.5 + q * 5;
      y -= q * q * 6 + Math.sin(q * 11) * 0.8 * q;
      lean = q * 9;
      r *= 1 - q * 0.75;
      stretch = p < 0.16 ? 1.35 : 1.15;
      alpha = 1 - q * q;
    } else if (current) {
      const hitBack = this.struck < 0.5 ? Math.sin((this.struck / 0.5) * Math.PI) : 0;
      const closest = this.hero + 1.5 + big * 0.5 - cam;
      x = x + (closest - x) * this.near + hitBack * 0.7;
      if (this.struck < 0.7) mood = 'shock';
      else if (this.laughed < 0.9) mood = 'giggle';
      else if (this.flinched < 0.6) mood = 'awake';
      stretch += hitBack * 0.22 + (this.laughed < 0.9 ? Math.sin(this.t * 26) * 0.05 : 0);
      lean += hitBack * 0.2 - this.near * 0.1;
      // Shrinks a little with each boo.
      r *= 1 - 0.16 * (game.done / Math.max(1, s.e.count));
    }
    ctx.fillStyle = 'rgba(5, 3, 20, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x, FLOOR + 0.62, r * 0.9 * alpha, 0.13, 0, 0, TAU);
    ctx.fill();
    drawGhost(ctx, {
      x,
      y,
      r,
      t,
      mood,
      tint: s.e.boss ? '#FF9EB5' : '#C9A7FF',
      look: -1,
      stretch,
      lean,
      alpha,
      hat: s.e.boss && this.level.room === 'ballroom' ? 'crown' : 'none',
    });
    lights.push({ x, y, r: r * 2.4, strength: 0.6 * alpha });
  }

  /** A crying ghost who needs a lullaby. */
  private drawCrier(ctx: Ctx, s: Spot, i: number, cam: number, game: GhostGame, lights: LightSpot[]) {
    const t = this.t + i * 2;
    const done = s.doneAt !== null ? 1 : i === game.at ? game.done / s.e.count : 0;
    const mood: GhostMood =
      done >= 1
        ? 'sleep'
        : i === game.at && this.flinched < 0.8
          ? 'cry'
          : done === 0
            ? 'cry'
            : done < 0.6
              ? 'awake'
              : 'drowsy';
    const big = s.e.boss ? 1.75 : 1.25;
    const x = s.at - cam;
    const sob = mood === 'cry' ? Math.abs(Math.sin(t * 6)) * 0.07 : 0;
    const y = FLOOR - 0.9 - big * 1.3 + Math.sin(t * (1.6 - done)) * 0.13;
    ctx.fillStyle = 'rgba(5, 3, 20, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x, FLOOR + 0.5, big, 0.14, 0, 0, TAU);
    ctx.fill();
    drawGhost(ctx, {
      x,
      y,
      r: big,
      t,
      mood,
      tint: '#FFB3D1',
      hat: done >= 1 ? 'nightcap' : 'none',
      look: done >= 1 ? 0 : -0.6,
      stretch: 1 + sob + Math.sin(t * 1.5) * 0.02,
      lean: done * 0.14 + Math.sin(t * 1.1) * 0.05 * done,
      arms: mood === 'cry' ? 0.6 + sob * 4 : 0.1,
    });
    if (done >= 1) this.zzz(ctx, x + big * 0.9, y - big * 1.3, i);
    lights.push({ x, y, r: big * 2.2, strength: 0.55 });
  }

  /** The ghost at the end of a row of lamps, who can't bear the light. */
  private drawShade(ctx: Ctx, s: Spot, i: number, cam: number) {
    const lit = s.lamps.length / s.e.count;
    const age = s.doneAt === null ? 0 : this.t - s.doneAt;
    const alpha = s.doneAt === null ? 0.95 : 1 - age / 0.9;
    if (alpha <= 0) return;
    const t = this.t + i;
    drawGhost(ctx, {
      x: s.at - cam + age * 3,
      y: FLOOR - 1.9 + Math.sin(t * 1.7) * 0.15 - age * 2,
      r: 1.05,
      t,
      mood: s.doneAt !== null ? 'shock' : lit > 0.5 ? 'awake' : 'grump',
      tint: '#7C8CFF',
      look: -1,
      alpha,
      lean: lit * 0.22,
      arms: lit,
    });
  }

  private drawLamps(ctx: Ctx, s: Spot, cam: number, lights: LightSpot[]) {
    for (let k = 0; k < s.e.count; k++) {
      const x = this.lampX(s, k) - cam;
      if (x < -4 || x > 60) continue;
      const lit = s.lamps[k];
      // Each stand is taller than the last: a crescendo you can see.
      const h = 2.7 + k * 0.32;
      const y = FLOOR - h;
      ctx.strokeStyle = '#C98B3A';
      ctx.lineWidth = 0.11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, FLOOR + 0.1);
      ctx.lineTo(x, y);
      ctx.moveTo(x - 0.42, FLOOR + 0.14);
      ctx.quadraticCurveTo(x, FLOOR - 0.3, x + 0.42, FLOOR + 0.14);
      ctx.stroke();
      ctx.fillStyle = '#C98B3A';
      ctx.beginPath();
      ctx.ellipse(x, y, 0.36, 0.1, 0, 0, TAU);
      ctx.fill();
      // Glass bulb.
      ctx.fillStyle = lit === undefined ? 'rgba(200, 205, 240, 0.28)' : `rgba(255, 226, 140, ${0.35 + lit * 0.5})`;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 0.04;
      ctx.beginPath();
      ctx.moveTo(x - 0.2, y - 0.05);
      ctx.bezierCurveTo(x - 0.62, y - 0.55, x - 0.28, y - 1.0, x - 0.16, y - 1.2);
      ctx.lineTo(x + 0.16, y - 1.2);
      ctx.bezierCurveTo(x + 0.28, y - 1.0, x + 0.62, y - 0.55, x + 0.2, y - 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (lit !== undefined) {
        const f = (0.32 + lit * 0.62) * (1 + Math.sin(this.t * 12 + k) * 0.06);
        for (const [q, c] of [
          [1, '#FF9D2E'],
          [0.6, '#FFE9A8'],
        ] as const) {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.moveTo(x, y - 0.12 - f * q);
          ctx.quadraticCurveTo(x + 0.25 * f * q + 0.06, y - 0.2, x, y - 0.1);
          ctx.quadraticCurveTo(x - 0.25 * f * q - 0.06, y - 0.2, x, y - 0.12 - f * q);
          ctx.fill();
        }
        lights.push({ x, y: y - 0.5, r: 1.6 + lit * 3.4, strength: 0.5 + lit * 0.5 });
      } else lights.push({ x, y: y - 0.4, r: 1.1, strength: 0.25 });
    }
  }

  /** A heavy door across the corridor, with a knocker who listens. */
  private drawDoor(ctx: Ctx, s: Spot, cam: number, current: boolean) {
    const x = s.at - cam;
    const open = s.doneAt === null ? 0 : clamp((this.t - s.doneAt) / 0.7);
    const e = open * open * (3 - 2 * open);
    const h = 6.2;
    // Wall slab and arch the door sits in.
    ctx.fillStyle = tone(ROOMS[this.level.room].panel, -0.25);
    ctx.fillRect(x - 0.35, 0, 0.7, FLOOR - h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(x - 0.35, 0, 0.1, FLOOR - h);
    ctx.fillStyle = '#C98B3A';
    ctx.fillRect(x - 0.45, FLOOR - h - 0.05, 0.9, 0.22);

    // The door swings towards us as it opens.
    const width = 0.45 + e * 1.9;
    const drop = e * 0.9;
    const thump = current && this.struck < 0.25 ? Math.sin((this.struck / 0.25) * Math.PI) * 0.07 : 0;
    const l = x - 0.22 + thump;
    const quad = (x0: number, y0: number, x1: number, y1: number, c: string) => {
      const at = (px: number, py: number): [number, number] => [
        l + px * width,
        FLOOR + 0.3 - h * (1 - py) + (px * drop * (py - 0.35)) / 0.65,
      ];
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(...at(x0, y0));
      ctx.lineTo(...at(x1, y0));
      ctx.lineTo(...at(x1, y1));
      ctx.lineTo(...at(x0, y1));
      ctx.closePath();
      ctx.fill();
    };
    quad(0, 0.01, 1, 1, '#8A5240');
    quad(0, 0.01, 0.16, 1, '#6B3D36');
    if (e > 0.1) {
      for (const [a, b] of [
        [0.08, 0.45],
        [0.53, 0.92],
      ] as const) {
        quad(0.26, a, 0.86, b, '#6B3D36');
        quad(0.32, a + 0.02, 0.8, b - 0.02, '#9A6049');
      }
      ctx.globalAlpha = 1;
    } else {
      for (const y of [0.12, 0.5, 0.86]) quad(0, y, 1, y + 0.04, '#3B3355');
    }
    // The knocker: a round brass face with a ring in its teeth.
    if (e < 0.5) {
      const ky = FLOOR - 3.2;
      const kx = x - 0.42 + thump;
      const asleep = !current;
      const cross = current && this.flinched < 0.9;
      ctx.globalAlpha = 1 - e * 2;
      ctx.fillStyle = '#B97A2E';
      ctx.beginPath();
      ctx.arc(kx, ky, 0.52, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#E8B45A';
      ctx.beginPath();
      ctx.arc(kx - 0.04, ky - 0.04, 0.44, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle = '#3A2413';
      ctx.lineWidth = 0.055;
      for (const q of [-0.18, 0.12]) {
        ctx.beginPath();
        if (asleep) ctx.arc(kx + q, ky - 0.12, 0.08, 0.2, Math.PI - 0.2);
        else ctx.arc(kx + q, ky - 0.1, 0.06, 0, TAU);
        if (asleep) ctx.stroke();
        else ctx.fill();
        if (cross) {
          ctx.beginPath();
          ctx.moveTo(kx + q - 0.09, ky - (q < 0 ? 0.3 : 0.2));
          ctx.lineTo(kx + q + 0.09, ky - (q < 0 ? 0.2 : 0.3));
          ctx.stroke();
        }
      }
      ctx.strokeStyle = '#8F5A1C';
      ctx.lineWidth = 0.1;
      ctx.beginPath();
      const swing = thump * 4;
      ctx.ellipse(kx - 0.04 - swing, ky + 0.36, 0.23, 0.3, swing, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  /** The way out, with a little friend waiting beside it. */
  private drawExit(ctx: Ctx, cam: number, lights: LightSpot[]) {
    const x = this.end + 3.1 - cam;
    if (x < -4 || x > 70) return;
    const won = this.finale === 'won' ? clamp(this.finaleAge / 0.8) : 0;
    // A round-topped door full of warm light.
    const arch = (grow: number) => {
      ctx.beginPath();
      ctx.moveTo(x - 1.25 - grow, FLOOR + 0.05);
      ctx.lineTo(x - 1.25 - grow, FLOOR - 4);
      ctx.arc(x, FLOOR - 4, 1.25 + grow, Math.PI, 0);
      ctx.lineTo(x + 1.25 + grow, FLOOR + 0.05);
      ctx.closePath();
    };
    arch(0.28);
    ctx.fillStyle = '#50303A';
    ctx.fill();
    arch(0);
    const g = ctx.createLinearGradient(0, FLOOR - 5.2, 0, FLOOR);
    g.addColorStop(0, '#FFF0B8');
    g.addColorStop(1, '#FF9D4E');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 240, 190, 0.28)';
    ctx.beginPath();
    ctx.moveTo(x - 1.25, FLOOR);
    ctx.lineTo(x + 1.25, FLOOR);
    ctx.lineTo(x + 2.2, FLOOR + 1.65);
    ctx.lineTo(x - 2.2, FLOOR + 1.65);
    ctx.fill();
    lights.push({ x, y: FLOOR - 2.6, r: 4.6, strength: 0.95 });
    const hop = won ? Math.abs(Math.sin(this.t * 5.5)) * 0.45 : 0;
    drawGhost(ctx, {
      x: x - 0.9 - won * 0.35,
      y: FLOOR - 1.35 - hop + Math.sin(this.t * 1.9) * 0.08,
      r: 0.92,
      t: this.t,
      mood: won ? 'giggle' : 'happy',
      hat: this.level.friend.hat,
      tint: '#A8F0D0',
      look: -0.8,
      arms: won ? 1 : 0.2,
      stretch: 1 + hop * 0.12,
    });
  }

  /** Night over everything, with holes where there is light. */
  private drawLight(ctx: Ctx, w: number, lamp: { x: number; y: number }, lights: LightSpot[]) {
    const q = 9; // pixels per unit: soft edges don't need more
    const dw = Math.ceil(w * q);
    const dh = 10 * q;
    if (this.dark.width !== dw || this.dark.height !== dh) {
      this.dark.width = dw;
      this.dark.height = dh;
    }
    const d = this.dark.getContext('2d')!;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = 'copy';
    const lost = this.finale === 'lost' ? clamp(this.finaleAge / 0.7) : 0;
    const flash = this.calm ? 0 : this.lightning * 0.35;
    const won = this.finale === 'won' ? clamp(this.finaleAge) * 0.3 : 0;
    const night = clamp(0.64 - this.pulse * 0.28 - flash - won + lost * 0.24);
    d.fillStyle = `rgba(10, 5, 38, ${night})`;
    d.fillRect(0, 0, dw, dh);
    d.setTransform(q, 0, 0, q, 0, 0);
    d.globalCompositeOperation = 'destination-out';
    const hole = (x: number, y: number, r: number, a: number) => {
      const g = d.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0, 0, 0, ${clamp(a)})`);
      g.addColorStop(0.45, `rgba(0, 0, 0, ${clamp(a * 0.72)})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      d.fillStyle = g;
      d.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const flicker = 1 + Math.sin(this.t * 11) * 0.012 + Math.sin(this.t * 17.3) * 0.012;
    const reach = (2.2 + 4.2 * this.lantern + this.pulse * 3) * flicker;
    hole(lamp.x, lamp.y, reach, 0.35 + 0.65 * this.lantern);
    for (const l of lights) hole(l.x, l.y, l.r, l.strength * (1 - lost * 0.75));
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.dark, 0, 0, dw / q, 10);

    // Warm glow on top.
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const warm = (x: number, y: number, r: number, a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255, 176, 84, ${a})`);
      g.addColorStop(0.35, `rgba(255, 130, 70, ${a * 0.4})`);
      g.addColorStop(1, 'rgba(255, 110, 60, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    warm(lamp.x, lamp.y, reach * 0.75, 0.5 * this.lantern + this.pulse * 0.2);
    for (const s of this.spots)
      s.lamps.forEach((l, k) =>
        warm(this.lampX(s, k) - this.cam, FLOOR - 3.3 - k * 0.32, 1.2 + l * 2.2, 0.18 + l * 0.3),
      );
    ctx.restore();

    if (lost > 0) this.drawEyes(ctx, w, lost);

    // Edges fall into shadow.
    const v = ctx.createRadialGradient(w / 2, 5.4, Math.min(w, 12) * 0.35, w / 2, 5.4, Math.max(w * 0.62, 8));
    v.addColorStop(0, 'rgba(6, 2, 24, 0)');
    v.addColorStop(1, 'rgba(6, 2, 24, 0.55)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, 10);
  }

  /** Lights out: friendly pairs of eyes in the dark. */
  private drawEyes(ctx: Ctx, w: number, a: number) {
    const n = Math.round(w / 2.4);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * w + (fixed(i) - 0.5);
      const y = 1.6 + fixed(i + 20) * 4;
      const r = 0.15 + fixed(i + 7) * 0.1;
      const blink = Math.sin(this.t * 1.4 + i * 1.9) > 0.9;
      const show = clamp(this.finaleAge * 1.5 - fixed(i + 3) * 1.2) * a;
      ctx.globalAlpha = show;
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#FFF4C8';
        ctx.beginPath();
        ctx.ellipse(x + s * r * 1.3, y, r, blink ? 0.02 : r * 1.2, 0, 0, TAU);
        ctx.fill();
        if (blink) continue;
        ctx.fillStyle = '#1B1433';
        ctx.beginPath();
        ctx.arc(
          x + s * r * 1.3 + clamp((this.hero - this.cam - x) / 6, -1, 1) * r * 0.35,
          y + r * 0.3,
          r * 0.5,
          0,
          TAU,
        );
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Dust in the lantern light, and mist along the floor. */
  private drawMotes(ctx: Ctx, w: number, cam: number, lamp: { x: number; y: number }) {
    for (let i = 0; i < 34; i++) {
      const x = (((fixed(i) * 40 + this.t * (0.1 + fixed(i + 50) * 0.15) - cam) % w) + w) % w;
      const y = 1.5 + ((fixed(i + 90) * 8 + this.t * 0.09 * (fixed(i + 30) - 0.3)) % 6.6);
      const d = Math.hypot(x - lamp.x, y - lamp.y);
      const a = clamp(1 - d / 5.5) * (0.35 + 0.4 * Math.sin(this.t * 1.3 + i));
      if (a <= 0.02) continue;
      ctx.fillStyle = `rgba(255, 236, 190, ${a})`;
      ctx.beginPath();
      ctx.arc(x, y, 0.035 + fixed(i + 12) * 0.03, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 5; i++) {
      const span = w + 12;
      const x = (((((i * span) / 5 + this.t * (0.22 + i * 0.05) - cam * 1.12) % span) + span) % span) - 6;
      ctx.save();
      ctx.translate(x, 9.35 + Math.sin(this.t * 0.5 + i) * 0.1);
      ctx.scale(1, 0.17);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 5.2);
      g.addColorStop(0, 'rgba(186, 178, 240, 0.24)');
      g.addColorStop(1, 'rgba(186, 178, 240, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(-5.2, -5.2, 10.4, 10.4);
      ctx.restore();
    }
  }

  private drawEffects(ctx: Ctx, cam: number) {
    for (const e of this.effects) {
      const p = e.age / e.life;
      const x = e.x - cam;
      ctx.save();
      ctx.translate(x, e.y);
      if (e.kind === 'ring') {
        ctx.globalAlpha = (1 - p) * 0.75;
        ctx.strokeStyle = e.colour;
        ctx.lineWidth = 0.05 + (1 - p) * 0.05 * e.size;
        ctx.beginPath();
        ctx.arc(0, 0, 0.5 + e.size * (1 - (1 - p) ** 2), 0, TAU);
        ctx.stroke();
      } else if (e.kind === 'puff') {
        ctx.globalAlpha = (1 - p) * 0.55;
        ctx.fillStyle = e.colour;
        ctx.beginPath();
        ctx.arc(0, 0, e.size * (0.6 + p * 1.5), 0, TAU);
        ctx.fill();
      } else if (e.kind === 'word') {
        // Pops up, wobbles, fades.
        const pop = p < 0.18 ? 0.4 + (p / 0.18) * 0.75 : 1.15 - Math.min(0.15, (p - 0.18) * 1.2);
        ctx.globalAlpha = p > 0.65 ? 1 - (p - 0.65) / 0.35 : 1;
        ctx.rotate((e.spin ?? 0) * 0.5);
        ctx.scale(pop, pop);
        ctx.font = `800 ${e.size}px 'Bricolage Grotesque', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 0.1 + e.size * 0.16;
        ctx.strokeStyle = '#1D1040';
        ctx.strokeText(e.text!, 0, 0);
        ctx.fillStyle = e.colour;
        ctx.fillText(e.text!, 0, 0);
      } else {
        ctx.globalAlpha = 1 - p * p;
        ctx.rotate((e.spin ?? 0) * e.age * (e.shape === 'star' ? 1 : 0.15));
        ctx.fillStyle = ctx.strokeStyle = e.colour;
        bit(ctx, e.shape ?? 'dot', e.size);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}

function bit(ctx: Ctx, shape: NonNullable<Effect['shape']>, s: number) {
  ctx.beginPath();
  if (shape === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU - Math.PI / 2;
      const r = i % 2 ? s * 0.45 : s;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (shape === 'heart') {
    ctx.moveTo(0, s * 0.9);
    ctx.bezierCurveTo(-s * 1.5, -s * 0.2, -s * 0.7, -s * 1.2, 0, -s * 0.4);
    ctx.bezierCurveTo(s * 0.7, -s * 1.2, s * 1.5, -s * 0.2, 0, s * 0.9);
    ctx.fill();
  } else if (shape === 'note') {
    ctx.ellipse(-s * 0.2, s * 0.6, s * 0.5, s * 0.36, -0.4, 0, TAU);
    ctx.fill();
    ctx.lineWidth = s * 0.17;
    ctx.beginPath();
    ctx.moveTo(s * 0.22, s * 0.5);
    ctx.lineTo(s * 0.22, -s * 1.1);
    ctx.quadraticCurveTo(s * 0.35, -s * 0.6, s * 0.8, -s * 0.45);
    ctx.stroke();
  } else {
    ctx.arc(0, 0, s, 0, TAU);
    ctx.fill();
  }
}
