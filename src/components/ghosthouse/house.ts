/**
 * The haunted house itself: wallpaper, floors and furniture for each room.
 * Everything is drawn in units (the stage is 10 units tall) with the floor at
 * y = 0 and up being negative, so it scales to any screen.
 */
import type { RoomId } from '../../music/ghosthouse';

const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

type PropId =
  | 'window'
  | 'portrait'
  | 'clock'
  | 'books'
  | 'armchair'
  | 'plant'
  | 'pans'
  | 'stove'
  | 'plates'
  | 'armour'
  | 'bust'
  | 'cot'
  | 'horse'
  | 'mobile'
  | 'piano'
  | 'harp'
  | 'stand'
  | 'trunk'
  | 'dummy'
  | 'boxes'
  | 'column'
  | 'banner'
  | 'chandelier'
  | 'table'
  | 'web'
  | 'globe';

export interface Room {
  wall: string;
  /** Wallpaper motif colour. */
  motif: string;
  paper: 'damask' | 'stripes' | 'tiles' | 'stars' | 'planks' | 'diamonds';
  panel: string;
  floor: string;
  accent: string;
  props: readonly PropId[];
}

export const ROOMS: Record<RoomId, Room> = {
  hall: {
    wall: '#3B4654',
    motif: '#475565',
    paper: 'damask',
    panel: '#2A222E',
    floor: '#4A3A40',
    accent: '#8E2F3A',
    props: ['window', 'portrait', 'clock', 'plant', 'portrait', 'window', 'armchair', 'web'],
  },
  library: {
    wall: '#2C4A46',
    motif: '#365A54',
    paper: 'stripes',
    panel: '#33222A',
    floor: '#4A342F',
    accent: '#8A5A2A',
    props: ['books', 'window', 'globe', 'books', 'armchair', 'books', 'portrait', 'clock'],
  },
  kitchen: {
    wall: '#5C6E66',
    motif: '#4A5A53',
    paper: 'tiles',
    panel: '#2F3A3C',
    floor: '#4E4644',
    accent: '#9A3B2E',
    props: ['pans', 'stove', 'window', 'plates', 'table', 'pans', 'web', 'plates'],
  },
  gallery: {
    wall: '#5A2A34',
    motif: '#6C3640',
    paper: 'diamonds',
    panel: '#2C1820',
    floor: '#40282E',
    accent: '#A87A2E',
    props: ['portrait', 'bust', 'portrait', 'armour', 'window', 'portrait', 'plant', 'bust'],
  },
  nursery: {
    wall: '#5A4A66',
    motif: '#75627F',
    paper: 'stars',
    panel: '#3E3048',
    floor: '#54424E',
    accent: '#A65A72',
    props: ['mobile', 'horse', 'window', 'boxes', 'cot', 'portrait', 'mobile', 'plant'],
  },
  music: {
    wall: '#2C4454',
    motif: '#365264',
    paper: 'damask',
    panel: '#241E2C',
    floor: '#4C3634',
    accent: '#9A7434',
    props: ['piano', 'window', 'stand', 'portrait', 'harp', 'chandelier', 'stand', 'bust'],
  },
  attic: {
    wall: '#4A3F3C',
    motif: '#3A302E',
    paper: 'planks',
    panel: '#2A2222',
    floor: '#46362F',
    accent: '#5F7A3A',
    props: ['trunk', 'window', 'dummy', 'web', 'boxes', 'clock', 'trunk', 'globe'],
  },
  ballroom: {
    wall: '#3E2444',
    motif: '#502E58',
    paper: 'damask',
    panel: '#1C1226',
    floor: '#48344A',
    accent: '#A02C3C',
    props: ['column', 'window', 'banner', 'chandelier', 'column', 'armour', 'banner', 'portrait'],
  },
};

/** Room between props, in units. */
const PROP_GAP = 4.3;
/** Height of the wood panelling. */
const PANEL = 2.5;

/** Always the same number (0–1) for the same place, so the house doesn't shuffle itself. */
export const fixed = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Wallpaper, one repeat, drawn once per room and size. */
const papers = new Map<string, HTMLCanvasElement>();
function paperTile(room: Room, u: number): HTMLCanvasElement {
  const key = `${room.wall}${room.paper}${Math.round(u)}`;
  let c = papers.get(key);
  if (c) return c;
  if (papers.size > 12) papers.clear();
  const size = Math.max(8, Math.round(u * 1.6));
  c = document.createElement('canvas');
  c.width = c.height = size;
  papers.set(key, c);
  const g = c.getContext('2d')!;
  g.fillStyle = room.wall;
  g.fillRect(0, 0, size, size);
  g.scale(size, size);
  g.fillStyle = g.strokeStyle = room.motif;
  if (room.paper === 'stripes') {
    g.fillRect(0, 0, 0.25, 1);
    g.fillRect(0.5, 0, 0.25, 1);
    g.fillRect(0.36, 0, 0.03, 1);
    g.fillRect(0.86, 0, 0.03, 1);
  } else if (room.paper === 'tiles') {
    g.lineWidth = 0.035;
    for (const k of [0, 0.5]) {
      g.strokeRect(0, k, 1, 0.5);
      g.beginPath();
      g.moveTo(k ? 0.25 : 0.75, k);
      g.lineTo(k ? 0.25 : 0.75, k + 0.5);
      g.stroke();
    }
  } else if (room.paper === 'stars') {
    for (const [x, y, r] of [
      [0.25, 0.25, 0.1],
      [0.75, 0.72, 0.07],
      [0.72, 0.2, 0.025],
      [0.2, 0.75, 0.03],
    ] as const) {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU - Math.PI / 2;
        const q = i % 2 ? r * 0.45 : r;
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      g.fill();
    }
  } else if (room.paper === 'planks') {
    g.lineWidth = 0.03;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(i / 4, 0);
      g.lineTo(i / 4, 1);
      g.stroke();
      g.fillRect(i / 4 + 0.11, 0.2 + ((i * 0.37) % 0.7), 0.03, 0.03);
    }
  } else if (room.paper === 'diamonds') {
    g.lineWidth = 0.03;
    g.beginPath();
    g.moveTo(0.5, 0);
    g.lineTo(1, 0.5);
    g.lineTo(0.5, 1);
    g.lineTo(0, 0.5);
    g.closePath();
    g.stroke();
    for (const [x, y] of [
      [0.5, 0.5],
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      g.beginPath();
      g.arc(x, y, 0.06, 0, TAU);
      g.fill();
    }
  } else {
    // Damask: a curly leaf shape, with a half-dropped repeat.
    const leaf = (x: number, y: number) => {
      g.save();
      g.translate(x, y);
      g.beginPath();
      g.moveTo(0, -0.24);
      g.bezierCurveTo(0.2, -0.08, 0.16, 0.12, 0, 0.22);
      g.bezierCurveTo(-0.16, 0.12, -0.2, -0.08, 0, -0.24);
      g.fill();
      g.lineWidth = 0.032;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(s * 0.17, 0.12, 0.075, 0, TAU * 0.72);
        g.stroke();
      }
      g.restore();
    };
    leaf(0.25, 0.25);
    leaf(0.75, 0.75);
  }
  return c;
}

