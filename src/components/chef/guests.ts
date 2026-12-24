/**
 * The monsters who eat at Chord Chef's Midnight Diner, drawn from the waist up behind the counter.
 * Units: (0, 0) is the middle of the counter's edge, the head is about 90 up
 * and everyone is about 100 wide; the scene scales them to fit.
 */
import type { Guest } from '../../music/chef';
import { INK, box, clamp, darker, lighter, oval, shape, star, stroke } from './paint';

type Ctx = CanvasRenderingContext2D;

export type Mouth = 'smile' | 'flat' | 'frown' | 'open' | 'chew' | 'hum';

export interface GuestPose {
  /** Seconds, for breathing and blinking. */
  t: number;
  /** 1 = delighted, 0 = just waiting, −1 = about to walk out. */
  mood: number;
  mouth: Mouth;
  /** Eyes closed with joy. */
  joy: boolean;
  /** Where they look, −1 to 1. */
  lookX: number;
  lookY: number;
  /** 0 = paws on the counter, 1 = arms in the air. */
  cheer: number;
}

interface Look {
  body: string;
  belly: string;
  /** Eye position and size, and where the mouth goes. */
  eyes: {
    x: number;
    y: number;
    r: number;
    colour: string;
    /** Eyeballs behind the pupils (true = white). */
    white?: boolean | string;
    /** The left eye is this much bigger. */
    odd?: number;
    /** Only one, in the middle. */
    one?: boolean;
    /** Dark sockets with a light inside. */
    socket?: boolean;
    glow?: boolean;
    liner?: boolean;
  };
  mouthY: number;
  /** What they wear, over the shoulders. */
  shirt?: string;
  /** Fangs and friends, over the mouth. */
  teeth?: (c: Ctx, y: number) => void;
  behind?: (c: Ctx, p: GuestPose) => void;
  head: (c: Ctx, p: GuestPose) => void;
  /** Drawn after the eyes: nose, glasses, whiskers. */
  front?: (c: Ctx, p: GuestPose) => void;
  clothes?: (c: Ctx, p: GuestPose) => void;
}

const HEAD_Y = -92;

/** A filled shape with light from the top left. */
function round(c: Ctx, x: number, y: number, rx: number, ry: number, colour: string): void {
  const g = c.createRadialGradient(x - rx * 0.35, y - ry * 0.5, rx * 0.1, x, y, Math.max(rx, ry) * 1.15);
  g.addColorStop(0, lighter(colour, 0.22));
  g.addColorStop(0.6, colour);
  g.addColorStop(1, darker(colour, 0.16));
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = g;
  c.fill();
}

const both = (f: (s: 1 | -1) => void) => {
  f(-1);
  f(1);
};

function bowTie(c: Ctx, colour: string, y = -50): void {
  c.save();
  c.translate(0, y);
  shape(c, 'M0 0L-17-10C-20-4-20 4-17 10zM0 0L17-10C20-4 20 4 17 10z', colour);
  oval(c, 0, 0, 4.5, 5, darker(colour, 0.2));
  c.restore();
}

