/**
 * The stage: lays a level out as one long corridor, moves everybody about in
 * answer to the player's notes, and lights it all by torch. The rules live in
 * music/ghosthouse.ts; this only shows them. Units: the stage is 10 tall.
 */
import type { Encounter, GhostGame, GhostLevel, GhostResult } from '../../music/ghosthouse';
import { drawGhost, tone, type GhostMood } from './ghost';
import { drawHero, type HeroLook, type HeroPose } from './hero';
import { ROOMS, drawEye, drawForeground, drawProps, drawScrawls, drawWalls, fixed, type LightSpot } from './house';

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

const TINTS = ['#6FD6B8', '#7FA8D9', '#A98BE0', '#8FC46A', '#C9C2A0'];
/** What ghosts are made of. */
const SLIME = '#9BFF5A';
/** What the player yells, and what the ghosts think of a feeble try. */
const YELLS = ['BACK OFF!', 'NOPE!', 'GET OUT!', 'MOVE!', 'NOT TODAY!'];
const JEERS = ['cute.', 'was that a sneeze?', 'aww.', 'wow. scary.', 'is it on?'];

interface Sleeper {
  x: number;
  y: number;
  r: number;
  /** Upside down from the ceiling, or in a coffin on chains. */
  seat: 'bat' | 'coffin';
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
  /** A splat is on the glass: its x is a share of the screen's width. */
  kind: 'word' | 'ring' | 'bit' | 'puff' | 'splat';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  colour: string;
  text?: string;
  shape?: 'star' | 'note' | 'blob';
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
  private torch = 1;
  /** A face in yours: how long ago, and whose. */
  private lungeAge = 9;
  private lunge: { tint: string; eyes: 1 | 2 | 3; eye: boolean } = { tint: '#6FD6B8', eyes: 2, eye: false };
  private behind = 0;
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
    /** Faces that jump at the screen. */
    public scares = true,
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
                : e.ask === 'still'
                  ? 3.4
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
            seat: fixed(q + 9) > 0.45 ? 'bat' : 'coffin',
            tint: TINTS[q % TINTS.length]!,
          });
        }
      }
      if (e.ask === 'loud') spot.at = x + (e.boss ? 5 : 3.9);
      if (e.ask === 'medium') spot.at = x + 1.75;
      if (e.ask === 'still') spot.at = x + 1.7;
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
        life: (shape === 'blob' ? 1.3 : 0.7) + Math.random() * 0.7,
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
          if (r.sharp && r.index % 4 === 3) this.word('silent', hx + 1.5, FLOOR + 0.3, 0.42, TOUCH_COLOURS.soft, 0.8);
          break;
        case 'loud': {
          this.setPose('boo', 0.6);
          this.struck = 0;
          this.shake = 0.12 + r.level * 0.16;
          this.word(
            r.passed && r.encounter.boss ? 'AND STAY OUT!' : YELLS[this.steps % YELLS.length]!,
            hx + 2.6,
            top - 0.8,
            0.75 + r.level * 0.5,
            TOUCH_COLOURS.loud,
            1,
          );
          this.burst(s.at, FLOOR - 2.8, 10, 'blob', [SLIME, '#5FBF3A', '#D6FFB0'], 5, 0.2);
          if (r.passed) this.explode(s.at, !!r.encounter.boss);
          break;
        }
        case 'medium':
          this.setPose('knock', 0.32);
          this.struck = 0;
          this.word('KNOCK', s.at - 0.5, FLOOR - 4.6 - r.index * 0.25, 0.62, TOUCH_COLOURS.medium);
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
          this.burst(s.at - 0.6, FLOOR - 3.4, 3, 'note', ['#7FA8D9', '#A98BE0'], 1.2, 0.3);
          break;
      }
      if (r.passed) this.passed(s);
    } else {
      switch (r.ask) {
        case 'soft':
          if (!r.batteryLost) {
            this.stirred = 0;
            this.word('…who’s there?', this.nearestSleeper(s), FLOOR - 5.6, 0.5, '#E8F5E4');
          }
          break;
        case 'loud':
          if (r.verdict === 'miss') {
            this.laughed = 0;
            this.word(JEERS[this.steps % JEERS.length]!, s.at - 0.8, FLOOR - 5.2, 0.55, '#E8F5E4', 1.3);
          } else this.flinched = 0;
          break;
        case 'medium':
          this.word(
            r.fix === 'louder' ? '…what?' : 'RUDE!',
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
      if (r.batteryLost) this.fright(this.culprit(s));
    }
  }

  /** The tune's wrong key: only a creaky floorboard. */
  wrongKey(): void {
    this.word('creak', this.hero + 0.3, FLOOR - 0.4, 0.42, '#C9B8E8', 0.7);
    this.shake = Math.max(this.shake, 0.03);
  }

  /** Got you: from the front, or from behind. */
  caught(from: 'front' | 'behind', at: number): void {
    this.fright(from === 'behind' ? { tint: '#5A4A78', eyes: 2 } : this.culprit(this.spots[at]));
  }

  /** The eye closed again. */
  survived(at: number): void {
    const s = this.spots[at];
    if (s) s.doneAt = this.t;
    this.word('…it’s gone', this.hero + 1.4, FLOOR - 4.2, 0.5, '#E8F5E4', 1.2);
  }

  /** Whose face it is when something goes wrong. */
  private culprit(s: Spot | undefined): Partial<Stage['lunge']> {
    if (!s) return {};
    if (s.e.ask === 'still') return { eye: true };
    if (s.e.ask === 'loud') return { tint: blockerTint(s.e), eyes: blockerEyes(s.e, this.spots.indexOf(s)) };
    if (s.e.ask === 'soft')
      return {
        tint: s.sleepers.reduce((a, g) => (Math.abs(g.x - this.hero) < Math.abs(a.x - this.hero) ? g : a)).tint,
      };
    return { tint: '#A98BE0' };
  }

  private fright(who: Partial<Stage['lunge']>) {
    this.woken = 0;
    this.setPose('fright', 1.1);
    this.puff(this.hero + 1, FLOOR - 1.4, 9);
    this.shake = 0.3;
    this.lunge = { tint: '#6FD6B8', eyes: 2, eye: false, ...who };
    if (this.scares) this.lungeAge = 0;
    else this.word('GOT YOU', this.hero + 1.6, FLOOR - 4.8, 1.1, '#FFFFFF', 1.1);
  }

  /** A ghost blown to slime, some of it over the glass. */
  private explode(x: number, big: boolean) {
    this.burst(x, FLOOR - 2.8, big ? 46 : 26, 'blob', [SLIME, '#5FBF3A', '#D6FFB0'], big ? 9 : 7, big ? 0.34 : 0.26);
    this.puff(x, FLOOR - 2.6, big ? 14 : 8, '#4F7A3A');
    const n = big ? 7 : 3;
    for (let i = 0; i < n; i++)
      this.effects.push({
        kind: 'splat',
        x: 0.12 + ((i + Math.random()) / n) * 0.76,
        y: 1 + Math.random() * 4.6,
        vx: 0,
        vy: 0,
        age: -Math.random() * 0.12,
        life: 2.4 + Math.random(),
        size: (big ? 0.75 : 0.5) * (0.6 + Math.random() * 0.7),
        colour: SLIME,
        spin: Math.random() * TAU,
      });
  }

  private passed(s: Spot) {
    s.doneAt = this.t;
    if (s.e.ask === 'medium') this.puff(s.at, FLOOR - 0.4, 6, '#E8DCC8');
    if (s.e.ask === 'grow') this.pulse = 1;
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

    for (const k of ['poseAge', 'woken', 'stirred', 'laughed', 'flinched', 'struck', 'finaleAge', 'lungeAge'] as const)
      this[k] += dt;
    this.pulse = ease(this.pulse, 0, dt, 3.2);
    this.shake = ease(this.shake, 0, dt, 7);
    this.torch = ease(this.torch, this.finale === 'lost' ? 0 : 0.3 + 0.7 * (game.batteries / 4), dt, 4);
    this.behind = ease(this.behind, this.finale ? 0 : game.behind, dt, game.behind < this.behind ? 9 : 5);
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
        'star',
        ['#FFD166', '#FF6B8B', '#7FE3D4', SLIME],
        2.4,
        0.24,
      );

    for (const e of this.effects) {
      e.age += dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      // Slime lands on the floor and stays there.
      if (e.shape === 'blob' && e.y > FLOOR + 0.6 + (e.size - 0.2)) {
        e.vx = 0;
        e.vy = 0;
        e.y = FLOOR + 0.6 + (e.size - 0.2);
      }
      if (e.kind === 'bit') e.vy += (e.shape === 'star' ? 5 : e.shape === 'blob' ? 13 : -0.6) * dt;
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
    drawScrawls(ctx, cam, w, FLOOR);
    const lights: LightSpot[] = drawProps(ctx, room, {
      cam,
      w,
      floorY: FLOOR,
      t,
      heroX: this.hero,
      flash: this.lightning,
      keepClear: this.spots
        .filter((s) => s.e.ask === 'medium' || s.e.ask === 'grow' || s.e.ask === 'still')
        .map((s) =>
          s.e.ask === 'still'
            ? { from: s.at - 1.2, to: s.at + 1.2 }
            : s.e.ask === 'medium'
              ? { from: s.at - 0.6, to: s.at + 1.6 }
              : { from: s.x0 + 1, to: s.x1 - 1 },
        )
        .concat({ from: this.end + 1, to: this.end + 4 }),
    });

    const seen = this.spots.map((s, i) => ({ s, i })).filter(({ s }) => s.x1 > cam - 3 && s.x0 < cam + w + 3);
    for (const { s, i } of seen) if (s.e.ask === 'still') this.drawWatcher(ctx, s, cam, game, i === game.at, lights);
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
    this.drawBehind(ctx, cam);
    this.drawEffects(ctx, cam, w);
    this.drawLunge(ctx, w);
  }

  private drawHeroNow(ctx: Ctx, cam: number): { x: number; y: number; angle: number } {
    let pose: HeroPose = this.poseAge <= this.poseLen ? this.pose : 'idle';
    let p = clamp(this.poseAge / this.poseLen);
    if (this.finale === 'won' && Math.abs(this.end - this.hero) < 0.2) pose = 'cheer';
    if (this.finale === 'lost') {
      pose = 'fright';
      p = 1;
    }
    const x = this.hero - cam + (this.finale === 'lost' ? Math.sin(this.t * 40) * 0.025 : 0);
    if (this.finale === 'lost' && this.finaleAge > 1.1) {
      // One of them now. Kept the hat.
      drawGhost(ctx, {
        x,
        y: FLOOR - 1.6 + Math.sin(this.t * 2) * 0.15 - clamp(this.finaleAge - 1.1) * 0.6,
        r: 0.95,
        t: this.t,
        mood: this.finaleAge < 1.7 ? 'shock' : 'happy',
        hat: 'beanie',
        tint: this.look.colour,
        alpha: clamp((this.finaleAge - 1.1) * 2),
      });
      return { x, y: FLOOR - 1.4, angle: 0 };
    }
    return drawHero(ctx, this.look, {
      x,
      y: FLOOR + 0.62,
      size: HERO,
      t: this.t,
      pose,
      p,
      stride: this.stride,
      light: this.torch,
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
    const peeking = current && this.stirred < 1.4 && Math.abs(g.x - this.hero) < 3.2;
    const breath = Math.sin(t * 1.6) * 0.03;
    const jump = upset ? Math.sin(clamp(this.woken / 0.5) * Math.PI) : 0;
    const sway = Math.sin(t * 0.8) * 0.06;
    const mood: GhostMood = upset ? 'shock' : peeking ? 'peek' : 'sleep';
    const base = { r: g.r, t, mood, tint: g.tint, look: peeking ? Math.sign(this.hero - g.x) * 0.6 : 0 };

    if (g.seat === 'bat') {
      // Hanging by whatever it has instead of feet.
      const y = g.y + 0.5 + jump * 0.4;
      ctx.strokeStyle = tone(g.tint, -0.6);
      ctx.lineWidth = 0.09;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + s * 0.18, 0);
        ctx.quadraticCurveTo(x + s * 0.3 + sway, y * 0.4, x + s * 0.3 + sway, y - g.r * 1.1);
        ctx.stroke();
      }
      drawGhost(ctx, {
        ...base,
        x: x + sway,
        y,
        stretch: 1.12 + breath + jump * 0.25,
        lean: Math.PI + sway * 1.4,
        arms: upset ? 1 : 0.02,
      });
      if (!upset && !peeking) this.zzz(ctx, x + g.r * 1.1, y + 0.2, n);
      lights.push({ x, y, r: 1.7, strength: 0.3 });
      return;
    }
    const y = g.y + Math.sin(t * 0.9) * 0.06 - jump * 0.3;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(sway * 0.8);
    // Chains.
    ctx.strokeStyle = '#5C6070';
    ctx.lineWidth = 0.08;
    ctx.setLineDash([0.16, 0.1]);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 0.7, -g.r * 1.55);
      ctx.lineTo(s * 1.0, -y - 0.6);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const box = (k: number, colour: string) => {
      const q = g.r * k;
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(-0.62 * q, -1.62 * q);
      ctx.lineTo(0.62 * q, -1.62 * q);
      ctx.lineTo(1.12 * q, -0.72 * q);
      ctx.lineTo(0.66 * q, 1.95 * q);
      ctx.lineTo(-0.66 * q, 1.95 * q);
      ctx.lineTo(-1.12 * q, -0.72 * q);
      ctx.closePath();
      ctx.fill();
    };
    box(1.18, '#2B1A20');
    box(1.1, '#5A3A34');
    box(0.95, '#12090F');
    ctx.restore();
    drawGhost(ctx, { ...base, x, y: y + 0.1, r: g.r * 0.82, stretch: 1.02 + breath + jump * 0.2, lean: sway * 0.8 });
    if (!upset && !peeking) this.zzz(ctx, x + g.r * 0.9, y - g.r * 1.2, n);
    lights.push({ x, y, r: 1.7, strength: 0.3 });
  }

  /** The wall opens an eye. */
  private drawWatcher(ctx: Ctx, s: Spot, cam: number, game: GhostGame, current: boolean, lights: LightSpot[]) {
    const x = s.at - cam;
    const y = 3.4;
    const age = s.doneAt === null ? 0 : this.t - s.doneAt;
    const awake = current && !this.finale && s.doneAt === null;
    // Opens as you walk up, and can't quite keep it up at the end.
    const near = clamp(1 - (s.x0 - this.hero) / 1.2);
    const open = s.doneAt !== null ? clamp(1 - age * 2.4) : awake ? near * (game.held > 0.85 ? 0.75 : 1) : 0;
    const caught = awake && this.woken < 1.2;
    const scan = caught ? 0 : Math.sin(this.t * 1.7) * 0.75 + Math.sin(this.t * 4.3) * 0.15;
    drawEye(ctx, x, y, 1.75, open, scan, caught, this.t);
    if (open > 0.05) lights.push({ x, y, r: 3.4 * open, strength: 0.9 * open });
  }

  /** Something in the way. */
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
      // Swells, then bursts.
      const age = this.t - s.doneAt;
      if (age > 0.2) return;
      mood = 'shock';
      r *= 1 + (age / 0.2) * 0.45;
      alpha = 1 - (age / 0.2) ** 3;
    } else if (current) {
      const hitBack = this.struck < 0.5 ? Math.sin((this.struck / 0.5) * Math.PI) : 0;
      const closest = this.hero + 1.5 + big * 0.5 - cam;
      x = x + (closest - x) * this.near + hitBack * 0.7;
      if (this.struck < 0.7) mood = 'shock';
      else if (this.laughed < 0.9) mood = 'giggle';
      else if (this.flinched < 0.6) mood = 'awake';
      // Closing in: it swells and starts to shake.
      r *= 1 + this.near * 0.22;
      x += Math.sin(this.t * 38) * 0.05 * Math.max(0, this.near - 0.5);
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
      tint: blockerTint(s.e),
      eyes: blockerEyes(s.e, i),
      horns: s.e.boss || i % 2 === 0,
      look: -1,
      stretch,
      lean,
      alpha,
      hat: s.e.boss && this.level.room === 'ballroom' ? 'crown' : 'none',
    });
    lights.push({ x, y, r: r * 2.4, strength: 0.6 * alpha });
  }

  /** The one who won't stop screaming. */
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
      tint: '#C7A3B8',
      hat: this.level.room === 'nursery' ? 'doll' : 'none',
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
      tint: '#5F6BA8',
      eyes: 1,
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

  /** A heavy door across the corridor, with a knocker that listens. */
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
      const cross = !asleep;
      const furious = current && this.flinched < 0.9;
      ctx.globalAlpha = 1 - e * 2;
      ctx.fillStyle = '#B97A2E';
      ctx.beginPath();
      ctx.arc(kx, ky, 0.52, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#E8B45A';
      ctx.beginPath();
      ctx.arc(kx - 0.04, ky - 0.04, 0.44, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle = furious ? '#C4201A' : '#3A2413';
      ctx.lineWidth = 0.055;
      for (const q of [-0.18, 0.12]) {
        ctx.beginPath();
        if (asleep) ctx.arc(kx + q, ky - 0.12, 0.08, 0.2, Math.PI - 0.2);
        else ctx.arc(kx + q, ky - 0.1, furious ? 0.09 : 0.06, 0, TAU);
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

  /** The way out, with the resident of the house beside it. */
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
    g.addColorStop(0, '#DCEBFF');
    g.addColorStop(1, '#6F8FC4');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = 'rgba(190, 215, 255, 0.24)';
    ctx.beginPath();
    ctx.moveTo(x - 1.25, FLOOR);
    ctx.lineTo(x + 1.25, FLOOR);
    ctx.lineTo(x + 2.2, FLOOR + 1.65);
    ctx.lineTo(x - 2.2, FLOOR + 1.65);
    ctx.fill();
    ctx.fillStyle = '#0E2417';
    ctx.beginPath();
    ctx.roundRect(x - 0.95, FLOOR - 6.75, 1.9, 0.85, 0.12);
    ctx.fill();
    ctx.globalAlpha = Math.sin(this.t * 31) * Math.sin(this.t * 2.3) > 0.72 ? 0.35 : 1;
    ctx.fillStyle = '#5DFF9B';
    ctx.font = "800 0.6px 'Bricolage Grotesque', system-ui, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', x, FLOOR - 6.3);
    ctx.globalAlpha = 1;
    lights.push({ x, y: FLOOR - 6.3, r: 1.8, strength: 0.8 });
    lights.push({ x, y: FLOOR - 2.6, r: 4.6, strength: 0.95 });
    const hop = won ? Math.abs(Math.sin(this.t * 5.5)) * 0.45 : 0;
    drawGhost(ctx, {
      x: x - 0.9 - won * 0.35,
      y: FLOOR - 1.35 - hop + Math.sin(this.t * 1.9) * 0.08,
      r: 0.92,
      t: this.t,
      mood: 'happy',
      hat: this.level.resident.hat,
      tint: this.level.resident.tint,
      look: -0.8,
      arms: won ? 1 : 0.2,
      stretch: 1 + hop * 0.12,
    });
  }

  /** Night over everything, with holes where there is light. */
  private drawLight(ctx: Ctx, w: number, lamp: { x: number; y: number; angle: number }, lights: LightSpot[]) {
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
    const night = clamp(0.74 - this.pulse * 0.3 - flash - won + lost * 0.14);
    d.fillStyle = `rgba(4, 5, 16, ${night})`;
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
    // A torch beam: a narrow bright cone inside a wide dim one. Low batteries make it stutter.
    const weak = 1 - this.torch;
    const stutter = Math.sin(this.t * 23) * Math.sin(this.t * 3.1 + 1) > 0.93 - weak * 0.45 ? 0.45 : 1;
    const power = this.torch * stutter;
    const reach = 6.5 + 4.5 * this.torch + this.pulse * 3;
    const beam = (c: Ctx, wide: number, colour: (a: number) => string, a: number, len: number) => {
      c.save();
      c.translate(lamp.x, lamp.y);
      c.rotate(lamp.angle);
      const g = c.createRadialGradient(0, 0, 0.1, 0, 0, len);
      g.addColorStop(0, colour(a));
      g.addColorStop(0.55, colour(a * 0.7));
      g.addColorStop(1, colour(0));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, -0.12);
      c.arc(0, 0, len, -wide, wide);
      c.lineTo(0, 0.12);
      c.fill();
      c.restore();
    };
    for (const [wide, a] of [
      [0.62, 0.22],
      [0.52, 0.25],
      [0.42, 0.35],
      [0.32, 0.45],
    ] as const)
      beam(d, wide, (k) => `rgba(0, 0, 0, ${clamp(k)})`, a * power + 0.02, reach);
    hole(lamp.x - 0.8, lamp.y, 2.9, 0.3 + 0.4 * power);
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
    beam(ctx, 0.4, (k) => `rgba(214, 232, 200, ${k})`, 0.2 * power, reach);
    beam(ctx, 0.28, (k) => `rgba(255, 250, 220, ${k})`, 0.16 * power, reach);
    if (this.pulse > 0.03) warm(lamp.x, lamp.y, 6, this.pulse * 0.25);
    for (const s of this.spots)
      s.lamps.forEach((l, k) =>
        warm(this.lampX(s, k) - this.cam, FLOOR - 3.3 - k * 0.32, 1.2 + l * 2.2, 0.18 + l * 0.3),
      );
    ctx.restore();

    if (lost > 0) this.drawEyes(ctx, w, lost);

    // Edges fall into shadow.
    const v = ctx.createRadialGradient(w / 2, 5.4, Math.min(w, 12) * 0.35, w / 2, 5.4, Math.max(w * 0.62, 8));
    v.addColorStop(0, 'rgba(2, 2, 10, 0)');
    v.addColorStop(1, 'rgba(2, 2, 10, 0.72)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, 10);
  }

  /** Lights out: they were there the whole time. */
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
        ctx.fillStyle = i % 3 ? '#FF4B3A' : '#C8FF6B';
        ctx.beginPath();
        ctx.ellipse(x + s * r * 1.3, y, r, blink ? 0.02 : r * 1.2, 0, 0, TAU);
        ctx.fill();
        if (blink) continue;
        ctx.fillStyle = '#06040E';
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
      ctx.fillStyle = `rgba(226, 236, 214, ${a})`;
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
      g.addColorStop(0, 'rgba(140, 180, 170, 0.26)');
      g.addColorStop(1, 'rgba(140, 180, 170, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(-5.2, -5.2, 10.4, 10.4);
      ctx.restore();
    }
  }

  /** Long hands reaching in from behind when you hang about. */
  private drawBehind(ctx: Ctx, cam: number) {
    const b = clamp((this.behind - 0.25) / 0.75);
    if (b <= 0.01) return;
    const tip = this.hero - cam - 5.2 + b * 4.4;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // It fills the dark behind it.
    const g = ctx.createLinearGradient(tip - 4, 0, tip + 0.4, 0);
    g.addColorStop(0, `rgba(3, 2, 8, ${0.9 * clamp(b * 2)})`);
    g.addColorStop(1, 'rgba(3, 2, 8, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-4, 0, tip + 4.4, 10);
    for (const [y, k] of [
      [FLOOR - 4.2, 0],
      [FLOOR - 0.9, 2.1],
    ] as const) {
      const x = tip + Math.sin(this.t * 1.9 + k) * 0.2;
      const claw = (width: number, colour: string) => {
        ctx.strokeStyle = colour;
        ctx.lineWidth = width * 1.6;
        ctx.beginPath();
        ctx.moveTo(x - 6, y - 0.8 + k * 0.3);
        ctx.quadraticCurveTo(x - 2.6, y + 0.7, x - 0.5, y);
        ctx.stroke();
        ctx.lineWidth = width;
        for (let f = 0; f < 4; f++) {
          const a = -0.55 + f * 0.36 + Math.sin(this.t * 3.4 + f + k) * 0.07;
          ctx.beginPath();
          ctx.moveTo(x - 0.5, y);
          ctx.lineTo(x + Math.cos(a) * 0.45, y + Math.sin(a) * 0.8 - 0.18);
          ctx.lineTo(x + Math.cos(a) * 1.25, y + Math.sin(a) * 1.15 + 0.12);
          ctx.stroke();
        }
      };
      claw(0.3, `rgba(150, 120, 190, ${0.4 * b})`);
      claw(0.2, '#06040E');
    }
    // And it has a face, if you wait long enough.
    ctx.globalAlpha = clamp((b - 0.35) * 2);
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#FF4B3A';
      ctx.beginPath();
      ctx.ellipse(tip - 2.2 + s * 0.34, FLOOR - 4.9 + Math.sin(this.t * 1.3) * 0.1, 0.12, 0.17, s * 0.3, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /** A face, much too close. */
  private drawLunge(ctx: Ctx, w: number) {
    const life = this.calm ? 0.9 : 0.62;
    const p = this.lungeAge / life;
    if (p >= 1) return;
    const { tint, eyes, eye } = this.lunge;
    const fade = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = 0.88 * fade;
    ctx.fillStyle = '#030208';
    ctx.fillRect(0, 0, w, 10);
    ctx.globalAlpha = fade;
    const grow = this.calm ? 1 : 1 - (1 - clamp(p / 0.28)) ** 3;
    const q = this.calm ? 0 : 0.28;
    const x = w / 2 + (Math.random() - 0.5) * q;
    const y = 5 + (Math.random() - 0.5) * q;
    if (eye) drawEye(ctx, x, y, Math.min(w * 0.42, 1.5 + grow * 4.6), 1, 0, true, this.t);
    else
      drawGhost(ctx, {
        x,
        y: y + 1.6 + grow * 1.2,
        r: 1.2 + grow * 4.1,
        t: this.t * 2,
        mood: 'shock',
        tint,
        eyes,
        arms: 0.95,
        stretch: 1.1,
      });
    ctx.restore();
  }

  private drawEffects(ctx: Ctx, cam: number, w: number) {
    // Words on top, so slime never covers them.
    const words = this.effects.filter((e) => e.kind === 'word');
    for (const e of [...this.effects.filter((e) => e.kind !== 'word'), ...words]) {
      if (e.age < 0) continue;
      const p = e.age / e.life;
      const x = e.kind === 'splat' ? e.x * w : e.x - cam;
      ctx.save();
      ctx.translate(x, e.y);
      if (e.kind === 'ring') {
        ctx.globalAlpha = (1 - p) * 0.75;
        ctx.strokeStyle = e.colour;
        ctx.lineWidth = 0.05 + (1 - p) * 0.05 * e.size;
        ctx.beginPath();
        ctx.arc(0, 0, 0.5 + e.size * (1 - (1 - p) ** 2), 0, TAU);
        ctx.stroke();
      } else if (e.kind === 'splat') {
        ctx.globalAlpha = (p > 0.6 ? 1 - (p - 0.6) / 0.4 : 1) * 0.9;
        splat(ctx, e.size * Math.min(1, 0.5 + e.age * 9), e.spin ?? 0, e.age);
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
        ctx.strokeStyle = '#06040E';
        ctx.strokeText(e.text!, 0, 0);
        ctx.fillStyle = e.colour;
        ctx.fillText(e.text!, 0, 0);
      } else {
        ctx.globalAlpha = e.shape === 'blob' ? Math.min(1, (1 - p) * 4) : 1 - p * p;
        // A puddle once it lands.
        if (e.shape === 'blob' && !e.vy) ctx.scale(1.7, 0.45);
        ctx.rotate((e.spin ?? 0) * e.age * (e.shape === 'star' ? 1 : 0.15));
        ctx.fillStyle = ctx.strokeStyle = e.colour;
        bit(ctx, e.shape ?? 'blob', e.size);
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

const blockerTint = (e: Encounter) => (e.boss ? '#D9566B' : '#8F7BE0');
const blockerEyes = (e: Encounter, i: number): 1 | 2 | 3 => (e.boss ? 3 : i % 3 === 0 ? 1 : 2);

/** Slime on the glass, running down. */
function splat(ctx: Ctx, s: number, seed: number, age: number) {
  const drip = Math.min(1, age / 1.8);
  for (const [colour, k, dy] of [
    ['rgba(20, 50, 10, 0.45)', 1.06, 0.06],
    [SLIME, 1, 0],
  ] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(0, dy, s * 0.72 * k, 0, TAU);
    for (let i = 0; i < 9; i++) {
      const a = seed + (i / 9) * TAU;
      const d = s * (0.62 + fixed(seed + i) * 0.7);
      const q = s * (0.1 + fixed(seed + i * 3) * 0.24) * k;
      ctx.moveTo(Math.cos(a) * d + q, Math.sin(a) * d + dy);
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d + dy, q, 0, TAU);
    }
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * s * 0.42;
      const len = s * (0.8 + fixed(seed + i * 5) * 1.8) * drip;
      ctx.roundRect(x - s * 0.09 * k, dy, s * 0.18 * k, s * 0.5 + len, s * 0.09);
    }
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.25, -s * 0.3, s * 0.2, s * 0.1, -0.6, 0, TAU);
  ctx.fill();
}
