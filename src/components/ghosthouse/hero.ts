/** The player's own character in a beanie, sneaking through the house with a torch. */
export interface HeroLook {
  colour: string;
  /** Outline in a 100 × 100 box. */
  outline: string;
  face: number;
}

export type HeroPose = 'idle' | 'sneak' | 'boo' | 'fright' | 'knock' | 'cheer';

export interface HeroDraw {
  x: number;
  /** The floor under its feet. */
  y: number;
  /** Height of the body, in pixels. */
  size: number;
  t: number;
  pose: HeroPose;
  /** 0–1 through the pose. */
  p: number;
  /** Where it is in its stride, in steps. */
  stride: number;
  /** Torch brightness, 0–1. */
  light: number;
}

const INK = '#1B1F3B';
const TAU = Math.PI * 2;
const outlines = new Map<string, Path2D>();

/** Draws the hero and returns where the torch is and which way it points, for the light. */
export function drawHero(
  ctx: CanvasRenderingContext2D,
  look: HeroLook,
  d: HeroDraw,
): { x: number; y: number; angle: number } {
  const { size: s, pose, p, t } = d;
  let path = outlines.get(look.outline);
  if (!path) outlines.set(look.outline, (path = new Path2D(look.outline)));

  const jump =
    pose === 'fright'
      ? Math.sin(Math.min(1, p * 1.6) * Math.PI) * 0.5
      : pose === 'cheer'
        ? Math.abs(Math.sin(t * 6)) * 0.28
        : 0;
  const crouch = pose === 'sneak' ? Math.sin(p * Math.PI) * 0.09 : pose === 'boo' ? -Math.sin(p * Math.PI) * 0.16 : 0;
  const bob = Math.sin(t * 2.2) * 0.012;
  const leg = 0.2;
  const lean = pose === 'boo' ? 0.16 * Math.sin(p * Math.PI) : pose === 'sneak' ? 0.05 : pose === 'fright' ? -0.14 : 0;

  // Shadow on the floor.
  ctx.fillStyle = 'rgba(5, 3, 20, 0.45)';
  ctx.beginPath();
  ctx.ellipse(d.x, d.y + s * 0.02, s * 0.42 * (1 - jump * 0.6), s * 0.07, 0, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.translate(d.x, d.y - jump * s);

  // Legs: the front foot reaches out on tiptoe as it steps.
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.075;
  for (const side of [-1, 1]) {
    const swing = Math.sin(d.stride * Math.PI + (side > 0 ? 0 : Math.PI));
    const moving = pose === 'sneak' || pose === 'knock' ? 1 : 0;
    const dangle = jump > 0.05 ? side * 0.12 : 0;
    const fx = side * s * 0.15 + (swing * s * 0.13 + dangle * s) * (moving || jump > 0.05 ? 1 : 0);
    const lift =
      Math.max(0, Math.cos(d.stride * Math.PI + (side > 0 ? 0 : Math.PI))) * s * 0.09 * moving * Math.sin(p * Math.PI);
    ctx.beginPath();
    ctx.moveTo(side * s * 0.14, -s * (leg + 0.06));
    ctx.quadraticCurveTo(side * s * 0.16, -s * 0.12, fx, -s * 0.045 - lift);
    ctx.stroke();
    ctx.fillStyle = '#F4F0FF';
    ctx.beginPath();
    ctx.ellipse(fx + s * 0.04, -s * 0.04 - lift, s * 0.095, s * 0.052, 0, 0, TAU);
    ctx.fill();
  }

  ctx.translate(0, -s * (leg - 0.02));
  ctx.rotate(lean);
  ctx.scale(1 + crouch * 0.7, 1 - crouch + bob);

  // Back arm: up in the air for a fright, a boo or a cheer.
  const up = pose === 'fright' || pose === 'boo' || pose === 'cheer';
  ctx.strokeStyle = look.colour;
  ctx.lineWidth = s * 0.1;
  const wave = Math.sin(t * 16) * s * 0.03 * (up ? 1 : 0);
  ctx.beginPath();
  ctx.moveTo(-s * 0.32, -s * 0.36);
  ctx.quadraticCurveTo(-s * 0.52, -s * (up ? 0.5 : 0.3), -s * 0.52 + wave, -s * (up ? 0.86 : 0.18));
  ctx.stroke();

  // Backpack.
  ctx.fillStyle = '#2A2E42';
  ctx.beginPath();
  ctx.roundRect(-s * 0.56, -s * 0.56, s * 0.3, s * 0.42, s * 0.09);
  ctx.fill();
  ctx.fillStyle = '#FF4B3A';
  ctx.fillRect(-s * 0.53, -s * 0.36, s * 0.16, s * 0.03);

  // Body: the player's character.
  ctx.save();
  ctx.scale(s / 100, s / 100);
  ctx.translate(-50, -92);
  ctx.fillStyle = look.colour;
  ctx.fill(path);
  // Torch light on the front, shade at the back.
  const shade = ctx.createLinearGradient(8, 0, 92, 30);
  shade.addColorStop(0, 'rgba(30, 14, 70, 0.42)');
  shade.addColorStop(0.55, 'rgba(30, 14, 70, 0.05)');
  shade.addColorStop(1, 'rgba(255, 236, 170, 0.42)');
  ctx.fillStyle = shade;
  ctx.fill(path);
  heroFace(ctx, look, pose, p, t);
  ctx.restore();

  beanie(ctx, s, t, jump);

  // Front arm with the torch (or knocking).
  const knock = pose === 'knock' ? Math.sin(p * Math.PI) : 0;
  const hx = s * (0.58 + knock * 0.1);
  const hy = -s * (pose === 'boo' ? 0.74 : pose === 'fright' ? 0.66 : 0.44 + knock * 0.1);
  ctx.strokeStyle = look.colour;
  ctx.lineWidth = s * 0.1;
  ctx.beginPath();
  ctx.moveTo(s * 0.3, -s * 0.34);
  ctx.quadraticCurveTo(s * 0.46, -s * 0.28, hx, hy);
  ctx.stroke();
  const angle =
    Math.sin(t * 1.3 + d.stride) * 0.05 +
    (pose === 'fright' ? Math.sin(t * 24) * 0.35 : pose === 'boo' ? -0.12 : pose === 'cheer' ? -0.9 : 0);
  torch(ctx, hx, hy, s, angle, d.light);
  ctx.restore();

  return { x: d.x + hx + s * 0.2 + lean * s * 0.4, y: d.y - jump * s - s * leg + hy, angle: angle + lean * 0.5 };
}

function heroFace(ctx: CanvasRenderingContext2D, look: HeroLook, pose: HeroPose, p: number, t: number): void {
  // Looking where it's going.
  const dx = 7;
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  const wide = pose === 'fright';
  const eyes = [38 + dx, 62 + dx];
  if (pose === 'cheer' || (look.face === 2 && !wide && pose !== 'boo')) {
    for (const x of eyes) {
      ctx.beginPath();
      ctx.moveTo(x - 5, 51);
      ctx.quadraticCurveTo(x, 44, x + 5, 51);
      ctx.stroke();
    }
  } else {
    const blink = Math.sin(t * 1.1) > 0.99;
    for (const x of eyes) {
      if (wide) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, 48, 10, 0, TAU);
        ctx.fill();
        ctx.fillStyle = INK;
      }
      ctx.beginPath();
      ctx.ellipse(x + (pose === 'sneak' ? 1.5 : 0), 49, wide ? 4 : 6, blink ? 1 : wide ? 4 : 6.4, 0, 0, TAU);
      ctx.fill();
      if (!wide && !blink) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x + 2.4, 46.6, 2.1, 0, TAU);
        ctx.fill();
        ctx.fillStyle = INK;
      }
    }
  }
  // Brows: this one means business.
  if (pose === 'boo' || pose === 'sneak' || pose === 'knock') {
    ctx.lineWidth = 4;
    const drop = pose === 'boo' ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(eyes[0]! - 7, 39);
    ctx.lineTo(eyes[0]! + 6, 38 + drop);
    ctx.moveTo(eyes[1]! - 6, 38 + drop);
    ctx.lineTo(eyes[1]! + 7, 39);
    ctx.stroke();
    ctx.lineWidth = 4.5;
  }
  ctx.fillStyle = INK;
  const mx = 50 + dx;
  if (pose === 'boo') {
    const o = Math.sin(p * Math.PI);
    ctx.beginPath();
    ctx.ellipse(mx, 67, 7 + o * 3, 4 + o * 10, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FF7AA2';
    ctx.beginPath();
    ctx.ellipse(mx, 70 + o * 5, 5 * o, 3.5 * o, 0, 0, TAU);
    ctx.fill();
  } else if (pose === 'fright') {
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) ctx.lineTo(mx - 10 + i * 5, 66 + (i % 2 ? 4 : 0));
    ctx.stroke();
  } else if (pose === 'sneak') {
    ctx.beginPath();
    ctx.moveTo(mx - 6, 66);
    ctx.lineTo(mx + 6, 65);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(mx - 7, 63);
    if (pose === 'cheer') ctx.quadraticCurveTo(mx, 76, mx + 8, 63);
    else ctx.lineTo(mx + 7, 64);
    ctx.stroke();
  }
}