const LOOKS: Record<Guest, Look> = {
  // Vlad: 400 years old, bored of all of them.
  vampire: {
    body: '#D9CFF2',
    belly: '#FFFFFF',
    shirt: '#231B3D',
    eyes: { x: 16, y: -95, r: 5, colour: '#B3123B', white: true },
    mouthY: -71,
    behind: (c) => {
      // The collar, red inside.
      both((s) => {
        c.save();
        c.scale(s, 1);
        shape(c, 'M8-46L60-112C62-84 56-58 40-40z', '#231B3D');
        shape(c, 'M10-48L53-100C54-80 48-60 36-46z', '#C2183F');
        c.restore();
      });
      both((s) => shape(c, `M${s * 34}-98L${s * 53}-110L${s * 38}-82z`, '#C9BCE8'));
    },
    head: (c) => {
      round(c, 0, HEAD_Y, 38, 40, '#D9CFF2');
      shape(c, 'M-39-94C-44-142 44-142 39-94C34-108 24-116 14-117L0-102L-14-117C-24-116-34-108-39-94z', '#1B1530');
      stroke(c, 'M-20-126C-10-133 8-133 18-128', '#4A3D74', 3);
    },
    front: (c) => stroke(c, 'M-2-86L-4-80L1-79', '#A897CC', 2.4),
    teeth: (c, y) => both((s) => shape(c, `M${s * 7 - 2.6} ${y}L${s * 7 + 2.6} ${y}L${s * 7} ${y + 8}z`, '#fff')),
    clothes: (c) => {
      shape(c, 'M-14-58L0-36L14-58z', '#fff');
      bowTie(c, '#C2183F', -48);
    },
  },
  // Mort: zombie, headphones, not listening.
  zombie: {
    body: '#8DB87A',
    belly: '#5B4B8A',
    shirt: '#4A3D74',
    eyes: { x: 17, y: -96, r: 4.4, colour: INK, white: true, odd: 1.45 },
    mouthY: -71,
    behind: (c) => both((s) => oval(c, s * 39, -92, 7, 9, '#7AA568')),
    head: (c) => {
      round(c, 0, HEAD_Y, 40, 38, '#8DB87A');
      shape(
        c,
        'M-34-112C-30-134-14-128-10-138C-2-128 6-140 12-129C20-136 32-126 34-110C20-122-20-122-34-112z',
        '#3B4A2E',
      );
      stroke(c, 'M10-119L30-111M14-123L12-113M20-121L18-110M26-118L24-108', '#2E3B25', 2.2);
      oval(c, -27, -80, 7, 5, '#739F62');
    },
    front: (c) => {
      stroke(c, 'M-41-92C-46-142 46-142 41-92', '#20183A', 6);
      both((s) => {
        box(c, s * 41 - 8, -106, 16, 27, 7, '#20183A');
        box(c, s * 41 - 4, -101, 8, 17, 4, '#FF3D81');
      });
      stroke(c, 'M-2-86L2-86', '#5F8A4F', 3);
    },
    teeth: (c, y) => box(c, -3, y - 1, 5, 5, 1, '#F4F0D8'),
    clothes: (c) => {
      shape(c, 'M-26-62C-18-44 18-44 26-62C34-54 22-36 0-36C-22-36-34-54-26-62z', '#5B4B8A');
      stroke(c, 'M-9-40L-10-18M9-40L10-22', '#E9E4F7', 2.6);
      box(c, -17, -12, 34, 16, 6, '#3B2F63');
    },
  },
  // Zyx: famous on several planets.
  alien: {
    body: '#54D6B8',
    belly: '#FF3D81',
    shirt: '#FF3D81',
    eyes: { x: 17, y: -94, r: 5, colour: INK },
    mouthY: -69,
    behind: (c, p) =>
      both((s) => {
        const w = Math.sin(p.t * 3 + s) * 3;
        stroke(c, `M${s * 14}-122Q${s * 18}-138 ${(s * 24 + w).toFixed(1)}-146`, '#3AAE95', 4);
        oval(c, s * 24 + w, -148, 6.5, 6.5, '#E9FF5B');
      }),
    head: (c) => {
      round(c, 0, -98, 45, 34, '#54D6B8');
      round(c, 0, -80, 28, 23, '#54D6B8');
      for (const [x, y] of [
        [-30, -114],
        [-22, -120],
        [31, -112],
      ] as const)
        oval(c, x, y, 3, 2.4, '#36A78E');
    },
    // Sunglasses. At night.
    front: (c, p) => {
      const y = p.mood < -0.3 ? 8 : 0;
      shape(
        c,
        `M-38 ${-106 + y}L-3 ${-103 + y}C-3 ${-86 + y}-12 ${-82 + y}-20 ${-83 + y}C-32 ${-84 + y}-38 ${-94 + y}-38 ${-106 + y}z`,
        '#1A1433',
      );
      shape(
        c,
        `M38 ${-106 + y}L3 ${-103 + y}C3 ${-86 + y} 12 ${-82 + y} 20 ${-83 + y}C32 ${-84 + y} 38 ${-94 + y} 38 ${-106 + y}z`,
        '#1A1433',
      );
      stroke(c, `M-32 ${-101 + y}L-22 ${-91 + y}M9 ${-101 + y}L19 ${-91 + y}`, '#FF7BB0', 3.4);
    },
    clothes: (c) => {
      stroke(c, 'M-24-56C-14-34 14-34 24-56', '#FFC23D', 5);
      star(c, 0, -32, 11, '#FFE27A');
    },
  },
  // Iris: one eye, sees everything you did wrong.
  cyclops: {
    body: '#F0803C',
    belly: '#FFD0A0',
    shirt: '#2B3A67',
    eyes: { x: 0, y: -99, r: 9, colour: '#3A7D2C', white: true, one: true },
    mouthY: -67,
    behind: (c) => {
      both((s) =>
        shape(
          c,
          `M${s * 18}-122C${s * 22}-140 ${s * 30}-146 ${s * 38}-146C${s * 40}-134 ${s * 38}-120 ${s * 30}-112z`,
          '#F7E7C4',
        ),
      );
    },
    head: (c) => {
      round(c, 0, HEAD_Y, 44, 38, '#F0803C');
      for (const [x, y] of [
        [-33, -82],
        [-27, -76],
        [33, -82],
        [28, -75],
      ] as const)
        oval(c, x, y, 2.4, 2.4, '#C95F22');
    },
    teeth: (c, y) => shape(c, `M-10 ${y + 4}L-5 ${y - 5}L-1 ${y + 4}z`, '#FFF8E4'),
    clothes: (c) => {
      shape(c, 'M-30-36L30-36L44 8L-44 8z', '#2B3A67');
      shape(c, 'M-26-60L-16-60L-14-30L-25-32zM26-60L16-60L14-30L25-32z', '#2B3A67');
      box(c, -13, -26, 26, 16, 4, '#3D5190');
    },
  },
  // Biscuit: werewolf. Do not call him a good boy.
  werewolf: {
    body: '#7C7F95',
    belly: '#D7D9E4',
    shirt: '#241C36',
    eyes: { x: 17, y: -98, r: 4.8, colour: '#241C36', white: '#FFD84A' },
    mouthY: -70,
    behind: (c, p) =>
      both((s) => {
        c.save();
        c.translate(s * 27, -116);
        c.rotate(s * (0.2 + clamp(-p.mood) * 0.55));
        shape(c, 'M-15 10C-13-12-5-28 1-34C5-22 14-8 14 10z', '#646779');
        shape(c, 'M-7 6C-6-6-2-16 1-19C3-12 7-4 7 6z', '#C48A9A');
        c.restore();
      }),
    head: (c) => {
      // Scruffy all round.
      shape(
        c,
        'M-40-104L-54-92L-43-88L-52-74L-38-74L-40-60L-24-64L0-52L24-64L40-60L38-74L52-74L43-88L54-92L40-104z',
        '#646779',
      );
      round(c, 0, HEAD_Y, 41, 37, '#7C7F95');
      shape(c, 'M-12-130L-6-116L0-132L6-116L13-129L10-108L-10-108z', '#565969');
      oval(c, 0, -77, 21, 15, '#D7D9E4');
    },
    front: (c) => {
      shape(c, 'M-8-89C-4-92 4-92 8-89C7-83 3-81 0-81C-3-81-7-83-8-89z', '#241C36');
      stroke(c, 'M22-88L36-78M26-92L38-84', '#565969', 2.4);
    },
    teeth: (c, y) => both((s) => shape(c, `M${s * 8 - 3} ${y}L${s * 8 + 3} ${y}L${s * 8} ${y + 7}z`, '#fff')),
    clothes: (c) => {
      shape(c, 'M-28-58L-6-4L-14 10L-48 10L-46-24zM28-58L6-4L14 10L48 10L46-24z', '#241C36');
      stroke(c, 'M-26-56L-10-14M26-56L10-14', '#57496F', 3);
      stroke(c, 'M-26-60C-12-48 12-48 26-60', '#C2183F', 7);
      for (const x of [-18, -6, 6, 18]) shape(c, `M${x - 3}-51L${x + 3}-51L${x}-60z`, '#E9E9F4');
    },
  },
  // Gloop: slime. Has eaten a skateboard. No regrets.
  slime: {
    body: '#C04BE0',
    belly: '#DA83F0',
    eyes: { x: 17, y: -100, r: 5, colour: INK, white: true, odd: 0.72 },
    mouthY: -74,
    head: (c, p) => {
      round(c, 0, -88, 45, 44, '#C04BE0');
      // Drips.
      for (const [x, n] of [
        [-34, 0],
        [-14, 1.8],
        [22, 3.1],
        [37, 4.4],
      ] as const) {
        const d = 10 + Math.sin(p.t * 1.6 + n) * 6;
        box(c, x - 6, -66, 12, 22 + d, 6, '#A835C8');
      }
      oval(c, -20, -118, 11, 6, 'rgba(255,255,255,0.45)', -0.5);
      for (const [x, y, r] of [
        [26, -76, 5],
        [31, -88, 3],
        [-30, -84, 4],
      ] as const)
        oval(c, x, y, r, r, 'rgba(255,255,255,0.25)');
    },
    clothes: (c) => {
      // Yesterday's dinner, still in there.
      c.save();
      c.globalAlpha = 0.55;
      c.translate(2, -26);
      c.rotate(0.5);
      box(c, -16, -3, 32, 6, 3, '#FFF6DC');
      both((s) => both((q) => oval(c, s * 16, q * 4, 5, 5, '#FFF6DC')));
      c.restore();
    },
  },
  // Tony: skeleton. No stomach. Orders anyway.
  skeleton: {
    body: '#EDE8DA',
    belly: '#2A2145',
    shirt: '#2A2145',
    eyes: { x: 16, y: -93, r: 4, colour: '#5BF0C8', socket: true },
    mouthY: -66,
    head: (c) => {
      box(c, -22, -82, 44, 30, 10, '#D9D2BF');
      round(c, 0, -98, 40, 34, '#EDE8DA');
      stroke(c, 'M24-124L18-116L24-110', '#BDB49C', 2.2);
    },
    front: (c) => {
      shape(c, 'M0-86L-5-77L5-77z', '#2A2145');
      // Beanie.
      shape(c, 'M-41-104C-42-146 42-146 41-104C20-112-20-112-41-104z', '#FF3D81');
      shape(
        c,
        'M-43-101C-43-112-40-114-36-114C-14-120 14-120 36-114C40-114 43-112 43-101C20-110-20-110-43-101z',
        '#C2185B',
      );
    },
    teeth: (c, y) =>
      stroke(
        c,
        `M-11 ${y - 4}L-11 ${y + 4}M-4 ${y - 4}L-4 ${y + 5}M4 ${y - 4}L4 ${y + 5}M11 ${y - 4}L11 ${y + 4}`,
        '#2A2145',
        2,
      ),
    clothes: (c) => {
      stroke(c, 'M0-54L0 4', '#EDE8DA', 5);
      for (const y of [-42, -29, -16]) stroke(c, `M-20 ${y + 3}C-12 ${y - 5} 12 ${y - 5} 20 ${y + 3}`, '#EDE8DA', 4.5);
    },
  },
  // Hexie: witch. Will put it in the group chat.
  witch: {
    body: '#F0C7B0',
    belly: '#4B2A7B',
    shirt: '#2A1748',
    eyes: { x: 15, y: -90, r: 4.8, colour: '#4B2A7B', white: true, liner: true },
    mouthY: -68,
    behind: (c) => shape(c, 'M-38-112C-56-80-52-44-44-26C-30-34 30-34 44-26C52-44 56-80 38-112z', '#17B8A6'),
    head: (c) => {
      round(c, 0, -88, 35, 34, '#F0C7B0');
      shape(c, 'M-36-86C-40-122 40-122 36-86C32-102 20-108 4-106C-8-98-26-100-36-86z', '#17B8A6');
      stroke(c, 'M-26-104C-14-112 4-112 14-109', '#6FE3D6', 3);
    },
    front: (c) => {
      stroke(c, 'M-1-79L2-78', '#CF9C82', 2.6);
      c.save();
      c.translate(0, -110);
      c.rotate(0.06);
      shape(c, 'M-25 0C-18-22-8-42 8-56C16-52 26-54 32-48C20-44 22-20 26 0z', '#2A1748');
      shape(c, 'M-24-3C-22-10-21-12-20-14C-6-8 12-8 24-14L26 0C10 6-12 6-24-3z', '#FF3D81');
      oval(c, 0, 1, 47, 8, '#3B2263');
      c.restore();
    },
    clothes: (c) => {
      stroke(c, 'M-15-57C-8-50 8-50 15-57', '#14102A', 5);
      oval(c, 0, -46, 5, 6, '#E9FF5B');
    },
  },
  // The Critic. Nobody has ever got six stars.
  critic: {
    body: '#17122E',
    belly: '#241C46',
    eyes: { x: 14, y: -92, r: 5, colour: '#FF4A3D', glow: true },
    mouthY: -70,
    head: (c) => {
      shape(c, 'M-48-58C-60-116-30-158 4-168C36-150 60-112 48-58C30-44-30-44-48-58z', '#211A42');
      shape(c, 'M-40-62C-48-108-26-140 2-150C28-138 48-106 40-62z', '#2F2659');
      shape(c, 'M-31-68C-38-104-20-126 0-130C20-126 38-104 31-68C20-56-20-56-31-68z', '#0A0716');
    },
    front: (c) => {
      c.beginPath();
      c.arc(14, -92, 12, 0, Math.PI * 2);
      c.strokeStyle = '#FFC23D';
      c.lineWidth = 3;
      c.stroke();
      stroke(c, 'M25-88C36-74 34-58 30-46', '#FFC23D', 1.8);
    },
    clothes: (c) => {
      shape(c, 'M-18-52L0-12L18-52L12-54L0-30L-12-54z', '#FFFFFF');
      bowTie(c, '#C2183F', -44);
      // The notebook.
      box(c, -40, -24, 24, 30, 3, '#F4F0E6');
      stroke(c, 'M-36-17L-21-17M-36-10L-24-10M-36-3L-22-3', '#8A84A8', 2);
    },
  },
};

