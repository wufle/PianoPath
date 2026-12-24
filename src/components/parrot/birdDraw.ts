/**
 * Draws the birds of Echo Parrot: one body plan, many looks, in a pose for
 * every moment, and with feathers that really come off. Units: a bird stands on
 * (0, 0), is about ten tall and faces right.
 */
import type { BirdId, OutfitId, RivalId } from '../../music/parrot';

type Crest = 'none' | 'tuft' | 'mohawk' | 'parrot' | 'ears' | 'sleek';
type Beak = 'cone' | 'gull' | 'hook' | 'sword' | 'flamingo' | 'vulture';
type Tail = 'short' | 'long' | 'fan' | 'plume';

export interface BirdLook {
  body: string;
  /** Shaded feathers. */
  dark: string;
  light: string;
  belly: string;
  wing: string;
  wingTip: string;
  head: string;
  /** What's under the feathers. */
  skin: string;
  beak: string;
  beakTip: string;
  iris: string;
  legs: string;
  crest: Crest;
  crestColour: string;
  beakShape: Beak;
  tail: Tail;
  /** Body half-width and half-height, neck and leg length, head size. */
  w: number;
  h: number;
  neck: number;
  leg: number;
  r: number;
  /** A pale patch round the eye. */
  patch?: string;
  /** Big round eyes. */
  owl?: boolean;
  /** A fluffy collar. */
  ruff?: string;
  /** A shine across the neck. */
  sheen?: string;
  /** See-through and cold, like a reflection. */
  glass?: boolean;
}

export const BIRD_LOOKS: Record<BirdId, BirdLook> = {
  stray: {
    body: '#7A5CFF',
    dark: '#4B2FC4',
    light: '#A98FFF',
    belly: '#FFD9A0',
    wing: '#4B2FC4',
    wingTip: '#2A1780',
    head: '#7A5CFF',
    skin: '#F2A7A0',
    beak: '#FFB52E',
    beakTip: '#D97F12',
    iris: '#3DF0C0',
    legs: '#FF9D2E',
    crest: 'tuft',
    crestColour: '#3DF0C0',
    beakShape: 'cone',
    tail: 'short',
    w: 2.1,
    h: 2.2,
    neck: 0.5,
    leg: 1.3,
    r: 1.65,
  },
  crumbs: {
    body: '#8B93A8',
    dark: '#5E667C',
    light: '#B4BBCB',
    belly: '#A7AEBF',
    wing: '#6F778C',
    wingTip: '#2F3444',
    head: '#5C657F',
    skin: '#EDA59C',
    beak: '#C9B9A8',
    beakTip: '#8C7D70',
    iris: '#FF6A2E',
    legs: '#E2574C',
    crest: 'none',
    crestColour: '#5C657F',
    beakShape: 'cone',
    tail: 'fan',
    w: 2.6,
    h: 2.15,
    neck: 0.8,
    leg: 0.95,
    r: 1.35,
    sheen: '#3FBF8F',
  },
  gary: {
    body: '#F4F6FA',
    dark: '#CBD3E0',
    light: '#FFFFFF',
    belly: '#FFFFFF',
    wing: '#8C98AE',
    wingTip: '#20242F',
    head: '#FFFFFF',
    skin: '#F5B0A2',
    beak: '#FFC02E',
    beakTip: '#E8412E',
    iris: '#FFE14D',
    legs: '#FFB02E',
    crest: 'none',
    crestColour: '#FFFFFF',
    beakShape: 'gull',
    tail: 'short',
    w: 2.35,
    h: 2.1,
    neck: 0.9,
    leg: 1.6,
    r: 1.45,
  },
  hoot: {
    body: '#6B4A36',
    dark: '#472E22',
    light: '#94694B',
    belly: '#D9B98C',
    wing: '#4F3527',
    wingTip: '#2A1A14',
    head: '#6B4A36',
    skin: '#EFAE9A',
    beak: '#E8A33D',
    beakTip: '#A66A16',
    iris: '#FFB300',
    legs: '#D9A15A',
    crest: 'ears',
    crestColour: '#472E22',
    beakShape: 'hook',
    tail: 'short',
    w: 2.45,
    h: 2.6,
    neck: 0.1,
    leg: 0.8,
    r: 2.0,
    patch: '#E9D2A8',
    owl: true,
  },
  magda: {
    body: '#181B2C',
    dark: '#0A0C18',
    light: '#2E3C66',
    belly: '#F5F7FF',
    wing: '#20408C',
    wingTip: '#0A0C18',
    head: '#141728',
    skin: '#E8A09A',
    beak: '#2A2D3D',
    beakTip: '#0A0C18',
    iris: '#8CF0FF',
    legs: '#2A2D3D',
    crest: 'sleek',
    crestColour: '#2E3C66',
    beakShape: 'sword',
    tail: 'long',
    w: 1.95,
    h: 2.1,
    neck: 0.7,
    leg: 1.6,
    r: 1.4,
  },
  valentina: {
    body: '#FF6FA8',
    dark: '#DE3F82',
    light: '#FFA3C8',
    belly: '#FF9CC4',
    wing: '#F0508F',
    wingTip: '#2A1420',
    head: '#FF7FB2',
    skin: '#F7BDB0',
    beak: '#FFE7DC',
    beakTip: '#1C1420',
    iris: '#FFE14D',
    legs: '#FF7FB2',
    crest: 'none',
    crestColour: '#FF7FB2',
    beakShape: 'flamingo',
    tail: 'plume',
    w: 2.0,
    h: 1.6,
    neck: 2.5,
    leg: 2.8,
    r: 1.05,
  },
  mortimer: {
    body: '#3B3140',
    dark: '#211A26',
    light: '#5C4C63',
    belly: '#453A4B',
    wing: '#2A222F',
    wingTip: '#120D16',
    head: '#E58E88',
    skin: '#E8A79C',
    beak: '#E3D3B4',
    beakTip: '#6E5A4A',
    iris: '#B8FF5C',
    legs: '#8A7A78',
    crest: 'none',
    crestColour: '#3B3140',
    beakShape: 'vulture',
    tail: 'fan',
    w: 2.4,
    h: 2.4,
    neck: 1.3,
    leg: 1.3,
    r: 1.3,
    ruff: '#EDE6E0',
  },
  echo: {
    body: '#E5293F',
    dark: '#A3122B',
    light: '#FF6A5C',
    belly: '#FF8A2E',
    wing: '#1FA36B',
    wingTip: '#1B57D6',
    head: '#E5293F',
    skin: '#F2A79C',
    beak: '#2B2436',
    beakTip: '#120D18',
    iris: '#FFD23D',
    legs: '#4A4458',
    crest: 'parrot',
    crestColour: '#FFC62E',
    beakShape: 'hook',
    tail: 'long',
    w: 2.2,
    h: 2.6,
    neck: 0.4,
    leg: 1.0,
    r: 1.8,
    patch: '#FFF3E6',
  },
};