/** A slouchy beanie. */
function beanie(ctx: CanvasRenderingContext2D, s: number, t: number, jump: number): void {
  const flop = Math.sin(t * 2.1) * 0.012 - jump * 0.18;
  ctx.save();
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(-0.33, -0.68);
  ctx.bezierCurveTo(-0.44, -0.9, -0.42, -1.02 + flop, -0.24, -1.05 + flop);
  ctx.bezierCurveTo(-0.02, -1.1 + flop, 0.3, -1.02, 0.33, -0.7);
  ctx.closePath();
  ctx.fillStyle = '#3A3F55';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.lineWidth = 0.02;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.moveTo(-0.33 + i * 0.11, -0.66);
    ctx.quadraticCurveTo(-0.36 + i * 0.1, -0.9, -0.28 + i * 0.07, -1.1);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#59607D';
  ctx.lineWidth = 0.13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.3, -0.69);
  ctx.quadraticCurveTo(0, -0.8, 0.3, -0.7);
  ctx.stroke();
  ctx.fillStyle = '#FF4B3A';
  ctx.beginPath();
  ctx.roundRect(0.08, -0.79, 0.1, 0.07, 0.015);
  ctx.fill();
  ctx.restore();
}

function torch(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, angle: number, light: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(s, s);
  ctx.fillStyle = '#23263A';
  ctx.beginPath();
  ctx.roundRect(-0.08, -0.045, 0.24, 0.09, 0.025);
  ctx.fill();
  ctx.fillStyle = '#59607D';
  ctx.beginPath();
  ctx.moveTo(0.13, -0.05);
  ctx.lineTo(0.22, -0.085);
  ctx.lineTo(0.22, 0.085);
  ctx.lineTo(0.13, 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = `rgba(255, 248, 214, ${0.25 + 0.75 * light})`;
  ctx.beginPath();
  ctx.ellipse(0.22, 0, 0.022, 0.08, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#FF4B3A';
  ctx.fillRect(0.02, -0.06, 0.05, 0.02);
  ctx.restore();
}