/** How high each guest reaches (for placing the speech bubble). */
export const GUEST_TOP: Record<Guest, number> = {
  vampire: 136,
  zombie: 142,
  alien: 158,
  cyclops: 148,
  werewolf: 150,
  slime: 134,
  skeleton: 140,
  witch: 168,
  critic: 170,
};

function drawMouth(c: Ctx, y: number, p: GuestPose, wide = 1): void {
  c.strokeStyle = INK;
  c.lineWidth = 3;
  c.lineCap = 'round';
  c.beginPath();
  switch (p.mouth) {
    case 'smile':
      // More of a smirk.
      c.moveTo(-8 * wide, y + 2);
      c.quadraticCurveTo(2, y + 5, 9 * wide, y - 3);
      c.stroke();
      break;
    case 'flat':
      c.moveTo(-6 * wide, y + 1);
      c.lineTo(6 * wide, y + 1);
      c.stroke();
      break;
    case 'frown':
      c.moveTo(-7 * wide, y + 4);
      c.quadraticCurveTo(0, y - 4, 7 * wide, y + 4);
      c.stroke();
      break;
    case 'open':
      c.moveTo(-10 * wide, y - 3);
      c.quadraticCurveTo(0, y - 1, 10 * wide, y - 3);
      c.quadraticCurveTo(8 * wide, y + 12, 0, y + 12);
      c.quadraticCurveTo(-8 * wide, y + 12, -10 * wide, y - 3);
      c.fillStyle = '#7A2438';
      c.fill();
      oval(c, 0, y + 8, 5 * wide, 3, '#FF7AA2');
      break;
    case 'chew': {
      const k = Math.sin(p.t * 22);
      oval(c, k * 1.5, y + 1, 6 + k, 3.5 - k * 1.2, INK);
      break;
    }
    case 'hum':
      oval(c, 0, y + 1, 4.2, 4.6 + Math.sin(p.t * 9) * 0.8, INK);
      break;
  }
}