/** The player's own bird, drained of colour. */
export function mirrorOf(look: BirdLook): BirdLook {
  return {
    ...look,
    body: '#8FA6C8',
    dark: '#4F6488',
    light: '#D5E6FF',
    belly: '#B9CCE8',
    wing: '#5F779E',
    wingTip: '#27344F',
    head: '#8FA6C8',
    beak: '#C6D6EE',
    beakTip: '#6D82A6',
    iris: '#FFFFFF',
    legs: '#6D82A6',
    crestColour: '#D5E6FF',
    patch: look.patch && '#D5E6FF',
    ruff: look.ruff && '#D5E6FF',
    sheen: look.sheen && '#D5E6FF',
    glass: true,
  };
}

export function rivalLook(id: RivalId, you: BirdId): BirdLook {
  return id === 'mirror' ? mirrorOf(BIRD_LOOKS[you]) : BIRD_LOOKS[id];
}

export interface BirdPose {
  /** 0 shut – 1 wide open. */
  beak: number;
  /** Radians; positive leans forward. */
  lean: number;
  /** -1 stretched up – 1 squashed down. */
  squash: number;
  /** Head pushed forward and down, for nodding to the beat. */
  nod: number;
  /** 0 folded – 1 flung up. */
  wing: number;
  /** -1 furious – 0 bored – 1 terrified. */
  fear: number;
  /** Share of the feathers gone. */
  bald: number;
  /** 0 open – 1 shut. */
  blink: number;
  /** For things that flutter and shine. */
  t: number;
}

export const STANDING: BirdPose = {
  beak: 0,
  lean: 0,
  squash: 0,
  nod: 0,
  wing: 0,
  fear: -0.15,
  bald: 0,
  blink: 0,
  t: 0,
};

const TAU = Math.PI * 2;

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, turn = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.001, rx), Math.max(0.001, ry), turn, 0, TAU);
}

/** The same "random" number for the same feather every frame. */
const chance = (i: number) => {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/** One loose feather, lying along x. */
export function drawFeather(ctx: CanvasRenderingContext2D, size: number, colour: string, shade: string) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-size, 0);
  ctx.quadraticCurveTo(0, -size * 0.55, size, 0);
  ctx.quadraticCurveTo(0, size * 0.5, -size, 0);
  ctx.fill();
  ctx.strokeStyle = shade;
  ctx.lineWidth = size * 0.1;
  ctx.beginPath();
  ctx.moveTo(-size * 1.3, 0.1 * size);
  ctx.lineTo(size * 0.8, 0);
  ctx.stroke();
}

