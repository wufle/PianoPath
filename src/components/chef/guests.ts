/**
 * The customers of Chord Chef, drawn from the waist up behind the counter.
 * Units: (0, 0) is the middle of the counter's edge, the head is about 90 up
 * and everyone is about 100 wide; the scene scales them to fit.
 */
import type { Guest } from '../../music/chef';
import { INK, clamp, darker, lighter, oval, shape, stroke } from './paint';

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
  eyes: { x: number; y: number; r: number };
  mouthY: number;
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

function scarf(c: Ctx, colour: string): void {
  shape(c, 'M-32-60C-16-48 16-48 32-60L34-48C16-34-16-34-34-48z', colour);
  shape(c, 'M10-46L24-48L28-20C22-16 16-16 12-20z', darker(colour, 0.12));
  stroke(c, 'M14-24L25-26', lighter(colour, 0.4), 2.5);
}

function bowTie(c: Ctx, colour: string, y = -50): void {
  c.save();
  c.translate(0, y);
  shape(c, 'M0 0L-17-10C-20-4-20 4-17 10zM0 0L17-10C20-4 20 4 17 10z', colour);
  oval(c, 0, 0, 4.5, 5, darker(colour, 0.2));
  c.restore();
}

const LOOKS: Record<Guest, Look> = {
  bear: {
    body: '#B97A4A',
    belly: '#E9C39A',
    eyes: { x: 16, y: -98, r: 4.6 },
    mouthY: -73,
    behind: (c) =>
      both((s) => {
        round(c, s * 32, -124, 14, 14, '#B97A4A');
        oval(c, s * 32, -123, 7.5, 7.5, '#E9C39A');
      }),
    head: (c) => {
      round(c, 0, HEAD_Y, 43, 40, '#B97A4A');
      oval(c, 0, -78, 20, 15, '#F1D6B4');
    },
    front: (c) => oval(c, 0, -85, 7, 5, INK),
    clothes: (c) => scarf(c, '#F2545B'),
  },
  bunny: {
    body: '#F3E9E2',
    belly: '#FFFFFF',
    eyes: { x: 15, y: -96, r: 4.8 },
    mouthY: -75,
    behind: (c, p) =>
      both((s) => {
        c.save();
        c.translate(s * 15, -120);
        const flop = s === 1 ? 0.35 + 0.05 * Math.sin(p.t * 2.1) + clamp(-p.mood) * 0.7 : 0.08;
        c.rotate(s * flop);
        round(c, 0, -22, 10, 30, '#F3E9E2');
        oval(c, 0, -20, 5, 22, '#FFB3C4');
        c.restore();
      }),
    head: (c) => round(c, 0, HEAD_Y, 38, 35, '#F3E9E2'),
    front: (c) => {
      shape(c, 'M-5-85C-3-88 3-88 5-85L0-80z', '#FF7AA2');
      c.fillStyle = '#fff';
      c.beginPath();
      c.roundRect(-4.5, -73, 4, 7, 1.5);
      c.roundRect(0.5, -73, 4, 7, 1.5);
      c.fill();
    },
    clothes: (c) => {
      shape(c, 'M-28-34C-14-28 14-28 28-34L44 8L-44 8z', '#5AB8FF');
      shape(c, 'M-24-58L-14-58L-12-28L-22-30zM24-58L14-58L12-28L22-30z', '#5AB8FF');
      oval(c, -17, -32, 3, 3, '#FFC23D');
      oval(c, 17, -32, 3, 3, '#FFC23D');
    },
  },
  frog: {
    body: '#6CBF5A',
    belly: '#D8F0B8',
    eyes: { x: 23, y: -121, r: 6 },
    mouthY: -84,
    behind: (c) => both((s) => round(c, s * 23, -120, 15, 15, '#6CBF5A')),
    head: (c) => {
      round(c, 0, -90, 47, 33, '#6CBF5A');
      both((s) => oval(c, s * 23, -121, 10.5, 10.5, '#fff'));
    },
    front: (c) => both((s) => oval(c, s * 4, -97, 1.5, 1.5, '#3C7A33')),
    clothes: (c) => bowTie(c, '#FF8A3D'),
  },
  cat: {
    body: '#8F8DB8',
    belly: '#E4E2F4',
    eyes: { x: 17, y: -96, r: 5 },
    mouthY: -76,
    behind: (c, p) => {
      both((s) => {
        c.save();
        c.translate(s * 26, -116);
        c.rotate(s * (0.12 + clamp(-p.mood) * 0.5));
        shape(c, 'M-15 8C-13-10-4-24 0-27C4-24 13-10 15 8z', '#8F8DB8');
        shape(c, 'M-7 4C-6-6-2-14 0-16C2-14 6-6 7 4z', '#FFB3C4');
        c.restore();
      });
    },
    head: (c) => {
      round(c, 0, HEAD_Y, 42, 36, '#8F8DB8');
      shape(c, 'M-10-127L-7-112L-3-127zM3-127L7-112L10-127zM-3-128L0-109L3-128z', '#6E6C9A');
      oval(c, -7, -79, 10, 8, '#E4E2F4');
      oval(c, 7, -79, 10, 8, '#E4E2F4');
    },
    front: (c) => {
      shape(c, 'M-4.5-86L4.5-86L0-81z', '#FF7AA2');
      stroke(c, 'M-20-80L-40-84M-20-77L-40-74M20-80L40-84M20-77L40-74', 'rgba(255,255,255,0.75)', 1.6);
    },
    clothes: (c) => {
      shape(c, 'M-30-61C-14-51 14-51 30-61L31-53C14-42-14-42-31-53z', '#2FC59E');
      oval(c, 0, -45, 6, 6, '#FFC23D');
      oval(c, 0, -43, 1.6, 1.6, INK);
    },
  },
  penguin: {
    body: '#33406B',
    belly: '#FFFFFF',
    eyes: { x: 14, y: -97, r: 4.6 },
    mouthY: -72,
    head: (c) => {
      round(c, 0, -94, 39, 39, '#33406B');
      oval(c, -13, -92, 17, 19, '#fff');
      oval(c, 13, -92, 17, 19, '#fff');
      oval(c, 0, -80, 22, 15, '#fff');
    },
    front: (c) => {
      shape(c, 'M-9-88C-4-92 4-92 9-88C6-81 3-79 0-78C-3-79-6-81-9-88z', '#FF9F2E');
      stroke(c, 'M-7-86.5C-3-85 3-85 7-86.5', '#D97A10', 1.4);
    },
    clothes: (c) => bowTie(c, '#FF7AA2'),
  },
  fox: {
    body: '#EE7E3D',
    belly: '#FFF3E4',
    eyes: { x: 16, y: -95, r: 4.6 },
    mouthY: -73,
    behind: (c, p) =>
      both((s) => {
        c.save();
        c.translate(s * 27, -114);
        c.rotate(s * (0.16 + clamp(-p.mood) * 0.55));
        shape(c, 'M-16 10C-14-14-4-32 1-36C6-30 14-10 15 10z', '#EE7E3D');
        shape(c, 'M-7-19C-4-28-1-34 1-36C4-33 7-26 9-18z', '#3A2A33');
        shape(c, 'M-7 6C-6-8-2-15 0-18C3-14 6-6 7 6z', '#FFF3E4');
        c.restore();
      }),
    head: (c) => {
      round(c, 0, HEAD_Y, 41, 36, '#EE7E3D');
      shape(c, 'M-41-88C-28-90-16-86 0-74C16-86 28-90 41-88C38-66 18-56 0-56C-18-56-38-66-41-88z', '#FFF3E4');
    },
    front: (c) => oval(c, 0, -82, 6, 4.6, INK),
    clothes: (c) => scarf(c, '#3E8EF7'),
  },
  pig: {
    body: '#F7A8B8',
    belly: '#FFD3DB',
    eyes: { x: 19, y: -98, r: 4.4 },
    mouthY: -70,
    behind: (c) =>
      both((s) => {
        c.save();
        c.translate(s * 28, -118);
        c.rotate(s * 0.5);
        shape(c, 'M-13 8C-12-10-3-20 2-20C9-14 13-2 12 8z', '#EE8FA4');
        c.restore();
      }),
    head: (c) => round(c, 0, HEAD_Y, 43, 38, '#F7A8B8'),
    front: (c) => {
      oval(c, 0, -84, 15, 11, '#EE8FA4');
      oval(c, -5, -84, 2.6, 3.8, '#B8566E');
      oval(c, 5, -84, 2.6, 3.8, '#B8566E');
    },
    clothes: (c) => {
      // A little beret and a string of pearls.
      shape(c, 'M-26-124C-24-140 18-144 26-126C14-120-14-119-26-124z', '#7A5BD0');
      oval(c, 2, -140, 3, 4, '#7A5BD0');
      for (let i = -4; i <= 4; i++) oval(c, i * 7, -46 - Math.abs(i) * 2.4 + 4, 3.8, 3.8, '#fff');
    },
  },
  owl: {
    body: '#9A7355',
    belly: '#EBD6BB',
    eyes: { x: 17, y: -96, r: 6.4 },
    mouthY: -68,
    behind: (c) =>
      both((s) => {
        c.save();
        c.scale(s, 1);
        shape(c, 'M12-122C22-130 32-138 40-140C41-128 40-116 36-106z', '#7E5B41');
        c.restore();
      }),
    head: (c) => {
      round(c, 0, HEAD_Y, 42, 38, '#9A7355');
      both((s) => oval(c, s * 17, -95, 18, 18, '#F6E8D2'));
    },
    front: (c) => {
      both((s) => {
        c.beginPath();
        c.arc(s * 17, -96, 15, 0, Math.PI * 2);
        c.strokeStyle = '#2FC59E';
        c.lineWidth = 3;
        c.stroke();
      });
      stroke(c, 'M-3-99C-1-101 1-101 3-99', '#2FC59E', 3);
      shape(c, 'M-6-88C-3-90 3-90 6-88L0-77z', '#FFB020');
    },
    clothes: (c) => {
      const f = '#C9A680';
      for (const [x, y] of [
        [-12, -36],
        [0, -36],
        [12, -36],
        [-6, -26],
        [6, -26],
        [-12, -16],
        [0, -16],
        [12, -16],
      ] as const)
        stroke(c, `M${x - 4} ${y}C${x - 3} ${y + 5} ${x + 3} ${y + 5} ${x + 4} ${y}`, f, 2.2);
    },
  },
  critic: {
    body: '#3B3557',
    belly: '#FFFFFF',
    eyes: { x: 17, y: -101, r: 4.6 },
    mouthY: -69,
    head: (c) => round(c, 0, -92, 47, 41, '#A58A86'),
    front: (c, p) => {
      // Tusks, whisker pads, nose, monocle and top hat.
      both((s) => {
        c.save();
        c.scale(s, 1);
        shape(c, 'M7-72C7-56 9-48 12-44C15-50 17-60 17-72z', '#FFFDF4');
        c.restore();
      });
      const chew = p.mouth === 'chew' ? Math.sin(p.t * 22) * 1.5 : 0;
      both((s) => round(c, s * 13, -78 + chew, 17, 13, '#D9C0B8'));
      both((s) => {
        for (const [x, y] of [
          [8, -80],
          [14, -83],
          [20, -79],
          [11, -74],
          [18, -73],
        ] as const)
          oval(c, s * x, y + chew, 1.3, 1.3, '#8B6B66');
      });
      oval(c, 0, -90, 8, 5.5, '#5A4247');
      c.beginPath();
      c.arc(17, -101, 12, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,255,255,0.18)';
      c.fill();
      c.strokeStyle = '#FFC23D';
      c.lineWidth = 3;
      c.stroke();
      stroke(c, 'M28-97C38-84 38-66 32-52', '#FFC23D', 1.6);
      c.save();
      c.translate(-4, -128);
      c.rotate(-0.08);
      shape(c, 'M-27-46C-18-50 18-50 27-46L24 2L-24 2z', '#2B2745');
      shape(c, 'M-25-14L25-14L24.300 0L-24.300 0z', '#F2545B');
      oval(c, 0, 3, 40, 7, '#3B3557');
      c.restore();
    },
    clothes: (c) => {
      shape(c, 'M-20-60L0-20L20-60L30-56L14 8L-14 8L-30-56z', '#FFFFFF');
      shape(c, 'M-22-60L-6-6L-30 8L-46 8L-44-20zM22-60L6-6L30 8L46 8L44-20z', '#3B3557');
      bowTie(c, '#F2545B', -48);
    },
  },
};