export function drawGuest(c: Ctx, guest: Guest, p: GuestPose): void {
  const look = LOOKS[guest];
  const { eyes } = look;
  const breathe = Math.sin(p.t * 2.2) * 1.2;
  const worry = clamp(-p.mood);

  // Shoulders, then whatever they wear.
  const top = look.shirt ?? look.body;
  c.save();
  const g = c.createLinearGradient(0, -64, 0, 8);
  g.addColorStop(0, lighter(top, 0.1));
  g.addColorStop(1, darker(top, 0.2));
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-46, 10);
  c.bezierCurveTo(-50, -36, -36, -64, 0, -64);
  c.bezierCurveTo(36, -64, 50, -36, 46, 10);
  c.closePath();
  c.fill();
  c.clip();
  if (!look.shirt) oval(c, 0, 0, 28, 44, look.belly);
  c.restore();

  c.save();
  c.translate(p.lookX * 2, breathe + worry * 3);
  look.behind?.(c, p);
  c.restore();
  look.clothes?.(c, p);

  c.save();
  c.translate(p.lookX * 2, breathe + worry * 3);
  // Heads shake slowly when the wait gets long.
  c.rotate((worry > 0.5 ? Math.sin(p.t * 3) * 0.05 : 0) + (p.mouth === 'hum' ? Math.sin(p.t * 5) * 0.06 : 0));
  look.head(c, p);

  const blink = (p.t * 0.31 + guest.length * 0.17) % 1 > 0.972;
  const eye = (s: number) => {
    const x = s * eyes.x;
    const y = eyes.y;
    const r = eyes.r * (s < 0 && eyes.odd ? eyes.odd : 1);
    const ex = x + p.lookX * r * 0.45;
    const ey = y + p.lookY * r * 0.35;
    if (eyes.glow) {
      const pulse = 0.75 + 0.25 * Math.sin(p.t * 3);
      const halo = c.createRadialGradient(ex, ey, 0, ex, ey, r * 3);
      halo.addColorStop(0, `rgba(255, 74, 61, ${(0.7 * pulse).toFixed(2)})`);
      halo.addColorStop(1, 'rgba(255, 74, 61, 0)');
      c.fillStyle = halo;
      c.fillRect(ex - r * 3, ey - r * 3, r * 6, r * 6);
    }
    const line = eyes.glow || eyes.socket ? eyes.colour : INK;
    if (eyes.socket) oval(c, x, y, r * 2.4, r * 2.5, '#2A2145');
    if (p.joy) {
      stroke(c, `M${x - r - 2} ${y + 2}Q${x} ${y - r * 1.7} ${x + r + 2} ${y + 2}`, line, 3.4);
      return;
    }
    if (blink) {
      stroke(c, `M${x - r - 1} ${y}L${x + r + 1} ${y}`, line, 3);
      return;
    }
    if (eyes.white) {
      const w = r * 1.9;
      if (eyes.liner) stroke(c, `M${x - s * w} ${y - 2}L${x + s * (w + 6)} ${y - 7}`, INK, 4);
      oval(c, x, y, w, w, typeof eyes.white === 'string' ? eyes.white : '#fff');
      oval(c, ex, ey, r, r, eyes.colour);
      if (eyes.one) oval(c, ex, ey, r * 0.5, r * 0.5, INK);
      oval(c, ex + r * 0.35, ey - r * 0.4, r * 0.32, r * 0.32, '#fff');
      // Half-closed lids: unimpressed until fed, and lower as the wait drags on.
      const lid = 0.34 + worry * 0.22;
      c.save();
      c.beginPath();
      c.rect(x - w - 1, y - w - 1, w * 2 + 2, w * 2 * lid + 1);
      c.clip();
      oval(c, x, y, w + 0.7, w + 0.7, darker(look.body, 0.12));
      c.restore();
      stroke(c, `M${x - w + 1} ${y - w + w * 2 * lid}L${x + w - 1} ${y - w + w * 2 * lid}`, INK, 2.2);
    } else {
      oval(c, ex, ey, r, r * 1.1, eyes.colour);
      oval(c, ex + r * 0.32, ey - r * 0.4, r * 0.36, r * 0.36, '#fff');
    }
    if (worry > 0.15) {
      const by = y - r * (eyes.white ? 1.9 : 1) - 5;
      const tilt = worry * 6;
      if (eyes.one) stroke(c, `M-16 ${by - tilt * 0.3}L0 ${by + tilt * 0.8}L16 ${by - tilt * 0.3}`, line, 4.5);
      else stroke(c, `M${x - s * 8} ${by + tilt}L${x + s * 8} ${by - tilt * 0.4}`, line, 4);
    }
  };
  if (eyes.one) eye(0);
  else both(eye);
  look.front?.(c, p);
  if (guest === 'critic') {
    // A thin red line. It has never curved up on purpose.
    const y = look.mouthY;
    const bend = p.joy || p.mouth === 'open' ? 5 : p.mood < -0.2 ? -4 : 0;
    const chew = p.mouth === 'chew' ? Math.sin(p.t * 22) * 2.5 : 0;
    stroke(c, `M-9 ${y}Q0 ${(y + bend + chew).toFixed(1)} 9 ${y}`, '#FF4A3D', 3);
  } else {
    drawMouth(c, look.mouthY, p);
    if (p.mouth !== 'chew' && p.mouth !== 'hum') look.teeth?.(c, look.mouthY);
  }
  c.restore();
}

/** Paws, drawn over the edge of the counter; one drums its fingers when the wait gets long. */
export function drawPaws(c: Ctx, guest: Guest, p: GuestPose): void {
  const colour = guest === 'critic' ? '#EDE8DA' : LOOKS[guest].body;
  const drum = p.mood < -0.25 && p.cheer < 0.1 ? Math.max(0, Math.sin(p.t * 14)) * 5 : 0;
  both((s) => {
    const y = 1 - p.cheer * 84 - (s === 1 ? drum : 0) + (p.cheer > 0.1 ? Math.sin(p.t * 16 + s) * 3 : 0);
    const x = s * (33 + p.cheer * 24);
    if (p.cheer > 0.05) {
      // The arm, from the shoulder up.
      c.strokeStyle = darker(colour, 0.08);
      c.lineWidth = 15;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(s * 36, -28);
      c.quadraticCurveTo(s * 58, -34, x, y);
      c.stroke();
    }
    round(c, x, y, 12, 9.5, colour);
  });
}