/** Back wall, panelling and floor, for a camera at `cam` units on a stage `w` units wide. */
export function drawWalls(ctx: Ctx, room: Room, cam: number, w: number, floorY: number, u: number): void {
  // Wallpaper, drawn in pixels so the pattern stays crisp. The wall moves with the floor.
  ctx.save();
  ctx.setTransform(ctx.getTransform().scale(1 / u, 1 / u));
  const tile = paperTile(room, u);
  const s = tile.width;
  const off = -(((cam * u) % s) + s) % s;
  const bottom = (floorY - PANEL) * u;
  for (let x = off; x < w * u; x += s)
    for (let y = bottom - s; y > -s; y -= s) ctx.drawImage(tile, Math.round(x), Math.round(y), s + 1, s + 1);
  ctx.restore();

  // Coving at the top, and shadow gathering under it.
  const g = ctx.createLinearGradient(0, 0, 0, 4);
  g.addColorStop(0, 'rgba(10, 5, 35, 0.75)');
  g.addColorStop(1, 'rgba(10, 5, 35, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, 4);
  ctx.fillStyle = room.panel;
  ctx.fillRect(0, 0, w, 0.28);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(0, 0.28, w, 0.06);

  // Wood panels.
  const top = floorY - PANEL;
  ctx.fillStyle = room.panel;
  ctx.fillRect(0, top, w, PANEL);
  const pw = 1.9;
  for (let i = Math.floor(cam / pw); i * pw - cam < w; i++) {
    const x = i * pw - cam;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(x + 0.18, top + 0.5, pw - 0.36, PANEL - 1.0);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(x + 0.18, top + 0.5, pw - 0.36, 0.07);
    ctx.fillRect(x + 0.18, top + 0.5, 0.07, PANEL - 1.0);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(x + 0.18, top + PANEL - 0.55, pw - 0.36, 0.06);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(0, top, w, 0.07);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.fillRect(0, top + 0.22, w, 0.06);

  // Floorboards, fanning out towards the front.
  const deep = 10 - floorY;
  const fl = ctx.createLinearGradient(0, floorY, 0, 10);
  fl.addColorStop(0, room.floor);
  fl.addColorStop(1, '#1D1030');
  ctx.fillStyle = fl;
  ctx.fillRect(0, floorY, w, deep);
  ctx.strokeStyle = 'rgba(15, 6, 30, 0.4)';
  ctx.lineWidth = 0.05;
  const mid = w / 2;
  for (let i = Math.floor((cam - 4) / 1.1); i * 1.1 - cam < w + 4; i++) {
    const x = i * 1.1 - cam;
    ctx.beginPath();
    ctx.moveTo(x, floorY);
    ctx.lineTo(mid + (x - mid) * 1.35, 10);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(0, floorY - 0.12, w, 0.16);
  // A long carpet runner to creep along.
  ctx.fillStyle = room.accent;
  ctx.globalAlpha = 0.5;
  ctx.fillRect(0, floorY + 0.22, w, 0.75);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#8A7A58';
  ctx.fillRect(0, floorY + 0.29, w, 0.05);
  ctx.fillRect(0, floorY + 0.84, w, 0.05);
  ctx.globalAlpha = 1;
}

/** A pool of moonlight from a window, for the lighting. */
export interface LightSpot {
  x: number;
  y: number;
  r: number;
  strength: number;
}

export interface HouseView {
  cam: number;
  w: number;
  floorY: number;
  t: number;
  /** Where the hero is, so the portraits can watch. */
  heroX: number;
  /** 0–1: lightning outside. */
  flash: number;
  /** Places (in units) where nothing should stand, like doors. */
  keepClear: readonly { from: number; to: number }[];
}

/** Furniture along the wall. Returns the light it gives off. */
export function drawProps(ctx: Ctx, room: Room, v: HouseView): LightSpot[] {
  const lights: LightSpot[] = [];
  const first = Math.floor(v.cam / PROP_GAP) - 1;
  for (let i = first; i * PROP_GAP - v.cam < v.w + 3; i++) {
    const at = i * PROP_GAP + (fixed(i) - 0.5) * 0.7;
    if (v.keepClear.some((k) => at > k.from - 1.4 && at < k.to + 1.4)) continue;
    const id = room.props[((i % room.props.length) + room.props.length) % room.props.length]!;
    ctx.save();
    ctx.translate(at - v.cam, v.floorY);
    const light = PROPS[id](ctx, room, {
      t: v.t,
      n: i,
      look: Math.max(-1, Math.min(1, (v.heroX - at) / 3)),
      flash: v.flash,
    });
    ctx.restore();
    if (light) lights.push({ ...light, x: light.x + at - v.cam, y: light.y + v.floorY });
  }
  return lights;
}

/** What earlier visitors left on the walls. */
const SCRAWLS = [
  'GET OUT',
  'it heard you',
  'one star. would not haunt again',
  'nice hat',
  'DON’T LOOK UP',
  'still here. send snacks',
  'shhh',
  'THEY LIE',
  'day 412',
  'behind you',
  'wifi: none',
  'too loud',
] as const;

/** Scratches, cracks and messages between the furniture. */
export function drawScrawls(ctx: Ctx, cam: number, w: number, floorY: number): void {
  const gap = 5.6;
  for (let i = Math.floor(cam / gap) - 1; i * gap - cam < w + 4; i++) {
    const x = i * gap + 2.2 + fixed(i * 2.7) * 1.4 - cam;
    const y = floorY - 3.6 - fixed(i * 5.1) * 2.6;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((fixed(i * 1.3) - 0.5) * 0.22);
    const kind = ((i % 3) + 3) % 3;
    if (kind === 0) {
      ctx.fillStyle = 'rgba(236, 226, 200, 0.85)';
      ctx.font = "700 0.5px 'Bricolage Grotesque', system-ui, sans-serif";
      ctx.textAlign = 'center';
      const at = Math.floor(i / 3);
      const text = SCRAWLS[((at % SCRAWLS.length) + SCRAWLS.length) % SCRAWLS.length]!;
      // Each letter a little off, like something scratched in a hurry.
      const letters = [...text];
      const size = letters.length > 14 ? 0.3 : 0.46;
      letters.forEach((c, k) => {
        ctx.save();
        ctx.translate((k - (letters.length - 1) / 2) * size * 0.95, (fixed(i + k * 3) - 0.5) * 0.12);
        ctx.rotate((fixed(i + k) - 0.5) * 0.3);
        ctx.scale(size / 0.42, (size / 0.42) * (1 + fixed(k + i) * 0.25));
        ctx.fillText(c, 0, 0);
        ctx.restore();
      });
    } else if (kind === 1) {
      // Four claws, once.
      ctx.fillStyle = 'rgba(6, 4, 12, 0.75)';
      for (let k = 0; k < 4; k++) {
        const top = -0.9 + fixed(i + k) * 0.25;
        ctx.beginPath();
        ctx.moveTo(k * 0.3, top);
        ctx.quadraticCurveTo(k * 0.3 - 0.22, 0, k * 0.3 - 0.5, 1.1 - fixed(i * 2 + k) * 0.4);
        ctx.quadraticCurveTo(k * 0.3 - 0.1, 0, k * 0.3, top);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = 'rgba(6, 4, 12, 0.7)';
      ctx.lineWidth = 0.05;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -1.2);
      for (let k = 1; k < 6; k++) ctx.lineTo((fixed(i * 7 + k) - 0.5) * 0.9, -1.2 + k * 0.45);
      ctx.moveTo((fixed(i * 7 + 2) - 0.5) * 0.9, -0.3);
      ctx.lineTo(0.8, 0.1);
      ctx.lineTo(1.0, 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** The house's own eye, opening in the wallpaper. `look` -1 to 1; `wide` = it saw you. */
export function drawEye(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  open: number,
  look: number,
  wide: boolean,
  t: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  const lid = open * 0.72;
  const almond = (k: number) => {
    ctx.beginPath();
    ctx.moveTo(-1.05 * k, 0);
    ctx.quadraticCurveTo(0, -lid * 1.75 * k - 0.02, 1.05 * k, 0);
    ctx.quadraticCurveTo(0, lid * 1.55 * k + 0.02, -1.05 * k, 0);
    ctx.closePath();
  };
  // The wall creases around it, even when it's shut.
  ctx.strokeStyle = 'rgba(6, 4, 12, 0.6)';
  ctx.lineWidth = 0.035;
  for (const k of [1.14, 1.3]) {
    almond(k);
    ctx.stroke();
  }
  almond(1.05);
  ctx.fillStyle = '#0B0710';
  ctx.fill();
  if (open > 0.03) {
    almond(0.98);
    ctx.save();
    ctx.clip();
    const white = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1.05);
    white.addColorStop(0, '#F3EBC9');
    white.addColorStop(1, '#8E5A4A');
    ctx.fillStyle = white;
    ctx.fillRect(-1.1, -1.4, 2.2, 2.8);
    ctx.strokeStyle = 'rgba(180, 30, 30, 0.7)';
    ctx.lineWidth = 0.02;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + fixed(i);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 1.05, Math.sin(a) * 0.8);
      ctx.quadraticCurveTo(Math.cos(a + 0.25) * 0.8, Math.sin(a + 0.25) * 0.6, Math.cos(a) * 0.55, Math.sin(a) * 0.45);
      ctx.stroke();
    }
    const px = look * 0.42;
    const iris = ctx.createRadialGradient(px, 0, 0.05, px, 0, 0.44);
    iris.addColorStop(0, wide ? '#FFE15A' : '#C8FF6B');
    iris.addColorStop(0.7, wide ? '#E0391F' : '#4E8F2A');
    iris.addColorStop(1, '#12200A');
    ctx.fillStyle = iris;
    ctx.beginPath();
    ctx.arc(px, 0, 0.43, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#050308';
    ctx.beginPath();
    ctx.ellipse(px, 0, wide ? 0.05 : 0.1 + Math.sin(t * 2.2) * 0.03, 0.37, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(px - 0.15, -0.17, 0.06, 0, TAU);
    ctx.fill();
    // The lid's shadow.
    const s = ctx.createLinearGradient(0, -lid, 0, 0);
    s.addColorStop(0, 'rgba(5, 3, 8, 0.75)');
    s.addColorStop(1, 'rgba(5, 3, 8, 0)');
    ctx.fillStyle = s;
    ctx.fillRect(-1.1, -1.4, 2.2, 1.4);
    ctx.restore();
  }
  ctx.restore();
}

interface PropInfo {
  t: number;
  n: number;
  look: number;
  flash: number;
}

const rect = (c: Ctx, colour: string, x: number, y: number, w: number, h: number, r = 0.06) => {
  c.fillStyle = colour;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
};
const oval = (c: Ctx, colour: string, x: number, y: number, rx: number, ry = rx, rot = 0) => {
  c.fillStyle = colour;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fill();
};
const line = (c: Ctx, colour: string, width: number, ...pts: [number, number][]) => {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  pts.forEach(([x, y]) => c.lineTo(x, y));
  c.stroke();
};
const shape = (c: Ctx, colour: string, d: string) => {
  let p = shapes.get(d);
  if (!p) shapes.set(d, (p = new Path2D(d)));
  c.fillStyle = colour;
  c.fill(p);
};
const shapes = new Map<string, Path2D>();

const WOOD = '#7A4A3C';
const DARK_WOOD = '#50303A';
const GOLD = '#D9A441';
const BRASS = '#C98B3A';

const PROPS: Record<PropId, (c: Ctx, room: Room, i: PropInfo) => LightSpot | void> = {
  window(c, room, { t, n, flash }) {
    // Arched window with the moon, drifting clouds and the odd bat.
    const arch = new Path2D('M-1.05 -3.1V-6a1.05 1.05 0 0 1 2.1 0V-3.1z');
    c.save();
    c.fillStyle = flash > 0.05 ? '#DDE6FF' : '#1C2A66';
    c.fill(arch);
    c.clip(arch);
    if (flash <= 0.05) {
      const sky = c.createLinearGradient(0, -7, 0, -3);
      sky.addColorStop(0, '#131A4A');
      sky.addColorStop(1, '#4A5CB0');
      c.fillStyle = sky;
      c.fillRect(-1.1, -7.2, 2.2, 4.2);
    }
    oval(c, 'rgba(255, 244, 200, 0.18)', 0.25, -5.9, 0.85);
    oval(c, '#FFF4C8', 0.25, -5.9, 0.5);
    oval(c, 'rgba(214, 190, 130, 0.5)', 0.1, -5.8, 0.1);
    oval(c, 'rgba(214, 190, 130, 0.4)', 0.4, -6.05, 0.07);
    for (let k = 0; k < 6; k++) oval(c, '#FFFFFF', fixed(n * 7 + k) * 2 - 1, -3.6 - fixed(n * 9 + k) * 3, 0.022);
    const cloud = ((t * 0.12 + fixed(n)) % 1) * 4 - 2;
    c.globalAlpha = 0.5;
    oval(c, '#8C9BE0', cloud, -5.4, 0.7, 0.16);
    oval(c, '#8C9BE0', cloud + 0.4, -5.52, 0.4, 0.17);
    c.globalAlpha = 1;
    // Bare branches.
    line(c, '#0E1238', 0.09, [-1.1, -3.4], [-0.65, -4.2], [-0.5, -4.9]);
    line(c, '#0E1238', 0.05, [-0.65, -4.2], [-0.2, -4.5], [0.05, -4.5]);
    const bat = ((t * 0.16 + fixed(n * 3)) % 1) * 7 - 3.5;
    const flap = Math.sin(t * 14) * 0.12;
    c.fillStyle = '#0E1238';
    c.beginPath();
    c.moveTo(bat, -5.2);
    c.quadraticCurveTo(bat - 0.16, -5.38 - flap, bat - 0.36, -5.22 - flap);
    c.quadraticCurveTo(bat - 0.2, -5.16, bat, -5.08);
    c.quadraticCurveTo(bat + 0.2, -5.16, bat + 0.36, -5.22 - flap);
    c.quadraticCurveTo(bat + 0.16, -5.38 - flap, bat, -5.2);
    c.fill();
    c.restore();
    c.strokeStyle = room.panel;
    c.lineWidth = 0.18;
    c.stroke(arch);
    c.lineWidth = 0.08;
    c.beginPath();
    c.moveTo(0, -7.05);
    c.lineTo(0, -3.1);
    c.moveTo(-1.05, -4.7);
    c.lineTo(1.05, -4.7);
    c.moveTo(-1.05, -5.95);
    c.lineTo(1.05, -5.95);
    c.stroke();
    rect(c, room.panel, -1.35, -3.15, 2.7, 0.22);
    // Curtains, breathing a little.
    for (const s of [-1, 1]) {
      const b = Math.sin(t * 0.9 + n + s) * 0.07;
      c.fillStyle = room.accent;
      c.beginPath();
      c.moveTo(s * 0.55, -7.25);
      c.quadraticCurveTo(s * (0.9 + b), -5.2, s * (1.2 + b), -4.4);
      c.quadraticCurveTo(s * (0.95 + b), -3.4, s * (0.95 + b), -2.7);
      c.lineTo(s * 1.65, -2.7);
      c.lineTo(s * 1.65, -7.25);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(0, 0, 0, 0.18)';
      c.lineWidth = 0.06;
      for (const q of [1.2, 1.42]) {
        c.beginPath();
        c.moveTo(s * (q - 0.2), -7.2);
        c.quadraticCurveTo(s * q, -5, s * (q + b * 0.5), -2.75);
        c.stroke();
      }
      rect(c, GOLD, s * 1.2 - 0.1 + (s < 0 ? -0.35 : 0), -4.5, 0.55, 0.13);
    }
    line(c, GOLD, 0.1, [-1.85, -7.3], [1.85, -7.3]);
    oval(c, GOLD, -1.9, -7.3, 0.13);
    oval(c, GOLD, 1.9, -7.3, 0.13);
    return { x: 0, y: -4.8, r: 2.6, strength: 0.5 + flash * 0.5 };
  },

  portrait(c, room, { t, n, look }) {
    // Someone from long ago, whose eyes follow you.
    const skin = ['#CDB7E8', '#B7D3C4', '#E3C3B4'][((n % 3) + 3) % 3]!;
    const tall = fixed(n) > 0.5 ? 1 : 0.88;
    c.save();
    c.translate(0, -5.1);
    c.rotate((fixed(n * 5) - 0.5) * 0.1);
    c.scale(tall, 1);
    rect(c, 'rgba(0, 0, 0, 0.3)', -1.0, -1.28, 2.14, 2.76, 0.12);
    rect(c, GOLD, -1.05, -1.4, 2.1, 2.75, 0.14);
    rect(c, '#8F6322', -0.88, -1.23, 1.76, 2.41, 0.08);
    rect(c, '#2C2347', -0.8, -1.15, 1.6, 2.25, 0.05);
    c.save();
    c.beginPath();
    c.rect(-0.8, -1.15, 1.6, 2.25);
    c.clip();
    oval(c, room.accent, 0, 1.15, 0.78, 0.7);
    rect(c, skin, -0.16, 0.2, 0.32, 0.45);
    oval(c, '#F4F0FF', 0, 0.55, 0.36, 0.13);
    oval(c, skin, 0, -0.12, 0.42, 0.52);
    const kind = ((n % 4) + 4) % 4;
    if (kind === 0) {
      rect(c, '#1B1433', -0.38, -1.0, 0.76, 0.5, 0.05);
      rect(c, '#1B1433', -0.58, -0.58, 1.16, 0.12, 0.05);
      line(c, '#3A2A3A', 0.09, [-0.26, 0.14], [0, 0.08], [0.26, 0.14]);
    } else if (kind === 1) {
      oval(c, '#E9E2F5', 0, -0.62, 0.34, 0.3);
      oval(c, '#E9E2F5', -0.36, -0.25, 0.15, 0.3);
      oval(c, '#E9E2F5', 0.36, -0.25, 0.15, 0.3);
    } else if (kind === 2) {
      shape(c, '#6A3B2E', 'M-0.46 -0.1C-0.6 -0.9 0.6 -0.9 0.46 -0.1C0.4 -0.5 -0.1 -0.42 -0.46 -0.1z');
      oval(c, '#6A3B2E', 0, 0.3, 0.3, 0.24);
      oval(c, skin, 0, 0.16, 0.2, 0.14);
    } else {
      shape(c, '#2B2450', 'M-0.48 0.2C-0.7 -1 0.7 -1 0.48 0.2C0.42 -0.6 -0.42 -0.6 -0.48 0.2z');
      oval(c, '#FF9EC4', 0.36, -0.56, 0.13);
    }
    const blink = Math.sin(t * 0.8 + n * 2) > 0.985;
    for (const s of [-1, 1]) {
      oval(c, '#FFFFFF', s * 0.17, -0.16, 0.1, blink ? 0.012 : 0.075);
      if (!blink) oval(c, '#1B1433', s * 0.17 + look * 0.05, -0.15, 0.045);
    }
    if (kind !== 0) line(c, '#5A3550', 0.04, [-0.08, 0.17], [0, 0.19], [0.08, 0.17]);
    c.restore();
    c.fillStyle = 'rgba(255, 255, 255, 0.07)';
    c.beginPath();
    c.moveTo(-0.8, -1.15);
    c.lineTo(-0.1, -1.15);
    c.lineTo(-0.8, 0.6);
    c.fill();
    c.restore();
  },

  clock(c, _room, { t }) {
    rect(c, DARK_WOOD, -0.75, -5.9, 1.5, 5.9, 0.1);
    shape(c, WOOD, 'M-0.9 -5.8Q0 -7.2 0.9 -5.8z');
    oval(c, GOLD, 0, -6.55, 0.13);
    rect(c, WOOD, -0.62, -3.6, 1.24, 2.7, 0.08);
    rect(c, '#1D1433', -0.46, -3.45, 0.92, 2.4, 0.06);
    const a = Math.sin(t * Math.PI) * 0.17;
    const px = Math.sin(a) * 1.9;
    line(c, GOLD, 0.05, [0, -3.4], [px, -3.4 + Math.cos(a) * 1.85]);
    oval(c, GOLD, px, -3.4 + Math.cos(a) * 1.85, 0.24);
    oval(c, '#FFE9A8', px - 0.07, -3.46 + Math.cos(a) * 1.85, 0.07);
    oval(c, GOLD, 0, -4.75, 0.66);
    oval(c, '#FFF6DC', 0, -4.75, 0.56);
    for (let h = 0; h < 12; h++) {
      const q = (h / 12) * TAU;
      oval(c, '#3A2A5C', Math.sin(q) * 0.45, -4.75 - Math.cos(q) * 0.45, h % 3 ? 0.022 : 0.045);
    }
    // Always just before midnight.
    line(c, '#3A2A5C', 0.07, [0, -4.75], [-0.12, -5.05]);
    line(c, '#3A2A5C', 0.045, [0, -4.75], [-0.05 + a * 0.02, -5.18]);
    rect(c, WOOD, -0.95, -0.55, 1.9, 0.55, 0.06);
  },

  books(c, _room, { n }) {
    rect(c, DARK_WOOD, -1.75, -6.7, 3.5, 6.7, 0.08);
    rect(c, '#241833', -1.58, -6.5, 3.16, 6.1, 0.04);
    const spines = ['#C2486E', '#3E7CB8', '#D9943A', '#4C9A78', '#8A6AC8', '#E8DCC0', '#7A3B57'];
    for (let s = 0; s < 5; s++) {
      const y = -0.45 - s * 1.24;
      let x = -1.52;
      let k = 0;
      while (x < 1.35) {
        const r = fixed(n * 31 + s * 17 + k * 3);
        const bw = 0.15 + r * 0.17;
        const bh = 0.72 + fixed(n + s * 5 + k * 11) * 0.36;
        if (r > 0.93 && k > 1) {
          // An ornament instead of a book.
          oval(c, '#F1EAFB', x + 0.22, y - 0.28, 0.2, 0.22);
          oval(c, '#241833', x + 0.15, y - 0.28, 0.05, 0.06);
          oval(c, '#241833', x + 0.29, y - 0.28, 0.05, 0.06);
          x += 0.5;
        } else {
          rect(c, spines[Math.floor(r * 97) % spines.length]!, x, y - bh, bw, bh, 0.03);
          c.fillStyle = 'rgba(255, 235, 170, 0.5)';
          c.fillRect(x + 0.03, y - bh + 0.14, bw - 0.06, 0.05);
          c.fillRect(x + 0.03, y - 0.2, bw - 0.06, 0.05);
          x += bw + 0.02;
        }
        k++;
      }
      rect(c, WOOD, -1.7, y, 3.4, 0.12, 0.02);
    }
    rect(c, WOOD, -1.9, -6.95, 3.8, 0.3, 0.06);
  },

  armchair(c, room) {
    rect(c, DARK_WOOD, -1.05, -0.35, 0.16, 0.35);
    rect(c, DARK_WOOD, 0.9, -0.35, 0.16, 0.35);
    shape(c, room.accent, 'M-1.05 -0.9C-1.3 -3.4 -0.7 -3.75 0 -3.75S1.3 -3.4 1.05 -0.9z');
    c.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (const [x, y] of [
      [-0.45, -3],
      [0.45, -3],
      [0, -2.5],
      [-0.45, -2],
      [0.45, -2],
    ] as const)
      oval(c, 'rgba(0, 0, 0, 0.25)', x, y, 0.07);
    rect(c, 'rgba(255, 255, 255, 0.14)', -0.95, -1.5, 1.9, 0.5, 0.2);
    rect(c, room.accent, -1.45, -1.9, 0.62, 1.6, 0.28);
    rect(c, room.accent, 0.83, -1.9, 0.62, 1.6, 0.28);
    rect(c, 'rgba(255, 255, 255, 0.12)', -1.45, -1.9, 0.62, 0.4, 0.2);
    rect(c, 'rgba(255, 255, 255, 0.12)', 0.83, -1.9, 0.62, 0.4, 0.2);
    rect(c, 'rgba(0, 0, 0, 0.2)', -0.9, -0.95, 1.8, 0.6, 0.05);
  },

  plant(c, _room, { t, n }) {
    // A slightly too lively pot plant.
    const sway = Math.sin(t * 1.1 + n) * 0.08;
    for (let k = -3; k <= 3; k++) {
      const a = k * 0.33 + sway * (1 + Math.abs(k) * 0.3);
      const len = 2.3 - Math.abs(k) * 0.22;
      c.save();
      c.translate(0, -1.2);
      c.rotate(a);
      shape(c, k % 2 ? '#3E8A66' : '#2F6F58', 'M0 0C0.34 -0.7 0.26 -1.5 0 -2.1C-0.26 -1.5 -0.34 -0.7 0 0z');
      line(c, 'rgba(255, 255, 255, 0.16)', 0.035, [0, -0.2], [0, -len + 0.45]);
      c.restore();
    }
    shape(c, '#B0563F', 'M-0.6 -1.3H0.6L0.44 0H-0.44z');
    rect(c, '#C96B50', -0.7, -1.42, 1.4, 0.3, 0.06);
  },

  pans(c, _room, { t, n }) {
    line(c, BRASS, 0.1, [-1.7, -6.3], [1.7, -6.3]);
    [-1.25, -0.4, 0.5, 1.3].forEach((x, k) => {
      const a = Math.sin(t * 1.3 + k + n) * 0.05;
      const r = 0.3 + (k % 2) * 0.13;
      c.save();
      c.translate(x, -6.25);
      c.rotate(a);
      line(c, '#8A8FB0', 0.1, [0, 0], [0, 1.0]);
      oval(c, k % 2 ? BRASS : '#6B7198', 0, 1.0 + r, r);
      oval(c, k % 2 ? '#E0AE5C' : '#8D93B8', -0.05, 0.95 + r, r * 0.72);
      c.restore();
    });
  },

  stove(c, _room, { t }) {
    rect(c, '#2B2745', -1.35, -2.9, 2.7, 2.9, 0.12);
    rect(c, '#3E3960', -1.5, -3.05, 3.0, 0.28, 0.08);
    rect(c, '#2B2745', 0.5, -10, 0.5, 7.0, 0.02);
    rect(c, '#171428', -0.95, -1.85, 1.9, 1.35, 0.2);
    const f = Math.sin(t * 9) * 0.06;
    shape(
      c,
      '#E0674F',
      'M-0.7 -0.6C-0.8 -1.3 -0.4 -1.2 -0.3 -1.6C-0.1 -1.2 0.1 -1.3 0.2 -1.65C0.4 -1.2 0.8 -1.2 0.7 -0.6z',
    );
    oval(c, '#FFC23D', 0, -0.8, 0.4, 0.24 + f);
    line(c, '#4A4570', 0.07, [-0.45, -1.8], [-0.45, -0.55]);
    line(c, '#4A4570', 0.07, [0, -1.8], [0, -0.55]);
    line(c, '#4A4570', 0.07, [0.45, -1.8], [0.45, -0.55]);
    for (const x of [-0.9, -0.3, 0.3, 0.9]) oval(c, BRASS, x, -2.4, 0.13);
    // A cauldron, bubbling green.
    oval(c, '#1C1A33', -0.45, -3.6, 0.72, 0.6);
    oval(c, '#5BD08A', -0.45, -4.02, 0.6, 0.15);
    for (let k = 0; k < 4; k++) {
      const p = (t * 0.6 + k / 4) % 1;
      c.globalAlpha = 1 - p;
      oval(c, '#8CF0B4', -0.75 + fixed(k) * 0.6, -4.1 - p * 1.3, 0.06 + p * 0.07);
    }
    c.globalAlpha = 1;
    return { x: 0, y: -1.2, r: 2.1, strength: 0.6 + f };
  },

  plates(c, _room, { n }) {
    rect(c, DARK_WOOD, -1.5, -6.4, 3.0, 6.4, 0.08);
    rect(c, '#2A2040', -1.32, -6.2, 2.64, 3.3, 0.04);
    for (let s = 0; s < 3; s++) {
      const y = -3.0 - s * 1.08;
      rect(c, WOOD, -1.4, y, 2.8, 0.1, 0.02);
      for (let k = 0; k < 3; k++) {
        const x = -0.88 + k * 0.88;
        oval(c, '#DDE4FA', x, y - 0.42, 0.38, 0.4);
        oval(c, ['#7FA2E0', '#E08A9C', '#7FC8B0'][(k + s + Math.abs(n)) % 3]!, x, y - 0.42, 0.27, 0.29);
        oval(c, '#F2F5FF', x, y - 0.42, 0.2, 0.22);
      }
    }
    rect(c, WOOD, -1.35, -2.65, 1.28, 2.4, 0.05);
    rect(c, WOOD, 0.07, -2.65, 1.28, 2.4, 0.05);
    oval(c, GOLD, -0.2, -1.5, 0.08);
    oval(c, GOLD, 0.2, -1.5, 0.08);
  },

  table(c) {
    rect(c, WOOD, -1.9, -2.2, 3.8, 0.26, 0.06);
    for (const x of [-1.6, 1.36]) rect(c, DARK_WOOD, x, -1.95, 0.26, 1.95, 0.05);
    // A wobbly jelly and a plate of biscuits.
    shape(c, '#FF7AA2', 'M-1.2 -2.2C-1.15 -3 -0.95 -3.1 -0.7 -3.1S-0.25 -3 -0.2 -2.2z');
    oval(c, 'rgba(255, 255, 255, 0.5)', -0.9, -2.8, 0.07, 0.16, 0.3);
    oval(c, '#DDE4FA', 0.8, -2.24, 0.66, 0.1);
    for (const [x, y] of [
      [0.5, -2.36],
      [0.9, -2.36],
      [0.7, -2.52],
    ] as const) {
      oval(c, '#D9943A', x, y, 0.25, 0.12);
      oval(c, '#7A4A2A', x - 0.07, y - 0.04, 0.04);
      oval(c, '#7A4A2A', x + 0.09, y - 0.02, 0.035);
    }
  },

  armour(c, room, { look }) {
    rect(c, '#3A2F55', -0.85, -0.4, 1.7, 0.4, 0.05);
    for (const x of [-0.42, 0.12]) {
      rect(c, '#7E86AA', x, -1.9, 0.32, 1.45, 0.08);
      oval(c, '#A5ACCB', x + 0.16, -1.3, 0.2, 0.15);
      oval(c, '#6A7196', x + 0.2, -0.42, 0.28, 0.12);
    }
    shape(c, '#98A0C2', 'M-0.72 -3.75H0.72L0.5 -1.8H-0.5z');
    shape(c, 'rgba(255, 255, 255, 0.2)', 'M-0.6 -3.7H-0.2L-0.25 -1.9H-0.45z');
    line(c, '#6A7196', 0.05, [0, -3.7], [0, -1.85]);
    oval(c, '#A5ACCB', -0.8, -3.6, 0.32, 0.28);
    oval(c, '#A5ACCB', 0.8, -3.6, 0.32, 0.28);
    line(c, '#7E86AA', 0.26, [-0.86, -3.4], [-0.95, -2.5]);
    line(c, '#7E86AA', 0.26, [0.86, -3.4], [1.02, -2.7]);
    line(c, WOOD, 0.1, [1.15, 0], [1.15, -5.6]);
    shape(c, '#C6CCE4', 'M1.15 -6.4L1.36 -5.6H0.94z');
    shape(c, '#98A0C2', 'M-0.48 -4.1C-0.6 -5.2 0.6 -5.2 0.48 -4.1L0.3 -3.75H-0.3z');
    rect(c, '#1D1433', -0.36, -4.56, 0.72, 0.17, 0.06);
    // Is somebody in there?
    oval(c, '#FFF4C8', -0.14 + look * 0.1, -4.475, 0.05);
    oval(c, '#FFF4C8', 0.14 + look * 0.1, -4.475, 0.05);
    shape(c, room.accent, 'M0 -4.9C-0.2 -5.7 -0.9 -5.7 -1.1 -5.1C-0.7 -5.3 -0.4 -5.1 0 -4.9z');
  },

  bust(c, _room, { look }) {
    shape(c, '#B8B0D0', 'M-0.55 -2.5H0.55L0.45 0H-0.45z');
    rect(c, '#CFC8E4', -0.75, -2.7, 1.5, 0.26, 0.04);
    rect(c, '#A79EC4', -0.7, -0.26, 1.4, 0.26, 0.04);
    shape(c, '#E4DEF2', 'M-0.6 -2.7C-0.6 -3.2 -0.2 -3.2 -0.17 -3.5H0.17C0.2 -3.2 0.6 -3.2 0.6 -2.7z');
    oval(c, '#E4DEF2', 0, -3.95, 0.42, 0.52);
    for (let k = 0; k < 7; k++) oval(c, '#D2CAE6', -0.42 + k * 0.14, -4.28 - Math.sin((k / 6) * Math.PI) * 0.18, 0.14);
    oval(c, '#6D6490', -0.15 + look * 0.04, -3.97, 0.045);
    oval(c, '#6D6490', 0.15 + look * 0.04, -3.97, 0.045);
    oval(c, '#D2CAE6', 0.0, -3.82, 0.06, 0.11);
    line(c, '#6D6490', 0.035, [-0.1, -3.62], [0.1, -3.62]);
  },

  cot(c, room, { t }) {
    const a = Math.sin(t * 1.2) * 0.04;
    c.save();
    c.rotate(a);
    rect(c, '#F4F0FF', -1.35, -2.2, 0.18, 2.0, 0.08);
    rect(c, '#F4F0FF', 1.17, -2.6, 0.18, 2.4, 0.08);
    for (let k = 0; k < 7; k++) rect(c, '#DCD4F2', -1.0 + k * 0.33, -1.7, 0.1, 1.2, 0.04);
    rect(c, room.accent, -1.2, -1.35, 2.4, 0.5, 0.2);
    rect(c, '#F4F0FF', -1.3, -1.78, 2.6, 0.16, 0.08);
    rect(c, '#F4F0FF', -1.3, -0.6, 2.6, 0.18, 0.08);
    c.strokeStyle = '#DCD4F2';
    c.lineWidth = 0.14;
    c.beginPath();
    c.arc(0, -4.2, 4.25, Math.PI * 0.4, Math.PI * 0.6);
    c.stroke();
    c.restore();
  },

  horse(c, room, { t }) {
    c.save();
    c.translate(0, -0.2);
    c.rotate(Math.sin(t * 1.4) * 0.07);
    c.strokeStyle = room.accent;
    c.lineWidth = 0.16;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(0, -3.6, 3.7, Math.PI * 0.36, Math.PI * 0.64);
    c.stroke();
    for (const [x, k] of [
      [-0.6, -0.85],
      [0.55, 0.85],
    ] as const)
      line(c, '#E8D3B8', 0.2, [x, -1.4], [k, -0.15]);
    oval(c, '#F0DEC6', 0, -1.65, 0.95, 0.5);
    shape(c, '#F0DEC6', 'M0.4 -1.7L0.85 -2.9L1.35 -2.95L1.65 -2.45L1.45 -2.2L1.15 -2.35L0.95 -1.5z');
    shape(c, '#A5603F', 'M0.35 -1.95C0.4 -2.7 0.6 -3.1 1 -3.15L0.9 -2.85L0.6 -1.9z');
    oval(c, '#2A2450', 1.22, -2.68, 0.06);
    shape(c, '#A5603F', 'M-0.9 -1.8C-1.5 -1.9 -1.5 -1.2 -1.3 -0.9C-1.3 -1.3 -1.1 -1.4 -0.88 -1.5z');
    rect(c, room.accent, -0.4, -2.2, 0.75, 0.42, 0.14);
    c.restore();
  },

  mobile(c, _room, { t, n }) {
    line(c, '#C9D2F5', 0.04, [0, -8], [0, -6.4]);
    const a = Math.sin(t * 0.7 + n) * 0.12;
    c.save();
    c.translate(0, -6.4);
    c.rotate(a);
    line(c, '#C9D2F5', 0.06, [-1.1, 0], [1.1, 0]);
    const hang = (x: number, len: number, draw: (y: number) => void) => {
      line(c, '#C9D2F5', 0.025, [x, 0], [x, len]);
      c.save();
      c.translate(x, len);
      c.rotate(-a + Math.sin(t * 1.3 + x) * 0.15);
      draw(0);
      c.restore();
    };
    hang(-1.1, 0.8, () => shape(c, '#FFE08A', 'M0.1 -0.05A0.36 0.36 0 1 0 0.3 0.6A0.3 0.3 0 1 1 0.1 -0.05z'));
    hang(0, 1.15, () => {
      oval(c, '#FFFFFF', 0, 0.25, 0.42, 0.2);
      oval(c, '#FFFFFF', -0.14, 0.12, 0.2);
      oval(c, '#FFFFFF', 0.14, 0.08, 0.22);
    });
    hang(1.1, 0.7, () =>
      shape(
        c,
        '#FF9EC4',
        'M0 0L0.11 0.24L0.37 0.27L0.18 0.45L0.23 0.71L0 0.58L-0.23 0.71L-0.18 0.45L-0.37 0.27L-0.11 0.24z',
      ),
    );
    c.restore();
  },

  piano(c, _room, { t }) {
    shape(c, '#17122B', 'M-2.1 -3.05H1.6C2.3 -3.05 2.3 -1.95 1.9 -1.95H-2.1z');
    // Lid held open.
    shape(c, '#241B40', 'M-1.9 -3.1L-1.5 -5.4C0 -5.9 1.6 -5.1 2 -3.1z');
    line(c, GOLD, 0.05, [0.9, -3.1], [0.5, -4.8]);
    for (const x of [-1.8, 1.4]) rect(c, '#17122B', x, -2, 0.24, 1.85, 0.06);
    for (const x of [-1.68, 1.52]) oval(c, GOLD, x, -0.12, 0.13);
    rect(c, '#F7F3E8', -2.35, -2.5, 0.95, 0.17, 0.03);
    // Keys that press themselves.
    for (let k = 0; k < 5; k++)
      if (Math.sin(t * 3 + k * 1.9) > 0.55) rect(c, '#C9C1DE', -2.32 + k * 0.19, -2.47, 0.16, 0.14, 0.01);
    rect(c, '#17122B', -2.45, -2.33, 1.1, 0.3, 0.04);
    rect(c, 'rgba(255, 255, 255, 0.13)', -1.2, -2.95, 2.6, 0.09, 0.04);
  },

  harp(c) {
    c.lineCap = 'round';
    c.strokeStyle = GOLD;
    c.lineWidth = 0.2;
    c.beginPath();
    c.moveTo(-0.9, -0.3);
    c.lineTo(-0.9, -5.0);
    c.bezierCurveTo(-0.4, -5.7, 0.1, -4.4, 1.1, -4.7);
    c.quadraticCurveTo(1.2, -2, -0.8, -0.35);
    c.stroke();
    for (let k = 0; k < 9; k++) {
      const x = -0.7 + k * 0.19;
      line(
        c,
        'rgba(255, 248, 220, 0.65)',
        0.022,
        [x, -4.95 + Math.min(0.35, k * 0.05)],
        [x, -0.65 - k * 0.27 - k * k * 0.012],
      );
    }
    rect(c, BRASS, -1.2, -0.3, 1.1, 0.3, 0.06);
    oval(c, '#FFE08A', -0.9, -5.15, 0.2);
  },

  stand(c, _room, { n }) {
    line(c, '#2B2450', 0.1, [0, -0.1], [0, -2.7]);
    line(c, '#2B2450', 0.09, [-0.55, 0], [0, -0.5], [0.55, 0]);
    c.save();
    c.translate(0, -3.2);
    c.rotate(-0.06);
    rect(c, '#3A2F66', -0.85, -0.75, 1.7, 1.35, 0.06);
    rect(c, '#FFF9EA', -0.75, -0.72, 0.73, 1.1, 0.03);
    rect(c, '#FFF9EA', 0.02, -0.72, 0.73, 1.1, 0.03);
    c.strokeStyle = 'rgba(42, 36, 80, 0.35)';
    c.lineWidth = 0.018;
    for (const x of [-0.7, 0.07])
      for (let s = 0; s < 3; s++)
        for (let l = 0; l < 4; l++) {
          const y = -0.58 + s * 0.33 + l * 0.05;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + 0.63, y);
          c.stroke();
        }
    for (let k = 0; k < 14; k++)
      oval(
        c,
        '#2A2450',
        -0.64 + (k % 7) * 0.2 + (k % 7 > 3 ? 0.06 : 0),
        -0.52 + Math.floor(k / 7) * 0.33 + fixed(n + k) * 0.12,
        0.034,
        0.026,
      );
    c.restore();
  },

  trunk(c, room) {
    shape(c, '#7A4A3C', 'M-1.4 -1.5C-1.4 -2.35 1.4 -2.35 1.4 -1.5z');
    rect(c, '#6A3D34', -1.4, -1.5, 2.8, 1.5, 0.06);
    // A bit of old costume sticking out.
    shape(c, room.accent, 'M-0.2 -1.5C0.1 -1.2 0.2 -0.9 0.65 -0.95C0.7 -1.2 0.9 -1.3 0.95 -1.5z');
    for (const x of [-1.0, 0.8]) {
      rect(c, BRASS, x, -2.12, 0.2, 2.12, 0.03);
    }
    rect(c, GOLD, -0.2, -1.66, 0.4, 0.42, 0.06);
    oval(c, '#2A1B2E', 0, -1.45, 0.06);
  },

  dummy(c, room) {
    line(c, WOOD, 0.13, [0, 0], [0, -1.7]);
    line(c, WOOD, 0.11, [-0.6, 0], [0, -0.4], [0.6, 0]);
    shape(
      c,
      room.accent,
      'M-0.55 -1.5C-0.7 -2.4 -0.4 -2.6 -0.42 -3C-0.75 -3.5 -0.7 -4 -0.2 -4.1H0.2C0.7 -4 0.75 -3.5 0.42 -3C0.4 -2.6 0.7 -2.4 0.55 -1.5z',
    );
    line(c, 'rgba(255, 255, 255, 0.35)', 0.035, [0, -4.05], [0, -1.55]);
    rect(c, WOOD, -0.12, -4.4, 0.24, 0.34, 0.06);
    // An enormous hat.
    oval(c, '#3B2D6E', 0, -4.45, 1.0, 0.16);
    oval(c, '#3B2D6E', 0, -4.7, 0.5, 0.36);
    shape(c, '#FF9EC4', 'M0.3 -4.6C0.6 -5.5 1.3 -5.4 1.2 -4.9C1 -5.1 0.7 -4.9 0.45 -4.55z');
  },

  boxes(c, room, { t, n }) {
    rect(c, '#B08058', -1.2, -1.4, 1.5, 1.4, 0.05);
    rect(c, '#C6956A', -1.2, -1.4, 1.5, 0.22, 0.05);
    rect(c, room.accent, 0.15, -1.0, 1.15, 1.0, 0.05);
    rect(c, 'rgba(255, 255, 255, 0.25)', 0.65, -1.0, 0.16, 1.0, 0.01);
    // A teddy keeping watch.
    const nod = Math.sin(t * 1.1 + n) * 0.03;
    oval(c, '#A5704A', -0.45, -1.8, 0.4, 0.42);
    oval(c, '#A5704A', -0.72, -2.68 + nod, 0.15);
    oval(c, '#A5704A', -0.18, -2.68 + nod, 0.15);
    oval(c, '#B98259', -0.45, -2.42 + nod, 0.38, 0.34);
    oval(c, '#E8CDA8', -0.45, -2.32 + nod, 0.17, 0.13);
    oval(c, '#2A2450', -0.58, -2.48 + nod, 0.04);
    oval(c, '#2A2450', -0.32, -2.48 + nod, 0.04);
    oval(c, '#2A2450', -0.45, -2.37 + nod, 0.05, 0.035);
  },

  column(c) {
    rect(c, '#8C74A8', -0.6, -8, 1.2, 8, 0.02);
    for (let k = 0; k < 4; k++) rect(c, 'rgba(30, 12, 60, 0.25)', -0.48 + k * 0.28, -7.4, 0.09, 6.7, 0.04);
    rect(c, 'rgba(255, 255, 255, 0.14)', -0.6, -7.5, 0.16, 6.9, 0.04);
    rect(c, '#A78FC2', -0.85, -0.55, 1.7, 0.55, 0.06);
    rect(c, '#A78FC2', -0.85, -7.75, 1.7, 0.45, 0.06);
    c.strokeStyle = GOLD;
    c.lineWidth = 0.12;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(s * 0.72, -7.1, 0.2, 0, TAU * 0.8);
      c.stroke();
    }
  },

  banner(c, room, { t, n }) {
    const b = Math.sin(t * 0.8 + n) * 0.06;
    line(c, GOLD, 0.1, [-1.05, -7.1], [1.05, -7.1]);
    c.fillStyle = '#A8325E';
    c.beginPath();
    c.moveTo(-0.9, -7.05);
    c.lineTo(0.9, -7.05);
    c.lineTo(0.9 + b, -3.5);
    c.lineTo(b, -4.2);
    c.lineTo(-0.9 + b, -3.5);
    c.closePath();
    c.fill();
    c.strokeStyle = room.accent;
    c.lineWidth = 0.08;
    c.stroke();
    // The house crest: a little ghost.
    c.save();
    c.translate(b * 0.5, -5.6);
    shape(c, room.accent, 'M-0.5 0.6V-0.1C-0.5 -0.9 0.5 -0.9 0.5 -0.1V0.6L0.25 0.4L0 0.6L-0.25 0.4z');
    oval(c, '#A8325E', -0.17, -0.12, 0.08, 0.11);
    oval(c, '#A8325E', 0.17, -0.12, 0.08, 0.11);
    c.restore();
  },

  chandelier(c, _room, { t, n }) {
    c.save();
    c.translate(0, -8.2);
    c.rotate(Math.sin(t * 0.7 + n) * 0.03);
    line(c, GOLD, 0.06, [0, 0], [0, 1.3]);
    c.strokeStyle = GOLD;
    c.lineWidth = 0.11;
    c.beginPath();
    c.moveTo(-1.5, 1.7);
    c.quadraticCurveTo(0, 2.9, 1.5, 1.7);
    c.moveTo(-0.8, 1.7);
    c.quadraticCurveTo(0, 2.4, 0.8, 1.7);
    c.stroke();
    oval(c, GOLD, 0, 1.6, 0.2, 0.4);
    oval(c, '#DDE4FA', 0, 2.65, 0.1, 0.16);
    [-1.5, -0.8, 0.8, 1.5].forEach((x, k) => {
      const f = Math.sin(t * 10 + k * 2) * 0.03;
      rect(c, '#FFF6DC', x - 0.08, 1.3, 0.16, 0.42, 0.03);
      oval(c, '#FFB547', x, 1.14, 0.08, 0.16 + f);
      oval(c, 'rgba(255, 200, 100, 0.25)', x, 1.12, 0.35);
      oval(c, '#DDE4FA', x, 1.95, 0.06, 0.11);
    });
    c.restore();
    return { x: 0, y: -6.9, r: 2.8, strength: 0.75 };
  },

  web(c, _room, { t, n }) {
    c.strokeStyle = 'rgba(235, 230, 255, 0.4)';
    c.lineWidth = 0.03;
    const spokes = 6;
    for (let k = 0; k <= spokes; k++) {
      const a = (k / spokes) * Math.PI;
      c.beginPath();
      c.moveTo(0, -7.9);
      c.lineTo(Math.cos(a) * 1.7, -7.9 + Math.sin(a) * 1.7);
      c.stroke();
    }
    for (const r of [0.5, 0.95, 1.45]) {
      c.beginPath();
      for (let k = 0; k <= spokes; k++) {
        const a = (k / spokes) * Math.PI;
        const x = Math.cos(a) * r;
        const y = -7.9 + Math.sin(a) * r;
        if (k === 0) c.moveTo(x, y);
        else c.quadraticCurveTo(Math.cos(a - 0.26) * r * 0.84, -7.9 + Math.sin(a - 0.26) * r * 0.84, x, y);
      }
      c.stroke();
    }
    // A shy spider on a thread.
    const y = -5.6 + Math.sin(t * 0.8 + n) * 0.5;
    line(c, 'rgba(235, 230, 255, 0.5)', 0.025, [0.3, -7.9], [0.3, y]);
    for (const s of [-1, 1])
      for (let k = 0; k < 4; k++) {
        c.strokeStyle = '#2A1B4A';
        c.lineWidth = 0.045;
        c.beginPath();
        c.moveTo(0.3, y + 0.2);
        c.quadraticCurveTo(0.3 + s * 0.38, y - 0.12 + k * 0.13, 0.3 + s * 0.44, y + 0.16 + k * 0.13);
        c.stroke();
      }
    oval(c, '#3A2668', 0.3, y + 0.22, 0.27, 0.25);
    oval(c, '#FFFFFF', 0.21, y + 0.2, 0.075);
    oval(c, '#FFFFFF', 0.39, y + 0.2, 0.075);
    oval(c, '#1B1433', 0.22, y + 0.22, 0.035);
    oval(c, '#1B1433', 0.38, y + 0.22, 0.035);
  },

  globe(c, _room, { t }) {
    line(c, WOOD, 0.13, [-0.6, 0], [0, -1.1], [0.6, 0]);
    line(c, WOOD, 0.13, [0, 0], [0, -1.5]);
    c.save();
    c.beginPath();
    c.arc(0, -2.5, 0.95, 0, TAU);
    c.clip();
    c.fillStyle = '#4A8FC2';
    c.fillRect(-1, -3.5, 2, 2);
    for (let k = 0; k < 4; k++) {
      const x = ((t * 0.12 + k * 0.8) % 3.2) - 1.6;
      oval(c, '#7CB87A', x, -2.85 + (k % 2) * 0.6, 0.42, 0.27, k);
      oval(c, '#7CB87A', x + 0.2, -2.6 + (k % 2) * 0.6, 0.2, 0.26);
    }
    oval(c, 'rgba(255, 255, 255, 0.25)', -0.35, -2.9, 0.3, 0.2, -0.6);
    c.restore();
    c.strokeStyle = GOLD;
    c.lineWidth = 0.1;
    c.beginPath();
    c.arc(0, -2.5, 1.08, -Math.PI * 0.4, Math.PI * 0.6);
    c.stroke();
  },
};

/** Dark shapes that slide past close to the eye, for depth. */
export function drawForeground(ctx: Ctx, cam: number, w: number, t: number): void {
  ctx.fillStyle = '#0B0620';
  const gap = 15;
  const c2 = cam * 1.6;
  for (let i = Math.floor(c2 / gap) - 1; i * gap - c2 < w + 3; i++) {
    const x = i * gap + fixed(i * 3.3) * 6 - c2;
    const kind = fixed(i * 1.7) < 0.35 ? 0 : 1;
    ctx.save();
    ctx.translate(x, 10.1);
    ctx.scale(0.6, 0.6);
    if (kind === 0) {
      // Candlestick on a table edge.
      shape(ctx, '#0B0620', 'M-1.6 0V-0.7H1.6V0z');
      shape(ctx, '#0B0620', 'M-0.4 -0.7Q0 -0.9 -0.1 -1.6H0.1Q0 -0.9 0.4 -0.7z');
      rect(ctx, '#0B0620', -0.12, -2.2, 0.24, 0.7, 0.04);
    } else {
      // Ferns.
      for (let k = -3; k <= 3; k++) {
        ctx.save();
        ctx.rotate(k * 0.32 + Math.sin(t + k) * 0.03);
        shape(ctx, '#0B0620', 'M0 0C0.3 -0.8 0.2 -1.6 0 -2.2C-0.2 -1.6 -0.3 -0.8 0 0z');
        ctx.restore();
      }
    }
    ctx.restore();
  }
}