export function drawBird(
  ctx: CanvasRenderingContext2D,
  look: BirdLook,
  pose: BirdPose,
  wears: readonly (OutfitId | null)[] = [],
) {
  const { w, h, r } = look;
  const p = pose;
  ctx.save();
  if (look.glass) ctx.globalAlpha *= 0.86;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Legs stay planted while everything above them moves.
  const hip = -look.leg;
  const knock = p.fear > 0.5 ? Math.sin(p.t * 34) * 0.1 : 0;
  ctx.strokeStyle = look.legs;
  ctx.lineWidth = 0.34;
  for (const x of [-0.65, 0.65]) {
    ctx.beginPath();
    ctx.moveTo(x * 0.9, hip - 0.5);
    ctx.lineTo(x + knock * Math.sign(x), hip * 0.5);
    ctx.lineTo(x, -0.12);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 0.4, -0.08);
    ctx.lineTo(x + 0.75, -0.08);
    ctx.moveTo(x, -0.12);
    ctx.lineTo(x + 0.6, -0.3);
    ctx.stroke();
  }

  ctx.translate(0, hip);
  ctx.rotate(p.lean);
  ctx.scale(1 + p.squash * 0.1, 1 - p.squash * 0.12);

  drawTail(ctx, look, p);

  // The body: skin first, then however many feathers are left.
  const cy = -h * 0.92;
  const shade = ctx.createRadialGradient(w * 0.3, cy - h * 0.5, 0.2, 0, cy, Math.max(w, h) * 1.3);
  const naked = p.bald > 0.01;
  shade.addColorStop(0, naked ? '#FFE0D4' : look.light);
  shade.addColorStop(0.55, naked ? look.skin : look.body);
  shade.addColorStop(1, naked ? '#B9655F' : look.dark);
  ctx.fillStyle = shade;
  oval(ctx, 0, cy, w, h);
  ctx.fill();
  if (naked) {
    ctx.fillStyle = 'rgba(140, 60, 60, 0.45)';
    for (let i = 0; i < 26; i++) {
      const a = chance(i + 300) * TAU;
      const d = Math.sqrt(chance(i + 400)) * 0.85;
      oval(ctx, Math.cos(a) * d * w, cy + Math.sin(a) * d * h, 0.07, 0.07);
      ctx.fill();
    }
  }
  ctx.save();
  oval(ctx, 0, cy, w * 1.02, h * 1.02);
  ctx.clip();
  let i = 0;
  for (let y = cy + h * 0.95; y > cy - h * 1.05; y -= h * 0.26) {
    const odd = Math.round((cy + h - y) / (h * 0.26)) % 2;
    for (let x = -w * 1.05 + (odd * w) / 5; x < w * 1.15; x += w * 0.4) {
      i++;
      // They go from the belly up.
      if (chance(i) * 0.55 + ((cy + h - y) / (2 * h)) * 0.45 < p.bald ** 0.75) continue;
      const front = x > w * 0.12 && y > cy - h * 0.55;
      ctx.fillStyle = front ? look.belly : odd ? look.body : look.light;
      ctx.globalAlpha = front ? 0.95 : odd ? 1 : 0.55;
      oval(ctx, x, y, w * 0.27, h * 0.24);
      ctx.fill();
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = look.dark;
      ctx.lineWidth = 0.09;
      ctx.beginPath();
      ctx.arc(x, y - h * 0.02, w * 0.24, 0.5, Math.PI - 0.5);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  // Rounder: dark underneath and behind.
  const round = ctx.createLinearGradient(-w, cy, w, cy - h * 0.4);
  round.addColorStop(0, 'rgba(5, 3, 20, 0.42)');
  round.addColorStop(0.45, 'rgba(5, 3, 20, 0)');
  ctx.fillStyle = round;
  ctx.fillRect(-w * 1.1, cy - h * 1.1, w * 2.2, h * 2.2);
  ctx.restore();
  if (p.bald > 0.5) plaster(ctx, w * 0.35, cy + h * 0.25);

  // Neck and head.
  const hx = w * 0.42 + look.neck * 0.28 + p.nod * 0.55 + (p.fear > 0.6 ? Math.sin(p.t * 40) * 0.05 : 0);
  const hy = cy - h * 0.86 - look.neck - r * 0.35 + p.nod * 0.42;
  const skinny = look.neck > 1;
  const neckW = skinny ? r * 0.85 : r * 1.55;
  const bareNeck = look.beakShape === 'vulture' || p.bald >= 1;
  ctx.strokeStyle = bareNeck ? look.skin : look.head;
  ctx.lineWidth = neckW;
  ctx.beginPath();
  ctx.moveTo(w * 0.28, cy - h * 0.45);
  ctx.quadraticCurveTo(w * (skinny ? 1.05 : 0.5), cy - h * 0.8 - look.neck * 0.45, hx - r * 0.1, hy + r * 0.2);
  ctx.stroke();
  if (look.sheen && p.bald < 1) {
    ctx.strokeStyle = look.sheen;
    ctx.globalAlpha *= 0.75;
    ctx.lineWidth = neckW * 0.3;
    ctx.beginPath();
    ctx.arc(hx - r * 0.35, hy + r * 0.45, r * 0.95, 0.5, 1.9);
    ctx.stroke();
    ctx.globalAlpha = look.glass ? 0.86 : 1;
  }
  if (look.ruff && p.bald < 1) {
    ctx.fillStyle = look.ruff;
    for (let k = 0; k < 7; k++) {
      oval(ctx, w * 0.3 + (k - 3) * w * 0.2, cy - h * 0.62 + Math.abs(k - 3) * 0.1, w * 0.24, h * 0.17, (k - 3) * 0.12);
      ctx.fill();
    }
  }
  for (const o of wears) if (o === 'chain' || o === 'spikes') drawNeckwear(ctx, o, look, w * 0.36, cy - h * 0.66, p);

  drawWing(ctx, look, p, cy);

  ctx.translate(hx, hy);
  ctx.rotate(p.nod * 0.12 - p.lean * 0.5);
  drawHead(ctx, look, p, wears);
  ctx.restore();
}

function drawTail(ctx: CanvasRenderingContext2D, look: BirdLook, p: BirdPose) {
  const { w, h } = look;
  const n = look.tail === 'fan' ? 5 : look.tail === 'plume' ? 4 : 3;
  const left = Math.ceil(n * (1 - Math.max(0, p.bald - 0.25) / 0.75));
  const long = { short: 1.5, long: 3.9, fan: 2.1, plume: 1.7 }[look.tail];
  const wag = Math.sin(p.t * 3) * 0.04 + p.wing * 0.1;
  for (let i = 0; i < left; i++) {
    const spread = look.tail === 'fan' ? 0.2 : look.tail === 'plume' ? 0.32 : 0.11;
    ctx.save();
    ctx.translate(-w * 0.75, -h * 0.55);
    ctx.rotate(Math.PI - 0.55 + (i - (n - 1) / 2) * spread + wag + (look.tail === 'plume' ? 0.7 : 0));
    ctx.fillStyle = [look.wingTip, look.wing, look.dark][i % 3]!;
    oval(ctx, long * 0.5, 0, long * 0.62, look.tail === 'long' ? 0.34 : 0.45);
    ctx.fill();
    ctx.restore();
  }
}

function drawWing(ctx: CanvasRenderingContext2D, look: BirdLook, p: BirdPose, cy: number) {
  const { w, h } = look;
  const bare = p.bald > 0.75;
  ctx.save();
  ctx.translate(-w * 0.28, cy - h * 0.38);
  // Folded it points back and down; flung up it points back and up.
  const flap = p.wing * 2.5 + (p.wing > 0.1 ? Math.sin(p.t * 24) * 0.22 * p.wing : 0);
  ctx.rotate(1.95 + flap);
  const len = h * 1.35 * (1 + p.wing * 0.3);
  if (bare) {
    ctx.strokeStyle = look.skin;
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.35, 0.5, len * 0.62, 0);
    ctx.stroke();
    // One brave feather.
    if (p.bald < 1) {
      ctx.translate(len * 0.7, 0);
      drawFeather(ctx, 0.6, look.wing, look.wingTip);
    }
  } else {
    for (let i = 3; i >= 0; i--) {
      if (p.bald > 0.35 && i === 2) continue;
      ctx.save();
      ctx.rotate((i - 1.2) * (0.1 + p.wing * 0.16));
      ctx.fillStyle = i % 2 ? look.wing : look.wingTip;
      oval(ctx, len * 0.56, 0, len * (0.6 - i * 0.035), w * 0.24);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = look.wing;
    oval(ctx, len * 0.28, 0, len * 0.38, w * 0.42);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 0.1;
    for (const k of [0.16, 0.34]) {
      ctx.beginPath();
      ctx.arc(len * k, 0, w * 0.26, -0.9, 0.9);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function plaster(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#F6D9A8';
  for (const a of [0.7, -0.7]) {
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.roundRect(-0.6, -0.17, 1.2, 0.34, 0.17);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#D9B47C';
  ctx.fillRect(-0.15, -0.15, 0.3, 0.3);
  ctx.restore();
}

/** The head, centred on (0, 0). */
function drawHead(ctx: CanvasRenderingContext2D, look: BirdLook, p: BirdPose, wears: readonly (OutfitId | null)[]) {
  const { r } = look;
  const bald = p.bald >= 1;
  const hat = wears.find((o) => o === 'beanie' || o === 'phones' || o === 'horns' || o === 'crown');
  if (!bald && hat !== 'beanie') drawCrest(ctx, look, p);

  const g = ctx.createRadialGradient(r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.15);
  g.addColorStop(0, bald ? '#FFD9CE' : look.crest === 'none' && look.beakShape === 'vulture' ? '#F5B4AB' : look.light);
  g.addColorStop(0.5, bald ? look.skin : look.head);
  g.addColorStop(1, bald ? '#C9766E' : look.beakShape === 'vulture' ? '#B75B5B' : look.dark);
  ctx.fillStyle = g;
  oval(ctx, 0, 0, r * (look.owl ? 1.12 : 1), r);
  ctx.fill();
  if (bald) {
    // The last three.
    ctx.strokeStyle = look.crestColour;
    ctx.lineWidth = 0.12;
    for (const a of [-0.3, 0, 0.35]) {
      ctx.beginPath();
      ctx.moveTo(a * r, -r * 0.95);
      ctx.quadraticCurveTo(a * r * 1.4, -r * 1.3, a * r * 2.4, -r * 1.45);
      ctx.stroke();
    }
  }

  drawBeak(ctx, look, p.beak);
  // Owls look straight at you.
  const eyes = look.owl ? [-r * 0.42, r * 0.5] : [r * 0.36];
  const er = look.owl ? r * 0.42 : r * 0.36;
  const ey = -r * 0.16;
  if (look.patch) {
    ctx.fillStyle = look.patch;
    for (const x of eyes) {
      oval(ctx, x, ey + (look.owl ? 0 : r * 0.08), er * (look.owl ? 1.35 : 1.6), er * (look.owl ? 1.35 : 1.45));
      ctx.fill();
    }
  }
  for (const x of eyes) drawEye(ctx, look, p, x, ey, er);

  const face = wears.find((o) => o === 'shades' || o === 'patch' || o === 'visor');
  if (face) drawFacewear(ctx, face, eyes, ey, er, r, p.t);
  if (hat) drawHat(ctx, hat, r, p.t);

  if (p.fear > 0.55) {
    // Sweat.
    ctx.fillStyle = '#8FE3FF';
    for (let i = 0; i < 2; i++) {
      const k = (p.t * 0.9 + i * 0.5) % 1;
      ctx.globalAlpha = 1 - k;
      const x = -r * (0.75 + i * 0.25);
      const y = -r * 0.7 + k * r * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y - 0.32);
      ctx.quadraticCurveTo(x + 0.26, y + 0.12, x, y + 0.18);
      ctx.quadraticCurveTo(x - 0.26, y + 0.12, x, y - 0.32);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawEye(ctx: CanvasRenderingContext2D, look: BirdLook, p: BirdPose, x: number, y: number, er: number) {
  const wide = er * (1 + Math.max(0, p.fear) * 0.25);
  ctx.save();
  oval(ctx, x, y, wide, wide);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = look.iris;
  oval(ctx, x + er * 0.2, y, er * 0.72, er * 0.72);
  ctx.fill();
  ctx.fillStyle = '#120D18';
  const pupil = er * (0.44 - Math.max(0, p.fear) * 0.24);
  oval(ctx, x + er * 0.26, y, pupil, pupil);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  oval(ctx, x + er * 0.42, y - er * 0.25, er * 0.13, er * 0.13);
  ctx.fill();
  // The lid does the acting: half shut is bored, slanted is cross, gone is terrified.
  const drop = Math.max(p.blink, Math.max(0, 0.42 - Math.max(0, p.fear) * 0.9 + Math.max(0, -p.fear) * 0.1));
  const slant = Math.max(0, -p.fear) * 0.5;
  ctx.translate(x, y);
  ctx.rotate(slant);
  ctx.fillStyle = p.bald >= 1 ? '#C9766E' : look.dark;
  ctx.fillRect(-wide * 1.6, -wide * 1.9, wide * 3.2, wide * (0.9 + drop * 2));
  ctx.restore();
  ctx.strokeStyle = 'rgba(12, 8, 24, 0.55)';
  ctx.lineWidth = 0.09;
  oval(ctx, x, y, wide, wide);
  ctx.stroke();
}

function drawCrest(ctx: CanvasRenderingContext2D, look: BirdLook, p: BirdPose) {
  const { r } = look;
  const lift = p.wing * 0.3 + Math.max(0, p.fear) * 0.35;
  ctx.fillStyle = look.crestColour;
  const spike = (x: number, y: number, a: number, len: number, wide: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(-wide, 0.2);
    ctx.quadraticCurveTo(-wide * 0.5, -len * 0.6, 0, -len);
    ctx.quadraticCurveTo(wide * 0.9, -len * 0.4, wide, 0.2);
    ctx.fill();
    ctx.restore();
  };
  switch (look.crest) {
    case 'tuft':
      spike(-r * 0.35, -r * 0.8, -0.75 + lift, r * 0.8, r * 0.2);
      spike(-r * 0.05, -r * 0.9, -0.35 + lift, r * 1.0, r * 0.22);
      spike(r * 0.25, -r * 0.88, 0.1 + lift, r * 0.75, r * 0.2);
      break;
    case 'mohawk':
      for (let i = 0; i < 6; i++)
        spike(
          -r * 0.8 + i * r * 0.28,
          -r * (0.6 + Math.sin((i / 5) * Math.PI) * 0.35),
          -0.6 + i * 0.2,
          r * 0.8,
          r * 0.2,
        );
      break;
    case 'parrot':
      spike(-r * 0.6, -r * 0.65, -1.15 + lift, r * 1.0, r * 0.2);
      spike(-r * 0.35, -r * 0.8, -0.8 + lift, r * 1.25, r * 0.23);
      spike(-r * 0.05, -r * 0.88, -0.45 + lift, r * 1.35, r * 0.24);
      spike(r * 0.25, -r * 0.88, -0.1 + lift, r * 1.05, r * 0.22);
      break;
    case 'ears':
      spike(-r * 0.75, -r * 0.62, -0.45 - lift * 0.4, r * 0.95, r * 0.28);
      spike(r * 0.75, -r * 0.62, 0.45 + lift * 0.4, r * 0.95, r * 0.28);
      break;
    case 'sleek':
      spike(-r * 0.75, -r * 0.35, -1.75 + lift, r * 0.85, r * 0.22);
      spike(-r * 0.6, -r * 0.6, -1.4 + lift, r * 0.95, r * 0.24);
      break;
    case 'none':
      break;
  }
}

function drawBeak(ctx: CanvasRenderingContext2D, look: BirdLook, open: number) {
  const { r } = look;
  const x = look.owl ? r * 0.04 : r * 0.78;
  const y = look.owl ? r * 0.12 : r * 0.02;
  ctx.save();
  ctx.translate(x, y);
  // Inside of the mouth.
  const gape = open * 0.75;
  const shape = look.beakShape;
  const len =
    { cone: 0.85, gull: 1.5, hook: look.owl ? 0.55 : 0.95, sword: 1.6, flamingo: 1.5, vulture: 1.4 }[shape] * r;
  const thick =
    { cone: 0.32, gull: 0.3, hook: look.owl ? 0.32 : 0.5, sword: 0.25, flamingo: 0.4, vulture: 0.36 }[shape] * r;
  const down = look.owl ? Math.PI / 2 - 0.12 : 0;
  ctx.rotate(down);
  if (open > 0.05) {
    ctx.fillStyle = '#7A1830';
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, 0);
    ctx.lineTo(Math.cos(-gape * 0.45) * len * 0.8, Math.sin(-gape * 0.45) * len * 0.8);
    ctx.lineTo(Math.cos(gape) * len * 0.7, Math.sin(gape) * len * 0.7);
    ctx.fill();
    ctx.fillStyle = '#FF7A8A';
    ctx.save();
    ctx.rotate(gape * 0.55);
    oval(ctx, len * 0.35, thick * 0.2, len * 0.3, thick * 0.3);
    ctx.fill();
    ctx.restore();
  }
  // Lower half.
  ctx.save();
  ctx.rotate(gape);
  ctx.fillStyle = look.beakTip;
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, 0);
  if (shape === 'flamingo') {
    ctx.lineTo(len * 0.4, 0);
    ctx.quadraticCurveTo(len * 0.62, thick * 0.6, len * 0.6, thick * 1.9);
    ctx.quadraticCurveTo(len * 0.1, thick * 1.7, -r * 0.2, thick * 0.9);
  } else {
    ctx.lineTo(len * (shape === 'hook' ? 0.6 : 0.88), 0);
    ctx.quadraticCurveTo(len * 0.35, thick * 1.15, -r * 0.2, thick * 0.85);
  }
  ctx.fill();
  ctx.restore();
  // Upper half.
  ctx.rotate(-gape * 0.45);
  const g = ctx.createLinearGradient(0, -thick, len, thick * 0.6);
  g.addColorStop(0, look.beak);
  g.addColorStop(0.62, look.beak);
  g.addColorStop(shape === 'flamingo' || shape === 'gull' ? 0.68 : 1, look.beakTip);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, -thick * 1.05);
  switch (shape) {
    case 'cone':
    case 'sword':
      ctx.quadraticCurveTo(len * 0.5, -thick * 0.95, len, thick * 0.12);
      break;
    case 'gull':
    case 'vulture':
      ctx.quadraticCurveTo(len * 0.75, -thick * 1.25, len * 1.02, -thick * 0.1);
      ctx.quadraticCurveTo(len * 1.06, thick * 0.7, len * 0.9, thick * 0.95);
      ctx.quadraticCurveTo(len * 0.88, thick * 0.2, len * 0.72, thick * 0.12);
      break;
    case 'hook':
      ctx.quadraticCurveTo(len * 0.95, -thick * 1.3, len * 1.05, thick * 0.5);
      ctx.quadraticCurveTo(len * 1.04, thick * 1.35, len * 0.82, thick * 1.7);
      ctx.quadraticCurveTo(len * 0.82, thick * 0.4, len * 0.5, thick * 0.12);
      break;
    case 'flamingo':
      ctx.quadraticCurveTo(len * 0.6, -thick * 1.1, len * 0.78, thick * 0.5);
      ctx.quadraticCurveTo(len * 0.86, thick * 1.6, len * 0.62, thick * 2.3);
      ctx.quadraticCurveTo(len * 0.6, thick * 0.9, len * 0.36, thick * 0.2);
      break;
  }
  ctx.lineTo(-r * 0.2, thick * 0.12);
  ctx.fill();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  oval(ctx, len * 0.2, -thick * 0.45, 0.13, 0.07);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- outfits

const GOLD = ['#FFF0A8', '#FFC62E', '#B8730A'] as const;

function gold(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  GOLD.forEach((c, i) => g.addColorStop(i / 2, c));
  return g;
}

function glint(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, every = 2.6) {
  const k = (t % every) / 0.5;
  if (k > 1) return;
  const s = Math.sin(k * Math.PI) * 0.8;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const d = i % 2 ? s * 0.16 : s;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.fill();
}

function drawNeckwear(ctx: CanvasRenderingContext2D, id: OutfitId, look: BirdLook, x: number, y: number, p: BirdPose) {
  const { w } = look;
  ctx.save();
  ctx.translate(x, y);
  if (id === 'chain') {
    const sway = Math.sin(p.t * 5) * 0.08 + p.nod * 0.25;
    ctx.fillStyle = gold(ctx, -w * 0.6, 0, w * 0.6, 1.4);
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI;
      oval(ctx, -Math.cos(a) * w * 0.68, Math.sin(a) * w * 0.62, 0.17, 0.14, a);
      ctx.fill();
    }
    ctx.translate(sway, w * 0.62 + 0.55);
    // A treble clef would be classy. This is a big gold note.
    oval(ctx, -0.18, 0.42, 0.44, 0.33, -0.3);
    ctx.fill();
    ctx.fillRect(0.1, -0.65, 0.17, 1.1);
    ctx.beginPath();
    ctx.moveTo(0.1, -0.65);
    ctx.quadraticCurveTo(0.8, -0.4, 0.62, 0.15);
    ctx.quadraticCurveTo(0.5, -0.2, 0.1, -0.2);
    ctx.fill();
    glint(ctx, 0.2, -0.4, p.t);
  } else {
    ctx.strokeStyle = '#1B1626';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(-w * 0.62, -0.1);
    ctx.quadraticCurveTo(0, w * 0.42, w * 0.6, -0.2);
    ctx.stroke();
    ctx.fillStyle = '#DCE4F2';
    for (let i = 0; i < 5; i++) {
      const k = i / 4 - 0.5;
      ctx.save();
      ctx.translate(k * w * 1.1, w * 0.18 - k * k * w * 0.9);
      ctx.rotate(-k * 1.1);
      ctx.beginPath();
      ctx.moveTo(-0.2, 0);
      ctx.lineTo(0, 0.68);
      ctx.lineTo(0.2, 0);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawFacewear(
  ctx: CanvasRenderingContext2D,
  id: OutfitId,
  eyes: readonly number[],
  y: number,
  er: number,
  r: number,
  t: number,
) {
  const first = eyes[0]!;
  const last = eyes[eyes.length - 1]!;
  const s = er * 1.35;
  if (id === 'shades') {
    ctx.strokeStyle = '#0B0910';
    ctx.lineWidth = 0.22;
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, y - s * 0.35);
    ctx.lineTo(last + s, y - s * 0.55);
    ctx.stroke();
    for (const x of eyes) {
      const g = ctx.createLinearGradient(x - s, y - s, x + s, y + s);
      g.addColorStop(0, '#3A3450');
      g.addColorStop(0.5, '#0B0910');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - s, y - s * 0.62);
      ctx.lineTo(x + s * 1.1, y - s * 0.72);
      ctx.quadraticCurveTo(x + s * 1.1, y + s * 0.75, x + s * 0.2, y + s * 0.75);
      ctx.quadraticCurveTo(x - s * 0.9, y + s * 0.7, x - s, y - s * 0.62);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 0.12;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.5, y + s * 0.15);
      ctx.lineTo(x - s * 0.05, y - s * 0.4);
      ctx.stroke();
    }
    glint(ctx, last + s * 0.8, y - s * 0.6, t + 1, 3.4);
  } else if (id === 'patch') {
    ctx.strokeStyle = '#120D18';
    ctx.lineWidth = 0.16;
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, -r * 0.1);
    ctx.quadraticCurveTo(first, y - s * 0.9, r * 0.75, -r * 0.7);
    ctx.stroke();
    ctx.fillStyle = '#120D18';
    oval(ctx, first, y, s * 0.92, s * 1.02);
    ctx.fill();
    // A small skull and nothing to do with pirates.
    ctx.fillStyle = '#E9ECFF';
    oval(ctx, first, y - s * 0.12, s * 0.38, s * 0.34);
    ctx.fill();
    ctx.fillRect(first - s * 0.2, y + s * 0.08, s * 0.4, s * 0.3);
    ctx.fillStyle = '#120D18';
    for (const d of [-0.15, 0.15]) {
      oval(ctx, first + d * s, y - s * 0.1, s * 0.1, s * 0.11);
      ctx.fill();
    }
  } else {
    // Laser visor: a light running back and forth.
    ctx.fillStyle = '#1B1F33';
    ctx.beginPath();
    ctx.roundRect(-r * 0.95, y - s * 0.62, last + s + r * 0.95, s * 1.24, s * 0.4);
    ctx.fill();
    const x0 = first - s * 0.6;
    const x1 = last + s * 0.75;
    const x = x0 + ((Math.sin(t * 3.2) + 1) / 2) * (x1 - x0);
    const g = ctx.createRadialGradient(x, y, 0, x, y, s * 1.5);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.2, '#FF3D6E');
    g.addColorStop(1, 'rgba(255, 30, 90, 0.18)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x0 - s * 0.2, y - s * 0.26, x1 - x0 + s * 0.4, s * 0.52, s * 0.2);
    ctx.fill();
  }
}

function drawHat(ctx: CanvasRenderingContext2D, id: OutfitId, r: number, t: number) {
  if (id === 'beanie') {
    ctx.fillStyle = '#FF7A2E';
    ctx.beginPath();
    ctx.moveTo(-r * 1.0, -r * 0.42);
    ctx.bezierCurveTo(-r * 1.25, -r * 1.75, r * 0.6, -r * 1.85, r * 0.82, -r * 0.62);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110, 30, 0, 0.35)';
    ctx.lineWidth = 0.1;
    for (const k of [-0.6, -0.25, 0.1, 0.45]) {
      ctx.beginPath();
      ctx.moveTo(r * k, -r * 0.6);
      ctx.quadraticCurveTo(r * (k - 0.1), -r * 1.1, r * (k * 0.5 - 0.15), -r * 1.42);
      ctx.stroke();
    }
    ctx.save();
    ctx.rotate(-0.12);
    ctx.fillStyle = '#D9560F';
    ctx.beginPath();
    ctx.roundRect(-r * 1.06, -r * 0.82, r * 2.0, r * 0.4, r * 0.15);
    ctx.fill();
    ctx.restore();
  } else if (id === 'phones') {
    ctx.strokeStyle = '#1B1F33';
    ctx.lineWidth = r * 0.2;
    ctx.beginPath();
    ctx.arc(-r * 0.08, -r * 0.05, r * 1.1, Math.PI * 1.08, Math.PI * 1.78);
    ctx.stroke();
    ctx.fillStyle = '#1B1F33';
    oval(ctx, -r * 0.62, r * 0.05, r * 0.4, r * 0.52);
    ctx.fill();
    ctx.fillStyle = `hsl(${(t * 60) % 360}, 95%, 62%)`;
    oval(ctx, -r * 0.62, r * 0.05, r * 0.22, r * 0.3);
    ctx.fill();
  } else if (id === 'horns') {
    for (const [x, flip] of [
      [-r * 0.5, -1],
      [r * 0.42, 1],
    ] as const) {
      const g = ctx.createLinearGradient(x, -r * 0.7, x + flip * r * 0.4, -r * 1.8);
      g.addColorStop(0, '#5A0F1E');
      g.addColorStop(1, '#FF4D5E');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.24, -r * 0.72);
      ctx.quadraticCurveTo(x + flip * r * 0.15, -r * 1.15, x + flip * r * 0.05, -r * 1.75);
      ctx.quadraticCurveTo(x + flip * r * 0.75, -r * 1.25, x + r * 0.24, -r * 0.7);
      ctx.fill();
    }
  } else {
    ctx.save();
    ctx.translate(-r * 0.05, -r * 0.82);
    ctx.rotate(-0.16);
    ctx.fillStyle = gold(ctx, -r * 0.7, -r * 0.9, r * 0.7, r * 0.2);
    ctx.beginPath();
    ctx.moveTo(-r * 0.75, r * 0.12);
    ctx.lineTo(-r * 0.88, -r * 0.75);
    ctx.lineTo(-r * 0.4, -r * 0.3);
    ctx.lineTo(0, -r * 0.98);
    ctx.lineTo(r * 0.4, -r * 0.3);
    ctx.lineTo(r * 0.88, -r * 0.75);
    ctx.lineTo(r * 0.75, r * 0.12);
    ctx.quadraticCurveTo(0, r * 0.3, -r * 0.75, r * 0.12);
    ctx.fill();
    for (const [x, c] of [
      [-0.42, '#FF3D6E'],
      [0, '#3DDCFF'],
      [0.42, '#7CFF6B'],
    ] as const) {
      ctx.fillStyle = c;
      oval(ctx, x * r, -r * 0.02, r * 0.12, r * 0.12);
      ctx.fill();
    }
    glint(ctx, r * 0.02, -r * 0.95, t);
    ctx.restore();
  }
}
