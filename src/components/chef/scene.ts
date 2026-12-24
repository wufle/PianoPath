/**
 * Brings the Chord Chef kitchen to life on a canvas. The game says what is
 * happening (customers, what's in the pan); this keeps everything that only
 * matters to the eye: ingredients flying from the keys to the dish, dishes
 * sliding over to customers, coins, steam, and how everybody feels about it.
 */
import {
  FIRE,
  accepted,
  leaveTime,
  moodOf,
  orderOf,
  type ChefEvent,
  type ChefGame,
  type Customer,
  type Dish,
  type Guest,
  type Mood,
  type Role,
} from '../../music/chef';
import { quip } from '../../music/chefTalk';
import { AVATAR_PATHS, parseAvatar } from '../Avatar';
import { DISH_SIZES, drawBase, drawFront, drawJunk, drawLayer, drawTopping } from './dishes';
import { GUEST_TOP, drawGuest, drawPaws, type GuestPose } from './guests';
import { drawCounter, drawFlames, drawLamps, drawRoom, drawSky, layoutKitchen, type Layout } from './kitchen';
import {
  FONT,
  INK,
  ROLE_COLOURS,
  box,
  clamp,
  darker,
  easeBack,
  easeInOut,
  easeOut,
  heart,
  lerp,
  lighter,
  mix,
  musicNote,
  oval,
  rainCloud,
  shape,
  star,
  stroke,
  sun,
} from './paint';

type Ctx = CanvasRenderingContext2D;

export interface SceneProps {
  game: ChefGame;
  /** The level's colour. */
  colour: string;
  dark: boolean;
  avatar: string;
  /** Print note names on the ingredients. */
  names: boolean;
  /** Fewer moving bits (the device asks for reduced motion). */
  calm: boolean;
  /** Where a key is on the keyboard below, 0 (left) to 1 (right). */
  keyX: (midi: number) => number;
}

interface FlyingLayer {
  midi: number;
  pc: number;
  role: Role;
  name: string;
  born: number;
  /** Where it was thrown from. */
  fromX: number;
  /** Slot in the stack, moving smoothly when the order changes. */
  slot: number;
  landed: boolean;
  /** Taken out: when. */
  gone: number | null;
}

interface ServedDish {
  dish: Dish;
  mood: Mood;
  layers: FlyingLayer[];
  at: number;
  seat: number;
  customerId: number;
  coins: number;
  topped: boolean;
  bites: number;
  paid: boolean;
}

interface Junk {
  midi: number;
  kind: number;
  born: number;
  fromX: number;
  /** Stays on the dish until the key is let go. */
  held: boolean;
  gone: number | null;
}

/** Someone's parting words. */
interface Quip {
  seat: number;
  guest: Guest;
  text: string;
  from: number;
  until: number;
}

type ParticleKind = 'puff' | 'star' | 'heart' | 'note' | 'crumb' | 'coin' | 'steam' | 'text' | 'ring';

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  born: number;
  life: number;
  size: number;
  colour: string;
  text?: string;
  /** Coins fly to the jar. */
  to?: { x: number; y: number };
}

/** Seconds an ingredient is in the air. */
const FLIGHT = 0.26;
/** After serving: the topping lands, the dish slides over, and the first bite. */
const TOP_AT = 0.3;
const SLIDE_AT = 0.52;
const SLIDE = 0.38;
const BITE_AT = 1.05;
const BITE = 0.2;
/** The critic's top hat has to fit under the menu. */
const CRITIC_SIZE = 0.95;

export class ChefScene {
  private layers: FlyingLayer[] = [];
  private served: ServedDish[] = [];
  private junk: Junk[] = [];
  private particles: Particle[] = [];
  private quips: Quip[] = [];
  /** Smoothed values that chase the game. */
  private sky = 0;
  private jar = 0;
  private heat = 0;
  private coinsShown = 0;
  private shakeAt = -10;
  private squashAt = -10;
  private chefJoy = -10;
  private chefOops = -10;
  private humming = new Map<number, number>();
  private room: { key: string; back: HTMLCanvasElement; front: HTMLCanvasElement } | null = null;
  private layout: Layout | null = null;
  private last = 0;

  /** React to something in the game. `t` is the scene's clock in seconds. */
  on(e: ChefEvent, t: number, p: SceneProps): void {
    const l = this.layout;
    if (!l) return;
    const px = l.w / 2;
    switch (e.type) {
      case 'arrive':
        // Someone new in that seat: the last one has had their say.
        for (const q of this.quips) if (Math.abs(q.seat - e.customer.seat) < 1) q.until = Math.min(q.until, t + 0.55);
        break;
      case 'wrong':
        this.junk.push({
          midi: e.midi,
          kind: e.midi,
          born: t,
          fromX: p.keyX(e.midi) * l.w,
          held: p.game.pan.some((n) => n.midi === e.midi && n.bad),
          gone: null,
        });
        this.chefOops = t + FLIGHT;
        // The game has already put the fire out: this is the smoke.
        if (this.heat > 0.5) {
          for (let i = 0; i < (p.calm ? 4 : 18); i++)
            this.puff((i / 17) * l.w, l.workY - Math.random() * 20 * l.k, t + FLIGHT, '#6E6788', l.k * 1.8);
          this.say(px, l.plateY - 150 * l.k, 'Fire’s out', '#BFC4DD', 22 * l.k, t + FLIGHT);
        }
        break;
      case 'flip':
        this.shakeAt = t;
        this.say(px, l.plateY - 130 * l.k, 'Upside down!', '#FFFFFF', 24 * l.k, t);
        break;
      case 'serve': {
        this.sync(t, p, e);
        const layers = this.layers.filter((x) => x.gone === null);
        this.layers = this.layers.filter((x) => x.gone !== null);
        const all = p.game.level.dishes;
        this.served.push({
          // The game has already moved on to the next dish.
          dish: all[(p.game.served - 1) % all.length]!,
          mood: moodOf(e.chord),
          layers,
          at: t,
          seat: e.customer.seat,
          customerId: e.customer.id,
          coins: e.coins,
          topped: false,
          bites: 0,
          paid: false,
        });
        // Beside the dish: over the customer's head is where they have their say.
        const narrow = l.w < 520;
        const nx = l.w / 2 + (narrow ? 0 : Math.min(170 * l.k, l.w * 0.26));
        const ny = narrow ? l.counterY + 26 * l.k : l.plateY - 34 * l.k;
        if (e.outcome) this.speech(e.customer, quip({ guest: e.customer.guest, outcome: e.outcome }), t + 0.35);
        if (e.ignited) {
          this.say(px, l.h * 0.42, 'ON FIRE!', '#FFE05A', 54 * l.k, t + 0.45, 1.5);
          if (!p.calm)
            this.burst('star', px, l.h * 0.42, t + 0.45, 24, ['#FF3D3D', '#FF8A1F', '#FFE05A'], 11 * l.k, 380 * l.k);
        }
        this.say(nx, ny, e.chord.name, '#FFFFFF', 32 * l.k, t + (narrow ? 0.6 : 0.12), 1.6);
        if (e.together) this.say(nx, ny + 27 * l.k, 'All together!', '#FFE08A', 17 * l.k, t + 0.3, 1.3);
        this.chefJoy = t + 0.1;
        for (const j of this.junk) j.gone ??= t;
        break;
      }
      case 'lost': {
        const x = l.seatX(e.customer.seat);
        this.speech(e.customer, quip({ guest: e.customer.guest, outcome: 'left' }), t);
        for (let i = 0; i < 5; i++) this.puff(x + (i - 2) * 14 * l.k, l.counterY - 110 * l.guest, t, '#C9CEDD', l.k);
        break;
      }
      default:
        break;
    }
  }

