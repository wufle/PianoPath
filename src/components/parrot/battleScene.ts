/**
 * Acts out an Echo Parrot battle: two birds on their speakers, the crowd in
 * front, and feathers everywhere. It reads the game and never changes it.
 */
import type { BattleGame, OutfitId, RivalId, Side } from '../../music/parrot';
import { fitCanvas } from '../frog/pondArt';
import { BIRD_LOOKS, STANDING, drawBird, drawFeather, rivalLook, type BirdLook, type BirdPose } from './birdDraw';
import { FLOOR, NEON, drawLights, paintVenue } from './venues';
import type { BirdId } from '../../music/parrot';

interface Actor {
  look: BirdLook;
  wears: readonly (OutfitId | null)[];
  bald: number;
  beak: number;
  /** Counting down, in seconds. */
  hop: number;
  flinch: number;
  laugh: number;
  sing: number;
}

interface Loose {
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  size: number;
  life: number;
  colour: string;
  shade: string;
}

interface Ring {
  side: Side;
  age: number;
  /** 0 low – 1 high. */
  pitch: number;
}

interface Pop {
  side: Side;
  text: string;
  big: boolean;
  age: number;
}

const ease = (from: number, to: number, speed: number, dt: number) => from + (to - from) * (1 - Math.exp(-speed * dt));