/** How high each guest reaches (for placing the speech bubble). */
export const GUEST_TOP: Record<Guest, number> = {
  bear: 140,
  bunny: 162,
  frog: 138,
  cat: 146,
  penguin: 136,
  fox: 150,
  pig: 145,
  owl: 142,
  critic: 180,
};

function drawMouth(c: Ctx, y: number, p: GuestPose, wide: number): void {
  c.strokeStyle = INK;
  c.lineWidth = 3;
  c.lineCap = 'round';
  c.beginPath();
  switch (p.mouth) {
    case 'smile':
      c.moveTo(-8 * wide, y - 2);
      c.quadraticCurveTo(0, y + 7, 8 * wide, y - 2);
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

  // Body: shoulders and tummy, then whatever they wear.
  c.save();
  const g = c.createLinearGradient(0, -64, 0, 8);
  g.addColorStop(0, lighter(look.body, 0.08));
  g.addColorStop(1, darker(look.body, 0.18));
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-46, 10);
  c.bezierCurveTo(-50, -36, -36, -64, 0, -64);
  c.bezierCurveTo(36, -64, 50, -36, 46, 10);
  c.closePath();
  c.fill();
  c.clip();
  oval(c, 0, 0, 28, 44, look.belly);
  c.restore();

  // Hats and collars sit with the clothes, so the head comes in between where it needs to.
  const overHead = guest === 'pig';
  if (!overHead) look.clothes?.(c, p);

  c.save();
  c.translate(p.lookX * 2, breathe + worry * 3);
  // Impatient heads shake slowly.
  c.rotate((worry > 0.5 ? Math.sin(p.t * 3) * 0.05 : 0) + (p.mouth === 'hum' ? Math.sin(p.t * 5) * 0.06 : 0));
  look.behind?.(c, p);
  look.head(c, p);

  // Rosy cheeks.
  both((s) => oval(c, s * (eyes.x + 11), Math.max(eyes.y + 15, -88), 6.5, 4.5, 'rgba(255, 98, 120, 0.32)'));

  // Eyes: wide open, blinking, or squeezed shut with joy.
  const blink = (p.t * 0.31 + guest.length * 0.17) % 1 > 0.972;
  both((s) => {
    const x = s * eyes.x;
    if (p.joy) {
      stroke(
        c,
        `M${x - eyes.r - 1} ${eyes.y + 2}Q${x} ${eyes.y - eyes.r * 1.6} ${x + eyes.r + 1} ${eyes.y + 2}`,
        INK,
        3.4,
      );
    } else if (blink) stroke(c, `M${x - eyes.r} ${eyes.y}L${x + eyes.r} ${eyes.y}`, INK, 3);
    else {
      const ex = x + p.lookX * 2.2;
      const ey = eyes.y + p.lookY * 2;
      oval(c, ex, ey, eyes.r, eyes.r * 1.18, INK);
      oval(c, ex + eyes.r * 0.32, ey - eyes.r * 0.4, eyes.r * 0.36, eyes.r * 0.36, '#fff');
    }
    if (worry > 0.15 && !p.joy) {
      // Eyebrows come down in the middle as patience runs out.
      const by = eyes.y - eyes.r - 6;
      const tilt = worry * 5;
      stroke(c, `M${x - s * 7} ${by + tilt}L${x + s * 7} ${by - tilt * 0.4}`, INK, 3.4);
    }
  });
  look.front?.(c, p);
  if (guest !== 'critic' && !(guest === 'owl' && p.mouth !== 'chew')) {
    drawMouth(c, look.mouthY, p, guest === 'frog' ? 1.8 : 1);
  }
  if (overHead) {
    look.clothes?.(c, p);
  }
  c.restore();
}

/** Paws, drawn over the edge of the counter; one drums its fingers when the wait gets long. */
export function drawPaws(c: Ctx, guest: Guest, p: GuestPose): void {
  const colour = guest === 'critic' ? '#A58A86' : LOOKS[guest].body;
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