  /** Show a customer humming for a while. */
  hum(id: number, t: number, seconds: number): void {
    this.humming.set(id, t + seconds);
  }

  // ---------------------------------------------------------- small makers

  private say(x: number, y: number, text: string, colour: string, size: number, t: number, life = 1.2): void {
    this.particles.push({ kind: 'text', x, y, vx: 0, vy: -16, g: 0, born: t, life, size, colour, text });
  }

  private speech(cust: Customer, text: string, from: number): void {
    this.quips.push({ seat: cust.seat, guest: cust.guest, text, from, until: from + Math.min(3.4, leaveTime(cust)) });
  }

  private puff(x: number, y: number, t: number, colour: string, k: number): void {
    this.particles.push({
      kind: 'puff',
      x,
      y,
      vx: (Math.random() - 0.5) * 50 * k,
      vy: (-20 - Math.random() * 40) * k,
      g: 0,
      born: t,
      life: 0.7 + Math.random() * 0.4,
      size: (9 + Math.random() * 9) * k,
      colour,
    });
  }

  private burst(
    kind: ParticleKind,
    x: number,
    y: number,
    t: number,
    n: number,
    colours: readonly string[],
    size: number,
    speed: number,
  ): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.7;
      const v = speed * (0.55 + Math.random() * 0.6);
      this.particles.push({
        kind,
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - speed * 0.35,
        g: kind === 'crumb' ? 620 : 190,
        born: t,
        life: 0.55 + Math.random() * 0.45,
        size: size * (0.6 + Math.random() * 0.7),
        colour: colours[i % colours.length]!,
      });
    }
  }

  /** Match the layers in the picture to the notes in the pan. */
  private sync(t: number, p: SceneProps, serve?: Extract<ChefEvent, { type: 'serve' }>): void {
    const l = this.layout!;
    const want = serve
      ? serve.keys
          .map((midi) => ({ midi, ingredient: serve.chord.notes.find((n) => n.pc === midi % 12)! }))
          .filter((x, i, a) => a.findIndex((y) => y.ingredient === x.ingredient) === i)
      : p.game.layers.map((x) => ({ midi: x.note.midi, ingredient: x.ingredient }));
    // Notes still held from the last dish only show up once a new one joins them (the game sees to that).
    for (const have of this.layers) {
      if (have.gone === null && !want.some((w) => w.ingredient.pc === have.pc)) have.gone = t;
    }
    want.forEach((w, slot) => {
      const have = this.layers.find((x) => x.gone === null && x.pc === w.ingredient.pc);
      if (have) {
        have.role = w.ingredient.role;
        have.name = w.ingredient.name;
        have.midi = w.midi;
        return;
      }
      this.layers.push({
        midi: w.midi,
        pc: w.ingredient.pc,
        role: w.ingredient.role,
        name: w.ingredient.name,
        born: t,
        fromX: p.keyX(w.midi) * l.w,
        slot,
        landed: false,
        gone: null,
      });
    });
    this.layers.sort((a, b) => a.midi - b.midi);
  }

  // ---------------------------------------------------------- drawing

  draw(canvas: HTMLCanvasElement, t: number, p: SceneProps): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const c = canvas.getContext('2d');
    if (!c) return;
    const dt = clamp(t - this.last, 0, 0.1);
    this.last = t;
    const l = layoutKitchen(w, h, p.game.level.seats);
    this.layout = l;
    const room = this.paintRoom(l, p, dpr);
    this.heat += (p.game.heat - this.heat) * (1 - Math.exp(-dt * 5));
    this.sky += (p.game.progress - this.sky) * (1 - Math.exp(-dt * 1.2));

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    drawSky(c, l, this.sky, p.calm ? 0 : t);
    c.drawImage(room.back, 0, 0, w, h);
    drawLamps(c, l, this.sky, p.calm ? 0 : t);

    const focus = p.game.focus;
    for (const cust of p.game.customers) this.drawCustomer(c, l, cust, t, p);
    c.drawImage(room.front, 0, 0, w, h);
    for (const cust of p.game.customers) this.drawPawsOf(c, l, cust, t, p);
    if (p.game.streak > 0 || this.heat > 0.02) drawFlames(c, l, this.heat, p.calm ? 0.4 : t);
    this.drawServed(c, l, t, p, true);
    for (const cust of p.game.customers) if (cust !== focus) this.drawBubble(c, l, cust, t, p, false);
    if (focus) this.drawBubble(c, l, focus, t, p, true);

    this.drawQuips(c, l, t);
    this.drawJar(c, l, t, p);
    this.drawChef(c, l, t, p);
    this.drawPan(c, l, t, p);
    this.drawServed(c, l, t, p, false);
    this.drawParticles(c, l, t, dt, p);
  }

  private paintRoom(l: Layout, p: SceneProps, dpr: number) {
    const key = [l.w, l.h, dpr, p.colour, p.dark, p.game.level.seats].join('/');
    if (this.room?.key === key) return this.room;
    const make = (paint: (c: Ctx) => void) => {
      const el = document.createElement('canvas');
      el.width = Math.round(l.w * dpr);
      el.height = Math.round(l.h * dpr);
      const c = el.getContext('2d')!;
      c.scale(dpr, dpr);
      paint(c);
      return el;
    };
    this.room = {
      key,
      back: make((c) => drawRoom(c, l, p.colour, p.dark)),
      front: make((c) => drawCounter(c, l, p.colour)),
    };
    return this.room;
  }

  /** Where a customer is: walking in, bobbing at the counter, or on the way out. */
  private place(l: Layout, cust: Customer, gt: number): { x: number; y: number; walk: number } {
    const seat = l.seatX(cust.seat);
    const side = cust.seat * 2 < Math.max(1, Math.round(l.w / 400)) && cust.id % 2 ? -1 : 1;
    const off = side > 0 ? l.w + 90 * l.guest : -90 * l.guest;
    const inT = clamp((gt - cust.arrived) / 0.75);
    let x = lerp(off, seat, easeOut(inT));
    let walk = inT < 1 ? 1 - inT * 0.5 : 0;
    if (cust.state !== 'waiting') {
      const stay = leaveTime(cust);
      const wait = stay - (cust.state === 'served' ? 0.75 : 1.5);
      const outT = clamp((gt - cust.since - wait) / (stay - wait));
      x = lerp(seat, off, easeInOut(outT));
      if (outT > 0) walk = 1;
    }
    return { x, y: l.counterY + 4 * l.guest, walk };
  }

  private pose(cust: Customer, t: number, p: SceneProps): GuestPose {
    const gt = p.game.time;
    const plate = this.served.find((s) => s.customerId === cust.id);
    const since = plate ? t - plate.at : -1;
    const eating = plate !== undefined && since > BITE_AT - 0.1 && since < BITE_AT + BITE * (plate.layers.length + 1);
    const happy = plate !== undefined && since > 0.15;
    const hum = (this.humming.get(cust.id) ?? -1) > t;
    const mood = cust.state === 'left' ? -1 : cust.state === 'served' ? 1 : happy ? 1 : (cust.patience - 0.55) / 0.45;
    const dishSide = clamp((this.layout!.w / 2 - this.layout!.seatX(cust.seat)) / 200, -1, 1);
    return {
      t: p.calm ? 0.3 : t + cust.id * 1.37,
      mood,
      mouth: eating
        ? 'chew'
        : cust.state === 'left'
          ? 'frown'
          : happy
            ? 'open'
            : hum
              ? 'hum'
              : mood > 0
                ? 'smile'
                : mood > -0.6
                  ? 'flat'
                  : 'frown',
      joy: happy && cust.state !== 'left' && !eating,
      lookX: cust.state === 'left' ? 0 : happy ? 0 : dishSide,
      lookY: gt - cust.arrived > 0.8 ? 0.8 : 0,
      cheer:
        plate && since < SLIDE_AT + 0.2 && since > 0.1
          ? Math.sin(clamp((since - 0.1) / (SLIDE_AT + 0.1)) * Math.PI)
          : 0,
    };
  }

  private drawCustomer(c: Ctx, l: Layout, cust: Customer, t: number, p: SceneProps): void {
    const at = this.place(l, cust, p.game.time);
    const pose = this.pose(cust, t, p);
    const hop = at.walk > 0 && !p.calm ? Math.abs(Math.sin(p.game.time * 11)) * 7 * at.walk : 0;
    const bounce = pose.cheer * 9;
    const big = cust.guest === 'critic' ? CRITIC_SIZE : 1;
    c.save();
    c.translate(at.x, at.y - (hop + bounce) * l.guest);
    c.rotate(at.walk > 0 && !p.calm ? Math.sin(p.game.time * 11) * 0.035 : 0);
    c.scale(l.guest * big, l.guest * big);
    drawGuest(c, cust.guest, pose);
    c.restore();
  }

  private drawPawsOf(c: Ctx, l: Layout, cust: Customer, t: number, p: SceneProps): void {
    const at = this.place(l, cust, p.game.time);
    if (at.walk > 0) return;
    c.save();
    c.translate(at.x, at.y);
    c.scale(l.guest, l.guest);
    drawPaws(c, cust.guest, this.pose(cust, t, p));
    c.restore();
  }

  // ---------------------------------------------------------- speech bubbles

  private drawBubble(c: Ctx, l: Layout, cust: Customer, t: number, p: SceneProps, focus: boolean): void {
    const gt = p.game.time;
    if (cust.state !== 'waiting') return;
    const show = easeBack((gt - cust.arrived - 0.6) / 0.3);
    if (gt - cust.arrived < 0.6) return;
    const order = orderOf(cust);
    const mood = moodOf(order.chord);
    const n = order.chord.notes.length;
    const f = clamp(Math.min(l.guest * 1.05, l.w / p.game.level.seats / 128), 0.72, 1.25);
    const critic = cust.courses.length > 1;

    // What it says.
    const title =
      order.kind === 'mood' ? `Something ${mood}` : order.kind === 'ear' ? `${order.chord.root} …?` : order.chord.name;
    const sub =
      order.kind === 'bottom'
        ? `${order.bass!.name} at the bottom`
        : order.kind === 'ear'
          ? 'happy or sad?'
          : n > 3
            ? `written ${order.chord.short}`
            : '';
    const icon = order.kind === 'ear' ? 'note' : mood;
    const titleSize = 18 * f;
    c.font = `800 ${titleSize}px ${FONT}`;
    const titleW = c.measureText(title).width;
    const iconR = 8.5 * f;
    const notes = cust.help > 0;
    const dot = 11 * f;
    const chips = cust.courses.length;
    const rowTitle = titleSize * 1.25;
    const rowSub = sub ? 15 * f : 0;
    const rowNotes = notes ? dot * 2 + 5 * f : 0;
    const rowMenu = critic ? 20 * f : 0;
    const pad = 9 * f;
    c.font = `700 ${11.5 * f}px ${FONT}`;
    const subW = sub ? c.measureText(sub).width : 0;
    const bw =
      Math.max(titleW + iconR * 2.9, subW, notes ? n * (dot * 2 + 5 * f) : 0, critic ? chips * 34 * f : 0, 74 * f) +
      pad * 2;
    const bh = pad * 1.6 + rowMenu + rowTitle + rowSub + rowNotes + 9 * f;

    // Where it sits: above the head, or beside it on short screens.
    const at = this.place(l, cust, gt);
    const top = GUEST_TOP[cust.guest] * l.guest * (critic ? CRITIC_SIZE : 1);
    let x = at.x - bw / 2;
    let y = at.y - top - bh - 10 * f;
    let tail: [number, number, number, number] = [at.x, y + bh, 0, 1];
    if (l.beside) {
      x = at.x + 52 * l.guest;
      y = clamp(at.y - top * 0.75 - bh / 2, 4, l.counterY - bh);
      tail = [x, y + bh * 0.5, -1, 0];
    }
    x = clamp(x, 5, l.w - bw - 5);
    if (y < 4 && !l.beside) {
      y = 4;
      tail = [at.x, y + bh, 0, 1];
    }
    const worried = cust.patience < 0.28 && !p.calm;
    c.save();
    const cx = l.beside ? x : at.x;
    const cy = l.beside ? y + bh / 2 : y + bh;
    c.translate(cx, cy);
    c.scale(show, show);
    c.rotate(worried ? Math.sin(t * 22) * 0.014 : 0);
    c.translate(-cx, -cy);

    // The bubble, with a ring in the level's colour round the one being cooked for.
    const outline = (grow: number, fill: string) => {
      box(c, x - grow, y - grow, bw + grow * 2, bh + grow * 2, 14 * f + grow, fill);
      const s = 8 * f + grow;
      c.beginPath();
      if (tail[3]) {
        c.moveTo(tail[0] - s, tail[1] - 2);
        c.lineTo(tail[0], tail[1] + 10 * f + grow * 1.4);
        c.lineTo(tail[0] + s, tail[1] - 2);
      } else {
        c.moveTo(tail[0] + 2, tail[1] - s);
        c.lineTo(tail[0] - 10 * f - grow * 1.4, tail[1]);
        c.lineTo(tail[0] + 2, tail[1] + s);
      }
      c.fillStyle = fill;
      c.fill();
    };
    c.save();
    c.translate(0, 3 * f);
    outline(focus ? 3 * f : 0, 'rgba(27, 31, 59, 0.2)');
    c.restore();
    if (focus) outline(3 * f, INK);
    outline(0, '#FFFFFF');

    let rowY = y + pad;
    const mid = x + bw / 2;
    if (critic) {
      // The whole menu, ticked off as it's served.
      cust.courses.forEach((o, i) => {
        const chx = mid + (i - (chips - 1) / 2) * 34 * f;
        const now = i === cust.course;
        const done = i < cust.course;
        box(c, chx - 15.5 * f, rowY - 1 * f, 31 * f, 16 * f, 8 * f, done ? '#22B573' : now ? INK : '#E9ECF5');
        c.font = `800 ${10.5 * f}px ${FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        if (done) stroke(c, `M${chx - 4 * f} ${rowY + 7 * f}l${3 * f} ${3 * f}l${6 * f} ${-6 * f}`, '#fff', 2.4 * f);
        else {
          c.fillStyle = now ? '#fff' : '#6B7090';
          const text = o.kind === 'mood' ? moodOf(o.chord) : o.kind === 'ear' ? '?' : o.chord.short;
          c.fillText(text, chx, rowY + 7.5 * f);
        }
      });
      rowY += rowMenu;
    }
    const ty = rowY + titleSize * 0.55;
    const tx = mid - (titleW + iconR * 2.9) / 2;
    if (icon === 'happy') sun(c, tx + iconR, ty, iconR * 0.86, p.calm ? 0 : t * 0.6);
    else if (icon === 'sad') rainCloud(c, tx + iconR, ty - iconR * 0.1, iconR * 0.95);
    else musicNote(c, tx + iconR, ty, iconR * 1.1, '#A98BFF');
    c.font = `800 ${titleSize}px ${FONT}`;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = INK;
    c.fillText(title, tx + iconR * 2.9, ty + titleSize * 0.04);
    rowY += rowTitle;
    if (sub) {
      c.font = `700 ${11.5 * f}px ${FONT}`;
      c.textAlign = 'center';
      c.fillStyle = order.bass ? darker(ROLE_COLOURS[order.bass.role], 0.35) : '#6B7090';
      c.fillText(sub, mid, rowY + 5 * f);
      rowY += rowSub;
    }
    if (notes) {
      // The recipe: rings that fill in as each note goes into the pan. The bottom note comes first.
      const start = order.bass ? order.chord.notes.indexOf(order.bass) : 0;
      const inPan = new Set(focus ? p.game.layers.map((x) => x.ingredient.pc) : []);
      const any = accepted(order).length > 1;
      for (let i = 0; i < n; i++) {
        const note = order.chord.notes[(start + i) % n]!;
        const dx = mid + (i - (n - 1) / 2) * (dot * 2 + 5 * f);
        const dy = rowY + dot + 1 * f;
        const colour = ROLE_COLOURS[note.role];
        const has = inPan.has(note.pc);
        oval(c, dx, dy, dot, dot, colour);
        if (!has) oval(c, dx, dy, dot - 2.6 * f, dot - 2.6 * f, lighter(colour, any ? 0.92 : 0.8));
        c.font = `800 ${12 * f}px ${FONT}`;
        c.textAlign = 'center';
        c.fillStyle = has ? '#fff' : INK;
        c.fillText(note.name, dx, dy + 0.6 * f);
      }
      rowY += rowNotes;
    }
    // Patience runs down along the bottom.
    const barW = bw - pad * 2;
    const by = y + bh - 9.5 * f;
    const left = clamp(cust.patience);
    box(c, x + pad, by, barW, 5 * f, 2.5 * f, '#E9ECF5');
    const colour = left > 0.5 ? mix('#FFC23D', '#22B573', (left - 0.5) * 2) : mix('#F2545B', '#FFC23D', left * 2);
    box(c, x + pad, by, Math.max(5 * f, barW * left), 5 * f, 2.5 * f, colour);
    c.restore();
  }

  /** Parting words, white on black so they're never mistaken for an order. */
  private drawQuips(c: Ctx, l: Layout, t: number): void {
    this.quips = this.quips.filter((q) => t < q.until);
    const f = clamp(l.guest * 1.05, 0.78, 1.2);
    const size = 15 * f;
    const line = size * 1.22;
    for (const q of this.quips) {
      if (t < q.from) continue;
      c.save();
      c.font = `700 ${size}px ${FONT}`;
      // Two or three short lines.
      const most = Math.min(170 * f, l.w - 40);
      const lines: string[] = [];
      for (const word of q.text.split(' ')) {
        const longer = lines.length > 0 ? `${lines[lines.length - 1]} ${word}` : word;
        if (lines.length > 0 && c.measureText(longer).width <= most) lines[lines.length - 1] = longer;
        else lines.push(word);
      }
      const bw = Math.max(...lines.map((s) => c.measureText(s).width)) + 24 * f;
      const bh = lines.length * line + 16 * f;
      const sx = l.seatX(q.seat);
      const top = GUEST_TOP[q.guest] * l.guest * (q.guest === 'critic' ? CRITIC_SIZE : 1);
      const x = clamp(l.beside ? sx + 52 * l.guest : sx - bw / 2, 5, l.w - bw - 5);
      const y = Math.max(4, l.beside ? l.counterY - top * 0.75 - bh / 2 : l.counterY - top - bh - 8 * f);
      const tx = l.beside ? x : sx;
      const ty = l.beside ? y + bh / 2 : y + bh;
      const show = easeBack((t - q.from) / 0.22);
      c.globalAlpha = clamp((q.until - t) / 0.25);
      c.translate(tx, ty);
      c.scale(show, show);
      c.translate(-tx, -ty);
      for (const [grow, fill] of [
        [2.5 * f, '#FF3D81'],
        [0, '#17102C'],
      ] as const) {
        box(c, x - grow, y - grow, bw + grow * 2, bh + grow * 2, 13 * f + grow, fill);
        const s = 7 * f + grow;
        const far = 10 * f + grow * 1.5;
        c.beginPath();
        if (l.beside) {
          c.moveTo(tx + 1, ty - s);
          c.lineTo(tx - far, ty);
          c.lineTo(tx + 1, ty + s);
        } else {
          c.moveTo(tx - s, ty - 1);
          c.lineTo(tx, ty + far);
          c.lineTo(tx + s, ty - 1);
        }
        c.fill();
      }
      c.fillStyle = '#FFFFFF';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      lines.forEach((s, i) => c.fillText(s, x + bw / 2, y + 8 * f + line * (i + 0.53)));
      c.restore();
    }
  }

  // ---------------------------------------------------------- the worktop

  private dishScale(l: Layout): number {
    return clamp((l.h - l.workY + 40 * l.k) / 158, 0.5, 1.15);
  }

  private drawPan(c: Ctx, l: Layout, t: number, p: SceneProps): void {
    if (p.game.over) return;
    this.sync(t, p);
    const s = this.dishScale(l);
    const x = l.w / 2;
    const dish = p.game.dish;
    const size = DISH_SIZES[dish];
    const shake = p.calm ? 0 : Math.max(0, 1 - (t - this.shakeAt) / 0.35) * Math.sin(t * 60) * 5;
    // While the last dish is still being finished, the next plate waits its turn.
    const busy = this.served.some((d) => t - d.at < SLIDE_AT);
    if (!busy) {
      c.save();
      c.translate(x + shake, l.plateY);
      const pop = Math.max(0, 1 - (t - this.squashAt) / 0.22) * (p.calm ? 0 : 1);
      c.scale(s * (1 + pop * 0.05), s * (1 - pop * 0.07));
      drawBase(c, dish);
      c.restore();
    }

    for (const j of this.junk) {
      if (j.held && j.gone === null && !p.game.pan.some((n) => n.midi === j.midi && n.bad)) j.gone = t;
      if (!j.held && j.gone === null && t - j.born > FLIGHT + 0.12) j.gone = t;
    }

    const live = this.layers.filter((x2) => x2.gone === null);
    live.forEach((layer, i) => {
      layer.slot += (i - layer.slot) * 0.3;
    });
    const stackTop = l.plateY - (size.base + size.layer * live.length) * s;
    for (const layer of this.layers) this.drawFlying(c, l, layer, x + shake, l.plateY, s, dish, t, p);
    if (!busy && live.length > 0) {
      c.save();
      c.translate(x + shake, l.plateY);
      c.scale(s, s);
      drawFront(c, dish);
      c.restore();
    }
    this.layers = this.layers.filter((x2) => x2.gone === null || t - x2.gone < 0.4);

    // Whatever shouldn't be in there.
    for (const j of this.junk) {
      const a = (t - j.born) / FLIGHT;
      if (a >= 1 && t - j.born - FLIGHT < 0.05 && this.shakeAt < j.born + FLIGHT) {
        this.shakeAt = t;
        for (let i = 0; i < (p.calm ? 3 : 8); i++)
          this.puff(x + (Math.random() - 0.5) * 50, stackTop, t, '#8F94AD', l.k);
      }
      let jx = lerp(j.fromX, x, clamp(a));
      let jy = lerp(l.h + 30, stackTop, easeOut(clamp(a))) - Math.sin(clamp(a) * Math.PI) * 26 * s;
      let rot = (1 - clamp(a)) * 3 + (j.held ? Math.sin(t * 7) * 0.08 : 0);
      if (j.gone !== null) {
        const g = t - j.gone;
        const dir = j.midi % 2 ? 1 : -1;
        jx += dir * g * 300 * s;
        jy += -260 * s * g + 900 * s * g * g;
        rot += dir * g * 7;
      }
      c.save();
      c.translate(jx, jy);
      c.rotate(rot);
      c.scale(s, s);
      drawJunk(c, j.kind);
      c.restore();
      if (j.held && j.gone === null && a > 1 && !p.calm) {
        // It smells.
        for (const o of [-14, 6, 24]) {
          const w = Math.sin(t * 6 + o) * 4;
          stroke(
            c,
            `M${(x + o * s).toFixed(1)} ${(jy - 44 * s).toFixed(1)}q${(w + 5).toFixed(1)} -7 0 -14q${(-w - 5).toFixed(1)} -7 0 -14`,
            'rgba(110, 150, 70, 0.7)',
            2.4 * s,
          );
        }
      }
    }
    this.junk = this.junk.filter((j) => j.gone === null || t - j.gone < 1);

    // A little steam while something is cooking.
    if (live.length > 0 && !p.calm && Math.random() < 0.07)
      this.particles.push({
        kind: 'steam',
        x: x + (Math.random() - 0.5) * 50 * s,
        y: stackTop,
        vx: (Math.random() - 0.5) * 10,
        vy: -34 * l.k,
        g: 0,
        born: t,
        life: 1.3,
        size: 7 * l.k,
        colour: '#FFFFFF',
      });
  }

  /** One ingredient: in the air, on the stack, or on its way out. */
  private drawFlying(
    c: Ctx,
    l: Layout,
    layer: FlyingLayer,
    x: number,
    plateY: number,
    s: number,
    dish: Dish,
    t: number,
    p: SceneProps,
  ): void {
    const size = DISH_SIZES[dish];
    const y = plateY - (size.base + size.layer * layer.slot) * s;
    const a = (t - layer.born) / FLIGHT;
    let lx = x;
    let ly = y;
    let sx = 1;
    let sy = 1;
    let rot = 0;
    let alpha = 1;
    if (a < 1) {
      lx = lerp(layer.fromX, x, easeInOut(a));
      ly = lerp(l.h + 26, y, easeOut(a)) - Math.sin(a * Math.PI) * 30 * s;
      rot = (1 - a) * (layer.fromX < x ? -0.9 : 0.9);
      const grow = lerp(0.55, 1, a);
      sx = grow;
      sy = grow;
    } else {
      if (!layer.landed) {
        layer.landed = true;
        this.squashAt = t;
        if (!p.calm)
          this.burst(
            'crumb',
            x,
            y,
            t,
            6,
            [ROLE_COLOURS[layer.role], lighter(ROLE_COLOURS[layer.role], 0.4)],
            3 * s,
            95 * s,
          );
      }
      const q = clamp((t - layer.born - FLIGHT) / 0.24);
      const wob = p.calm ? 0 : Math.sin(q * Math.PI * 2) * (1 - q);
      sx = 1 + wob * 0.12;
      sy = 1 - wob * 0.2;
    }
    if (layer.gone !== null) {
      const g = (t - layer.gone) / 0.4;
      ly -= Math.sin(clamp(g) * Math.PI * 0.6) * 34 * s;
      alpha = 1 - clamp(g);
      rot = g * 0.5;
    }
    c.save();
    c.globalAlpha = alpha;
    c.translate(lx, ly);
    c.rotate(rot);
    c.scale(s * sx, s * sy);
    drawLayer(c, dish, layer.role, p.names ? layer.name : null);
    c.restore();
  }

  /** Finished dishes: topped off on the worktop, then over to the customer and eaten. */
  private drawServed(c: Ctx, l: Layout, t: number, p: SceneProps, onCounter: boolean): void {
    for (const d of this.served) {
      const since = t - d.at;
      const slide = clamp((since - SLIDE_AT) / SLIDE);
      // On the counter it's behind the bubbles and the chef; before that it's in front.
      if (slide >= 1 !== onCounter) continue;
      const s0 = this.dishScale(l);
      const s1 = Math.min(s0, l.guest * 0.62);
      const e = easeInOut(slide);
      const tx = l.seatX(d.seat) + (l.beside ? 0 : 0);
      const x = lerp(l.w / 2, tx, e);
      const y = lerp(l.plateY, l.counterY + 9 * l.k, e) - Math.sin(slide * Math.PI) * 46 * l.k;
      const s = lerp(s0, s1, e);
      const size = DISH_SIZES[d.dish];
      const eaten = since < BITE_AT ? 0 : Math.floor((since - BITE_AT) / BITE) + 1;
      const gone = eaten > d.layers.length + 1;
      if (gone && !d.paid) {
        d.paid = true;
        this.pay(l, d, t, p);
      }
      const fade = gone ? 1 - clamp((since - BITE_AT - BITE * (d.layers.length + 1)) / 0.35) : 1;
      if (fade <= 0) continue;

      if (since >= TOP_AT && !d.topped) {
        d.topped = true;
        this.squashAt = t;
        const topY = y - (size.base + size.layer * d.layers.length) * s;
        if (!p.calm) {
          const colours = d.mood === 'happy' ? ['#FFC23D', '#FFE08A', '#FF8A3D'] : ['#5AB8FF', '#BFE3FF', '#A98BFF'];
          this.burst('star', x, topY, t, 14, colours, 8 * l.k, 210 * l.k);
          this.particles.push({
            kind: 'ring',
            x,
            y: topY + 20 * s,
            vx: 0,
            vy: 0,
            g: 0,
            born: t,
            life: 0.45,
            size: 90 * l.k,
            colour: colours[0]!,
          });
        }
      }
      if (eaten > d.bites) {
        d.bites = eaten;
        if (!p.calm && eaten <= d.layers.length + 1) {
          const role = d.layers[d.layers.length + 1 - eaten]?.role;
          const colour = role ? ROLE_COLOURS[role] : '#FFE0A8';
          this.burst('crumb', x, y - 40 * s, t, 7, [colour, lighter(colour, 0.5)], 3.4 * l.k, 110 * l.k);
        }
      }

      c.save();
      c.globalAlpha = fade;
      c.translate(x, y);
      const tilt = slide > 0 && slide < 1 ? Math.sin(slide * Math.PI) * 0.12 * Math.sign(tx - l.w / 2 || 1) : 0;
      c.rotate(tilt);
      c.scale(s, s);
      if (!gone) drawBase(c, d.dish);
      else oval(c, 0, -2, 62, 10.5, '#FFFFFF');
      c.restore();
      // The topping goes first, then the layers from the top.
      const left = d.layers.slice(0, Math.max(0, d.layers.length - Math.max(0, eaten - 1)));
      left.forEach((layer) => {
        if (slide > 0) {
          c.save();
          c.translate(x, y);
          c.rotate(tilt);
          c.scale(s, s);
          c.translate(0, -(size.base + size.layer * d.layers.indexOf(layer)));
          drawLayer(c, d.dish, layer.role, p.names ? layer.name : null);
          c.restore();
        } else {
          layer.slot += (d.layers.indexOf(layer) - layer.slot) * 0.4;
          this.drawFlying(c, l, layer, x, y, s, d.dish, t, p);
        }
      });
      c.save();
      c.globalAlpha = fade;
      c.translate(x, y);
      c.rotate(tilt);
      c.scale(s, s);
      if (left.length > 0) drawFront(c, d.dish);
      if (since > TOP_AT - 0.16 && eaten === 0) {
        const drop = clamp((since - TOP_AT + 0.16) / 0.16);
        c.translate(0, -(size.base + size.layer * d.layers.length) - (1 - drop * drop) * 70);
        drawTopping(c, d.dish, d.mood);
      }
      c.restore();
    }
    this.served = this.served.filter((d) => t - d.at < 3.2);
  }

  /** The chef and the tip jar: never tiny on a phone, never taller than a short worktop allows. */
  private propSize(l: Layout): number {
    return Math.min(Math.max(0.8, l.k * 0.93), (l.h - l.workY) / 85);
  }

  private jarAt(l: Layout): { x: number; y: number; s: number } {
    const x = Math.min(l.w - 46 * l.k, l.w / 2 + 190 * l.k);
    return { x: Math.max(x, l.w * 0.84 - 60 * l.k), y: l.plateY + 6 * l.k, s: this.propSize(l) };
  }

  private pay(l: Layout, d: ServedDish, t: number, p: SceneProps): void {
    const from = { x: l.seatX(d.seat), y: l.counterY - 20 * l.k };
    const to = this.jarAt(l);
    const n = Math.min(6, Math.max(3, Math.round(d.coins / 3)));
    for (let i = 0; i < n; i++)
      this.particles.push({
        kind: 'coin',
        x: from.x + (i - n / 2) * 9 * l.k,
        y: from.y,
        vx: 0,
        vy: 0,
        g: 0,
        born: t + i * 0.07,
        life: 0.55,
        size: 8 * l.k,
        colour: '#FFC23D',
        to: { x: to.x, y: to.y - 46 * to.s },
      });
    this.say(from.x, l.counterY - 60 * l.guest, `+${d.coins}`, '#FFE08A', 22 * l.k, t + 0.05, 1);
    if (!p.calm) for (let i = 0; i < 3; i++) this.floatHeart(l, d, t + i * 0.12);
  }

  private floatHeart(l: Layout, d: ServedDish, t: number): void {
    this.particles.push({
      kind: 'heart',
      x: l.seatX(d.seat) + (Math.random() - 0.5) * 60 * l.guest,
      y: l.counterY - 100 * l.guest,
      vx: (Math.random() - 0.5) * 24,
      vy: -55 * l.k,
      g: 0,
      born: t,
      life: 1,
      size: (7 + Math.random() * 5) * l.k,
      colour: d.mood === 'happy' ? '#FF7AA2' : '#7FA8FF',
    });
  }

  /** The tip jar fills up over the shift. */
  private drawJar(c: Ctx, l: Layout, t: number, p: SceneProps): void {
    const { x, y, s } = this.jarAt(l);
    // Coins count once they've landed.
    const flying = this.served.reduce(
      (n, d) => n + (t - d.at < BITE_AT + BITE * (d.layers.length + 1) + 0.5 ? d.coins : 0),
      0,
    );
    this.coinsShown += (p.game.coins - flying - this.coinsShown) * 0.2;
    const full = clamp(this.coinsShown / (p.game.total * 13));
    this.jar += (full - this.jar) * 0.15;
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    oval(c, 0, 1, 30, 6, 'rgba(27, 31, 59, 0.18)');
    box(c, -26, -56, 52, 57, 12, 'rgba(214, 240, 251, 0.75)');
    c.save();
    c.beginPath();
    c.roundRect(-23, -53, 46, 51, 10);
    c.clip();
    const rows = Math.ceil(this.jar * 9);
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < 4; i++) {
        const cx = -17 + i * 11.5 + (r % 2 ? 4 : 0);
        const cy = -5 - r * 5.2;
        oval(c, cx, cy + 1.6, 7.5, 3.6, '#D98E12');
        oval(c, cx, cy, 7.5, 3.6, '#FFC23D');
        oval(c, cx - 1, cy - 0.6, 4.2, 1.7, '#FFE08A');
      }
    c.restore();
    box(c, -21, -50, 6, 36, 3, 'rgba(255,255,255,0.7)');
    box(c, -29, -62, 58, 9, 4, '#E8F6FC');
    box(c, -17, -36, 34, 17, 4, '#FFFDF6');
    c.font = `800 11px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = INK;
    c.fillText('TIPS', 0, -27);
    c.restore();
  }

  /** The player's own character, in a chef's hat. */
  private drawChef(c: Ctx, l: Layout, t: number, p: SceneProps): void {
    const look = parseAvatar(p.avatar);
    const joy = t - this.chefJoy;
    const oops = t - this.chefOops;
    const happy = joy > 0 && joy < 1.1;
    const sorry = oops > 0 && oops < 0.9;
    const s = this.propSize(l);
    const x = Math.max(46 * l.k, Math.min(l.w / 2 - 190 * l.k, l.w * 0.16 + 60 * l.k));
    const jump = happy && !p.calm ? Math.abs(Math.sin(joy * 8.5)) * 20 * (1 - joy / 1.1) : 0;
    const bob = p.calm ? 0 : Math.sin(t * 3) * 1.6;
    oval(c, x, l.plateY + 9 * l.k, 34 * s, 7 * s, 'rgba(27, 31, 59, 0.18)');
    c.save();
    c.translate(x, l.plateY + 9 * l.k - (jump + 1) * s);
    c.scale(s * (1 + bob * 0.006), s * (1 - bob * 0.008));
    c.rotate(sorry && !p.calm ? Math.sin(oops * 34) * 0.06 : 0);
    // Body: the avatar's shape, 100 units across in its own drawing.
    c.save();
    c.scale(0.86, 0.86);
    c.translate(-50, -92);
    c.fillStyle = look.colour;
    if (look.shape === 'round') oval(c, 50, 52, 40, 40, look.colour);
    else if (look.shape === 'square') box(c, 12, 14, 76, 76, 26, look.colour);
    else shape(c, AVATAR_PATHS[look.shape], look.colour);
    // Apron.
    c.save();
    c.beginPath();
    if (look.shape === 'round') c.arc(50, 52, 40, 0, Math.PI * 2);
    else c.roundRect(12, 14, 76, 78, 30);
    c.clip();
    shape(c, 'M24 74C40 68 60 68 76 74L80 96L20 96z', '#17102C');
    stroke(c, 'M24 74C40 68 60 68 76 74', '#FF3D81', 3);
    c.restore();
    if (happy) stroke(c, 'M32 50q6-8 12 0M56 50q6-8 12 0', INK, 4.5);
    else if (sorry) {
      stroke(c, 'M33 45l9 5l-9 5M67 45l-9 5l9 5', INK, 4);
    } else {
      const lx = Math.sin(t * 0.7) * 1.5 + 1.5;
      for (const ex of [38, 62]) {
        oval(c, ex + lx, 50, 6, 6, INK);
        oval(c, ex + 2 + lx, 48, 2, 2, '#fff');
      }
    }
    const fire = p.game.streak >= FIRE;
    if (fire) {
      // Shades on. They've earned it.
      shape(
        c,
        'M26 42L48 44C48 56 44 59 38 58C30 57 26 51 26 42zM74 42L52 44C52 56 56 59 62 58C70 57 74 51 74 42z',
        '#17102C',
      );
      stroke(c, 'M46 45L54 45', '#17102C', 4);
      stroke(c, 'M31 46L38 53M57 46L64 53', '#FF7BB0', 2.6);
    }
    oval(c, 28, 62, 5, 5, 'rgba(255,255,255,0.35)');
    oval(c, 72, 62, 5, 5, 'rgba(255,255,255,0.35)');
    if (happy) {
      shape(c, 'M41 60Q50 64 59 60Q58 73 50 73Q42 73 41 60z', INK);
    } else if (sorry) stroke(c, 'M43 67q7-6 14 0', INK, 4.5);
    else stroke(c, 'M42 62q8 7 16 0', INK, 4.5);
    // The hat.
    c.translate(50, 20 - (happy ? jump * 0.3 : 0));
    c.rotate(-0.07);
    if (fire) {
      for (const [colour, size] of [
        ['#FF3D3D', 1],
        ['#FF8A1F', 0.7],
        ['#FFE05A', 0.4],
      ] as const) {
        const lick = p.calm ? 0 : Math.sin(t * 13 + size * 5) * 4;
        shape(
          c,
          `M${-24 * size}-34C${-22 * size}-52 ${-6 * size}-54 ${lick.toFixed(1)} ${(-40 - 42 * size).toFixed(1)}C${8 * size}-56 ${24 * size}-52 ${24 * size}-34z`,
          colour,
        );
      }
    }
    oval(c, -17, -21, 16, 15, '#FFFFFF');
    oval(c, 17, -21, 16, 15, '#FFFFFF');
    oval(c, 0, -29, 19, 17, '#FFFFFF');
    box(c, -22, -20, 44, 23, 4, '#FFFFFF');
    stroke(c, 'M-9-16L-9-3M0-18L0-3M9-16L9-3', '#DDE2EE', 2.4);
    box(c, -24, -3, 48, 10, 4, '#EEF1F8');
    c.restore();
    c.restore();
  }

  // ---------------------------------------------------------- particles

  private drawParticles(c: Ctx, l: Layout, t: number, dt: number, p: SceneProps): void {
    // Notes float up from anyone humming.
    for (const [id, until] of this.humming) {
      const cust = p.game.customers.find((x) => x.id === id);
      if (!cust || until < t) {
        this.humming.delete(id);
        continue;
      }
      if (!p.calm && Math.random() < dt * 4)
        this.particles.push({
          kind: 'note',
          x: l.seatX(cust.seat) + (Math.random() < 0.5 ? -1 : 1) * 46 * l.guest,
          y: l.counterY - 80 * l.guest,
          vx: (Math.random() - 0.5) * 30,
          vy: -42 * l.k,
          g: 0,
          born: t,
          life: 1.1,
          size: 11 * l.k,
          colour: ['#A98BFF', '#FF7AA2', '#5AB8FF'][id % 3]!,
        });
    }
    this.particles = this.particles.filter((q) => t - q.born < q.life);
    for (const q of this.particles) {
      const a = (t - q.born) / q.life;
      if (a < 0) continue;
      q.vy += q.g * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      c.save();
      switch (q.kind) {
        case 'puff':
          c.globalAlpha = (1 - a) * 0.75;
          oval(c, q.x, q.y, q.size * (0.7 + a), q.size * (0.7 + a), q.colour);
          break;
        case 'steam':
          c.globalAlpha = Math.sin(a * Math.PI) * 0.42;
          oval(c, q.x + Math.sin(a * 6) * 5, q.y, q.size * (0.8 + a), q.size * (0.8 + a), q.colour);
          break;
        case 'star':
          c.globalAlpha = 1 - a * a;
          star(c, q.x, q.y, q.size * (1 - a * 0.5), q.colour, a * 3);
          break;
        case 'heart':
          c.globalAlpha = 1 - a * a;
          heart(c, q.x + Math.sin(a * 7) * 5, q.y, q.size, q.colour);
          break;
        case 'note':
          c.globalAlpha = Math.sin(Math.min(1, a * 1.3) * Math.PI * 0.75);
          musicNote(c, q.x + Math.sin(a * 6) * 6, q.y, q.size, q.colour);
          break;
        case 'crumb':
          c.globalAlpha = 1 - a * a;
          oval(c, q.x, q.y, q.size, q.size, q.colour);
          break;
        case 'ring':
          c.globalAlpha = (1 - a) * 0.8;
          c.beginPath();
          c.arc(q.x, q.y, q.size * easeOut(a), 0, Math.PI * 2);
          c.strokeStyle = q.colour;
          c.lineWidth = 7 * (1 - a) + 1;
          c.stroke();
          break;
        case 'coin': {
          const e = easeInOut(a);
          const x = lerp(q.x, q.to!.x, e);
          const y = lerp(q.y, q.to!.y, e) - Math.sin(a * Math.PI) * 60 * l.k;
          const flip = Math.abs(Math.cos(a * 12));
          oval(c, x, y, q.size * Math.max(0.2, flip), q.size, '#D98E12');
          oval(c, x, y - 1, q.size * Math.max(0.15, flip) * 0.86, q.size * 0.86, '#FFC23D');
          break;
        }
        case 'text': {
          const pop = easeBack(Math.min(1, a * 6));
          c.globalAlpha = a > 0.75 ? (1 - a) * 4 : 1;
          c.translate(clamp(q.x, 60, l.w - 60), Math.max(q.size, q.y));
          c.scale(pop, pop);
          c.font = `800 ${q.size}px ${FONT}`;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.lineJoin = 'round';
          c.strokeStyle = INK;
          c.lineWidth = q.size * 0.24;
          c.strokeText(q.text!, 0, 0);
          c.fillStyle = q.colour;
          c.fillText(q.text!, 0, 0);
          break;
        }
      }
      c.restore();
    }
  }

  /** Which customer is at this point of the canvas (tap one to see their recipe). */
  customerAt(x: number, y: number, game: ChefGame): Customer | null {
    const l = this.layout;
    if (!l || y > l.counterY + 10) return null;
    const near = game.waiting
      .map((c) => ({ c, d: Math.abs(x - l.seatX(c.seat) - (l.beside ? 40 * l.guest : 0)) }))
      .sort((a, b) => a.d - b.d)[0];
    return near && near.d < (l.beside ? 130 : 75) * l.guest ? near.c : null;
  }
}

/** A customer on their own, for the level pictures. */
export function paintGuest(c: Ctx, guest: Guest, mood: number): void {
  const pose: GuestPose = {
    t: 0.4,
    mood,
    mouth: mood > 0.6 ? 'open' : mood < 0 ? 'frown' : 'smile',
    joy: mood > 0.6,
    lookX: 0,
    lookY: 0,
    cheer: 0,
  };
  drawGuest(c, guest, pose);
  drawPaws(c, guest, pose);
}