export class BattleScene {
  private you: Actor;
  private them: Actor;
  private loose: Loose[] = [];
  private rings: Ring[] = [];
  private pops: Pop[] = [];
  private t = 0;
  private shake = 0;
  private fear = 0;
  private heat = 0;
  private backdrop: { canvas: HTMLCanvasElement; key: string } | null = null;
  private lastSung = '';
  private readonly calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly game: BattleGame,
    bird: BirdId,
    wears: readonly (OutfitId | null)[],
  ) {
    const actor = (look: BirdLook, w: readonly (OutfitId | null)[]): Actor => ({
      look,
      wears: w,
      bald: 0,
      beak: 0,
      hop: 0,
      flinch: 0,
      laugh: 0,
      sing: 0,
    });
    this.you = actor(BIRD_LOOKS[bird], wears);
    const id = game.rival.id;
    // The mirror wears what you wear; Echo dresses for the occasion.
    this.them = actor(rivalLook(id, bird), id === 'mirror' ? wears : id === 'echo' ? ['chain'] : []);
  }

  private pitchOf(midi: number): number {
    const { low, high } = this.game.rival;
    return Math.max(0, Math.min(1, (midi - low) / (high - low)));
  }

  /** The player played something: their bird sings it. */
  sing(midi: number): void {
    this.you.sing = 0.28;
    this.rings.push({ side: 'you', age: 0, pitch: this.pitchOf(midi) });
  }

  pop(text: string, side: Side = 'you', big = false): void {
    this.pops.push({ side, text, big, age: 0 });
  }

  cheer(side: Side): void {
    this[side].hop = 0.9;
  }

  laugh(side: Side): void {
    this[side].laugh = 1.4;
  }

  /** Feathers fly off a bird. */
  pluck(side: Side, big = false): void {
    const actor = this[side];
    actor.flinch = big ? 1.3 : 0.9;
    this.shake = big ? 0.5 : 0.28;
    const { look } = actor;
    const count = big ? 34 : 18;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 3 + Math.random() * 9;
      this.loose.push({
        x: (side === 'you' ? -1 : 1) * 100 + Math.cos(a) * 1.4,
        y: -7 + Math.sin(a) * 1.6,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 5,
        turn: a,
        spin: (Math.random() - 0.5) * 7,
        size: 0.45 + Math.random() * 0.5,
        life: 5 + Math.random() * 3,
        colour: [look.body, look.light, look.wing, look.belly][i % 4]!,
        shade: look.dark,
      });
    }
  }

  frame(canvas: HTMLCanvasElement, dt: number, beat: number): void {
    const fit = fitCanvas(canvas);
    if (!fit) return;
    const { ctx, w, h } = fit;
    const { game } = this;
    const id = game.rival.id;
    this.t += dt;
    this.heat = ease(this.heat, (game.multiplier - 1) / 3, 2, dt);
    this.fear = ease(this.fear, game.phase === 'over' ? (game.won ? 1 : -1) : -0.35 + game.nerves * 1.5, 3, dt);
    this.shake = Math.max(0, this.shake - dt);

    this.drawBackdrop(ctx, id, w, h);
    drawLights(ctx, id, w, h, beat, this.heat);

    const u = Math.min(h * 0.061, w * 0.038);
    const spread = Math.min(w * 0.27, h * 0.8);
    const floor = h * (FLOOR + 0.05);
    const amp = 2.5;
    const at = { you: w / 2 - spread, them: w / 2 + spread };

    ctx.save();
    if (this.shake > 0 && !this.calm) {
      const s = this.shake * h * 0.03;
      ctx.translate(Math.sin(this.t * 71) * s, Math.cos(this.t * 83) * s);
    }
    this.act(dt, beat);
    const pulse = Math.exp(-(((beat % 1) + 1) % 1) * 4);
    for (const side of ['you', 'them'] as const) {
      ctx.save();
      ctx.translate(at[side], floor);
      ctx.scale(u * (side === 'you' ? 1 : -1), u);
      this.drawAmp(ctx, id, amp, pulse * (0.5 + this.heat * 0.5));
      ctx.translate(0, -amp);
      const actor = this[side];
      const hop = actor.hop > 0 && !this.calm ? Math.abs(Math.sin(actor.hop * 9)) * 1.3 : 0;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.3 - hop * 0.5, 0.24, 0, 0, 7);
      ctx.fill();
      ctx.translate(0, -hop);
      drawBird(ctx, actor.look, this.pose(side, beat), actor.wears);
      ctx.restore();
    }
    this.drawRings(ctx, at, floor, amp, u, spread);
    this.drawLoose(ctx, at, floor, amp, u, dt);
    ctx.restore();
    this.drawCrowd(ctx, id, w, h, beat);
    this.drawPops(ctx, at, floor, u, dt);
  }

  /** Move the actors' moods along, and open the rival's beak on its notes. */
  private act(dt: number, beat: number): void {
    const { game, you, them } = this;
    const total = game.rival.feathers;
    const over = game.phase === 'over';
    const gone = { you: 1 - game.you / game.most, them: game.rival.endless ? 0 : 1 - game.them / total };
    for (const side of ['you', 'them'] as const) {
      const a = this[side];
      a.bald = ease(a.bald, gone[side], 9, dt);
      if (gone[side] === 1 && a.bald > 0.985) a.bald = 1;
      a.hop = Math.max(0, a.hop - dt);
      a.flinch = Math.max(0, a.flinch - dt);
      a.laugh = Math.max(0, a.laugh - dt);
      a.sing = Math.max(0, a.sing - dt);
      if (over && (side === 'you') === game.won && a.hop === 0) a.hop = 0.7;
    }
    if (game.phase === 'listen' || game.phase === 'answer' || game.phase === 'break') {
      const i = game.tune.findIndex((n) => {
        const d = beat - (game.singsAt + n.at);
        return d >= 0 && d < Math.min(n.gap * 0.8, 1);
      });
      const note = game.now === 'listen' || game.now === 'answer' ? game.tune[i] : undefined;
      if (note) {
        them.sing = 0.06;
        const key = `${game.singsAt}/${i}`;
        if (key !== this.lastSung) {
          this.lastSung = key;
          if (i !== game.slip) this.rings.push({ side: 'them', age: 0, pitch: this.pitchOf(note.midi) });
        }
      }
    }
    const mouth = (a: Actor) =>
      a.laugh > 0 ? 0.45 + Math.sin(this.t * 26) * 0.4 : a.flinch > 0.3 ? 0.9 : a.sing > 0 ? 0.75 : 0;
    you.beak = ease(you.beak, mouth(you), 28, dt);
    them.beak = ease(them.beak, mouth(them), 28, dt);
  }

  private pose(side: Side, beat: number): BirdPose {
    const a = this[side];
    const { game } = this;
    const k = ((beat % 1) + 1) % 1;
    const bop = this.calm ? 0 : Math.sin(k * Math.PI) * 0.5;
    const over = game.phase === 'over';
    const lost = over && (side === 'you') !== game.won;
    const flinch = Math.min(1, a.flinch * 1.4);
    const lose = game.you === 1 && !over ? 0.5 : -0.2;
    return {
      ...STANDING,
      t: this.t + (side === 'you' ? 0 : 1.7),
      beak: a.beak,
      nod: lost ? 0.9 : bop * (0.6 + this.heat * 0.7) - (a.sing > 0 ? 0.35 : 0) + (a.laugh > 0 ? -0.5 : 0),
      squash: lost ? 0.7 : (k < 0.5 ? 0.35 : -0.05) * (this.calm ? 0 : 1) * (1 - flinch) - (a.sing > 0 ? 0.3 : 0),
      lean: lost ? 0.18 : a.sing > 0 ? 0.12 : a.laugh > 0 ? -0.16 : -flinch * 0.22,
      wing: Math.max(flinch * 0.9, a.hop > 0 ? 0.8 : 0, a.laugh > 0 ? 0.25 : 0),
      fear: flinch > 0.1 ? 1 : lost ? 0.8 : side === 'them' ? Math.max(-0.7, Math.min(1, this.fear)) : lose,
      bald: a.bald,
      blink: (this.t + (side === 'you' ? 0.8 : 0)) % 3.7 < 0.11 ? 1 : 0,
    };
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, id: RivalId, w: number, h: number): void {
    const dpr = ctx.getTransform().a;
    const key = `${w}x${h}@${dpr}`;
    if (this.backdrop?.key !== key) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const c = canvas.getContext('2d');
      if (!c) return;
      c.scale(dpr, dpr);
      paintVenue(c, id, w, h);
      this.backdrop = { canvas, key };
    }
    ctx.drawImage(this.backdrop.canvas, 0, 0, w, h);
  }

  private drawAmp(ctx: CanvasRenderingContext2D, id: RivalId, tall: number, pulse: number): void {
    const { amp, a } = NEON[id];
    ctx.fillStyle = amp;
    ctx.beginPath();
    ctx.roundRect(-3.1, -tall, 6.2, tall, 0.3);
    ctx.fill();
    ctx.strokeStyle = `rgba(${a}, ${0.4 + pulse * 0.6})`;
    ctx.lineWidth = 0.12;
    ctx.stroke();
    for (const x of [-1.45, 1.45]) {
      const r = 0.95 + pulse * 0.13;
      ctx.fillStyle = '#0A0812';
      ctx.beginPath();
      ctx.arc(x, -tall / 2, r, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.stroke();
      ctx.fillStyle = `rgba(${a}, ${0.35 + pulse * 0.6})`;
      ctx.beginPath();
      ctx.arc(x, -tall / 2, r * 0.36, 0, 7);
      ctx.fill();
    }
  }

  /** Sung notes fly at the other bird, higher for higher notes. */
  private drawRings(
    ctx: CanvasRenderingContext2D,
    at: Record<Side, number>,
    floor: number,
    amp: number,
    u: number,
    spread: number,
  ): void {
    const { a, b } = NEON[this.game.rival.id];
    this.rings = this.rings.filter((r) => r.age < 0.85);
    for (const r of this.rings) {
      const k = r.age / 0.85;
      const dir = r.side === 'you' ? 1 : -1;
      const x = at[r.side] + dir * (3 * u + k * (spread * 2 - 6 * u));
      const y = floor - (amp + 6 + r.pitch * 4 + Math.sin(k * Math.PI) * 1.2) * u;
      ctx.globalAlpha = 1 - k ** 3;
      ctx.strokeStyle = `rgb(${r.side === 'you' ? b : a})`;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineCap = 'round';
      ctx.lineWidth = u * 0.24;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(
          x - dir * u * (1.2 + i * 0.8),
          y,
          u * (0.7 + i * 0.35),
          dir > 0 ? -0.8 : Math.PI - 0.8,
          dir > 0 ? 0.8 : Math.PI + 0.8,
        );
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(x, y, u * 0.62, u * 0.46, -0.35, 0, 7);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + u * 0.54, y - u * 0.1);
      ctx.lineTo(x + u * 0.54, y - u * 1.9);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawLoose(
    ctx: CanvasRenderingContext2D,
    at: Record<Side, number>,
    floor: number,
    amp: number,
    u: number,
    dt: number,
  ): void {
    this.rings.forEach((r) => (r.age += dt));
    this.loose = this.loose.filter((f) => f.life > 0);
    for (const f of this.loose) {
      f.life -= dt;
      const side = f.x < 0 ? 'you' : 'them';
      const home = side === 'you' ? -100 : 100;
      const landed = f.y >= amp - 0.1;
      if (!landed) {
        // They burst out, then drift down side to side.
        f.vx *= Math.exp(-2.6 * dt);
        f.vy = f.vy * Math.exp(-2.6 * dt) + 6 * dt;
        f.x += (f.vx + Math.sin(this.t * 3 + f.size * 40) * 1.4) * dt;
        f.y = Math.min(amp - 0.1, f.y + f.vy * dt);
        f.turn += f.spin * dt;
        f.spin *= Math.exp(-0.9 * dt);
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.life);
      ctx.translate(at[side] + (f.x - home) * u, floor + (f.y - amp) * u);
      ctx.rotate(f.turn);
      drawFeather(ctx, f.size * u, f.colour, f.shade);
      ctx.restore();
    }
  }

  /** The front row: heads that bob, and wings that go up when it's going well. */
  private drawCrowd(ctx: CanvasRenderingContext2D, id: RivalId, w: number, h: number, beat: number): void {
    if (id === 'mirror') return;
    const r = Math.min(h * 0.055, w * 0.035);
    const n = Math.ceil(w / (r * 2.1)) + 1;
    ctx.fillStyle = '#05040B';
    for (let i = 0; i < n; i++) {
      const odd = i % 3;
      const bob = this.calm ? 0 : Math.abs(Math.sin((beat + odd * 0.12) * Math.PI)) * r * (0.35 + this.heat * 0.7);
      const x = i * r * 2.1;
      const y = h - r * (0.15 + odd * 0.18) - bob;
      ctx.beginPath();
      ctx.arc(x, y, r * (0.8 + odd * 0.1), 0, 7);
      ctx.fill();
      ctx.fillRect(x - r, y, r * 2, r * 2);
      // Beaks, tufts, and the odd raised wing.
      const dir = i < n / 2 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(x + dir * r * 0.6, y - r * 0.35);
      ctx.lineTo(x + dir * r * 1.35, y);
      ctx.lineTo(x + dir * r * 0.6, y + r * 0.3);
      if (odd === 1) {
        ctx.moveTo(x - r * 0.4, y - r * 0.6);
        ctx.lineTo(x - r * 0.1, y - r * 1.5);
        ctx.lineTo(x + r * 0.35, y - r * 0.6);
      }
      ctx.fill();
      if (i % 4 === 0 && this.heat > 0.25) {
        ctx.beginPath();
        ctx.ellipse(x - dir * r * 0.9, y - r * 0.9 * this.heat, r * 0.28, r * 1.1, dir * 0.3, 0, 7);
        ctx.fill();
      }
    }
  }

  private drawPops(ctx: CanvasRenderingContext2D, at: Record<Side, number>, floor: number, u: number, dt: number) {
    this.pops = this.pops.filter((p) => (p.age += dt) < (p.big ? 1.3 : 0.8));
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (const p of this.pops) {
      const k = p.age / (p.big ? 1.3 : 0.8);
      const size = u * (p.big ? 2.7 : 1.35) * (p.big ? 1 + Math.exp(-p.age * 12) : 1);
      ctx.font = `800 ${size}px 'Bricolage Grotesque', sans-serif`;
      ctx.globalAlpha = 1 - k ** 4;
      const x = at[p.side] + (p.side === 'you' ? 4.2 : -4.2) * u * (p.big ? 0.4 : 1);
      const y = floor - (p.big ? 9 : 7.5 + k * 3) * u;
      ctx.lineWidth = size * 0.2;
      ctx.strokeStyle = 'rgba(8, 5, 20, 0.85)';
      ctx.strokeText(p.text, x, y);
      ctx.fillStyle = p.big ? '#FFE27A' : '#FFFFFF';
      ctx.fillText(p.text, x, y);
    }
    ctx.globalAlpha = 1;
  }
}
