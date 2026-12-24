/**
 * Draws Note Invaders onto a canvas: a staff drifting through space, the base
 * on the left beside the clef, and the invaders (real notes, with eyes)
 * marching towards it. Notes sit on their true line or space, so reading them
 * is the game; everything else (stars, sparks, shakes, score pop-ups) is
 * there to make a zap feel like a zap.
 */
import { AFTERGLOW, invaderName, staffFor, type Invader, type InvaderClef, type InvaderKind } from '../music/invaders';
import { isBlack, whiteIndex } from '../music/notes';
import { drawAccidental } from './staff';

const C4 = whiteIndex(60);
const stepOf = (midi: number) => whiteIndex(midi) - C4;
const TREBLE_LINES = [2, 4, 6, 8, 10];
const BASS_LINES = [-10, -8, -6, -4, -2];

const LINE = 'rgba(255, 255, 255, 0.42)';
const INK = '#FFFFFF';
const LASER = '#FFC23D';
const GOOD = '#3DDC97';
const BAD = '#FF6B6B';
const ICE = '#8FE3FF';
const KIND_COLOUR: Record<Exclude<InvaderKind, 'normal'>, string> = { gold: '#FFD24A', repair: GOOD, ice: ICE };

export interface InvaderScene {
  clef: InvaderClef;
  invaders: readonly Invader[];
  time: number;
  shields: number;
  /** Shields at the start. */
  maxShields: number;
  colour: string;
  /** Show every invader's name (for a grown-up helping). */
  names: boolean;
  /** The cannon is jammed after a wrong key. */
  jammed: boolean;
  /** Everything is slowed by an ice invader. */
  iced: boolean;
  /** Fewer sparks and no shaking (the system asks for less motion). */
  calm: boolean;
}

interface Star {
  x: number;
  y: number;
  /** 0.2 (far, slow, dim) to 1 (near). */
  z: number;
}

/** Things that move smoothly between frames (kept by the screen). */
export interface InvaderFx {
  cannonY: number | null;
  /** Game time the base was last hit, for a red flash. */
  hurtAt: number;
  /** Game time of the last shake and how hard (0–1). */
  shakeAt: number;
  shake: number;
  /** Game time the cannon last fired. */
  firedAt: number;
  /** Set by the drawing: the smallest gap between invaders, as a fraction of the staff. */
  spacing: number;
  stars: Star[];
}

export function newInvaderFx(): InvaderFx {
  // Stars from a fixed little sequence, so they're the same every round.
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const stars = Array.from({ length: 110 }, () => ({ x: r(), y: r(), z: 0.2 + 0.8 * r() ** 2 }));
  return { cannonY: null, hurtAt: -10, shakeAt: -10, shake: 0, firedAt: -10, spacing: 0, stars };
}

/** A small number from an invader's id, the same every frame (for its sparks). */
const hash = (id: number, k: number) => {
  const v = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

export function drawInvaders(canvas: HTMLCanvasElement, scene: InvaderScene, fx: InvaderFx): void {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  // Stars drifting past: the staff is flying through space towards the invaders.
  const drift = scene.time * (scene.iced ? 0.004 : 0.012);
  for (const st of fx.stars) {
    const sx = (((st.x - drift * st.z) % 1) + 1) % 1;
    ctx.globalAlpha = 0.25 + 0.6 * st.z;
    ctx.fillStyle = scene.iced ? ICE : '#FFFFFF';
    ctx.beginPath();
    ctx.arc(sx * w, st.y * h, 0.5 + st.z * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // A shake when something hits the base.
  const shakeT = scene.time - fx.shakeAt;
  if (!scene.calm && shakeT < 0.4) {
    const a = fx.shake * (1 - shakeT / 0.4) * 9;
    ctx.translate(Math.sin(scene.time * 91) * a, Math.cos(scene.time * 77) * a * 0.6);
  }

  // Same layout as the lesson staff: each line or space is one step.
  const GAP = scene.clef === 'grand' ? 2.5 : 0;
  const span =
    scene.clef === 'grand'
      ? { top: 13 + GAP, bottom: -13 - GAP }
      : scene.clef === 'treble'
        ? { top: 14, bottom: -5 }
        : { top: 5, bottom: -14 };
  const pad = scene.clef === 'grand' ? 4 : 1.5;
  const s = Math.max(8, Math.min(h / ((span.top - span.bottom) / 2 + pad), 30, w / 20));
  const centre = (span.top + span.bottom) / 2;
  const yOn = (step: number, staff: 'treble' | 'bass') =>
    h / 2 - (step + (staff === 'treble' ? GAP : -GAP) - centre) * (s / 2);
  const staves: ('treble' | 'bass')[] = scene.clef === 'grand' ? ['treble', 'bass'] : [scene.clef];
  const lineYs = staves.flatMap((st) => (st === 'treble' ? TREBLE_LINES : BASS_LINES).map((l) => yOn(l, st)));
  const staffTop = Math.min(...lineYs);
  const staffBottom = Math.max(...lineYs);

  const clefW = s * 3.6;
  const baseX = clefW + s * 3.4;
  const startX = baseX + s * 1.6;
  const endX = w - s * 1.8;
  const xOf = (x: number) => startX + x * (endX - startX);
  // Tell the game how close together invaders may march (about four line gaps).
  fx.spacing = Math.min(0.5, (s * 4) / Math.max(1, endX - startX));

  // Staff lines, frosted while iced.
  ctx.strokeStyle = scene.iced ? 'rgba(143, 227, 255, 0.6)' : LINE;
  ctx.lineWidth = 1.3;
  for (const y of lineYs) {
    ctx.beginPath();
    ctx.moveTo(s * 0.4, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Clefs.
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const clefFont = (size: number) => `${size}px 'Noto Music', 'Segoe UI Symbol', 'Apple Symbols', serif`;
  if (staves.includes('treble')) {
    ctx.font = clefFont(s * 6.2);
    ctx.fillText('𝄞', s * 1.9, yOn(2, 'treble') + s * 1.35);
  }
  if (staves.includes('bass')) {
    ctx.font = clefFont(s * 3.4);
    ctx.fillText('𝄢', s * 1.9, yOn(-4, 'bass') + s * 1.55);
  }
  if (scene.clef === 'grand') ctx.fillRect(s * 0.4, yOn(10, 'treble'), 2, yOn(-10, 'bass') - yOn(10, 'treble'));

  // The base: a glowing force field, one band per shield.
  const hurt = Math.max(0, 1 - (scene.time - fx.hurtAt) / 0.6);
  const wallColour = scene.shields >= scene.maxShields ? GOOD : scene.shields > 1 ? LASER : BAD;
  const top = staffTop - s * 2;
  const bottom = staffBottom + s * 2;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < scene.maxShields; i++) {
    const up = i < scene.shields;
    const justLost = hurt > 0 && i === scene.shields;
    const colour = justLost ? BAD : up ? wallColour : 'rgba(255,255,255,0.1)';
    ctx.strokeStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = up || justLost ? s * (0.6 + hurt) : 0;
    ctx.globalAlpha = up ? 0.5 + 0.3 * Math.sin(scene.time * 3 + i) ** 2 : justLost ? hurt : 1;
    ctx.lineWidth = i === 0 ? s * 0.26 : s * 0.12;
    const x = baseX - i * s * 0.42;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }
  ctx.restore();

  const yOfInvader = (inv: Invader) => {
    const flat = inv.flat && isBlack(inv.midi);
    const step = stepOf(flat ? inv.midi + 1 : inv.midi);
    const staff = staffFor(scene.clef, inv.midi);
    return { step, staff, y: yOn(step, staff) };
  };

  // Aim the cannon at the closest marching invader.
  const marching = scene.invaders.filter((i) => i.state === 'marching').sort((a, b) => a.x - b.x);
  const aim = marching[0] ? yOfInvader(marching[0]).y : (staffTop + staffBottom) / 2;
  fx.cannonY = fx.cannonY === null ? aim : fx.cannonY + (aim - fx.cannonY) * 0.2;
  const cannonX = baseX - s * 2.4;

  // The formation: its notes march in a row, joined by a beam like quavers.
  const boss = marching.filter((i) => i.boss);
  const stemTop = (inv: Invader) => yOfInvader(inv).y - s * 3.2;
  const beamY = boss.length ? Math.min(...boss.map(stemTop)) - s * 0.4 : 0;
  if (boss.length > 1) {
    const x0 = xOf(boss[0]!.x) + s * 0.56;
    const x1 = xOf(boss[boss.length - 1]!.x) + s * 0.56;
    ctx.save();
    ctx.fillStyle = scene.colour;
    ctx.shadowColor = scene.colour;
    ctx.shadowBlur = s * 0.8;
    ctx.fillRect(x0 - s * 0.08, beamY - s * 0.3, x1 - x0 + s * 0.16, s * 0.6);
    ctx.restore();
  }
  // A crown over the front of the tune: that's the one to play next.
  if (boss.length) drawCrown(ctx, xOf(boss[0]!.x) + s * 0.56, beamY - s * 1.1, s, LASER);

  /** Drawn last, over everything: names and points. */
  const pops: (() => void)[] = [];
  for (const inv of scene.invaders) {
    const { step, staff, y } = yOfInvader(inv);
    const x = xOf(inv.x);
    const age = scene.time - inv.since;
    const own = inv.kind === 'normal' ? scene.colour : KIND_COLOUR[inv.kind];

    if (inv.state === 'zapped') {
      drawBlast(ctx, inv, x, y, age, s, own, cannonX, fx.cannonY, scene.calm);
      const t = Math.min(1, age / AFTERGLOW);
      pops.push(() => {
        label(ctx, invaderName(inv.midi, inv.flat), x, y - s * (2.4 + t * 1.6), s, GOOD, 1 - t * 0.6);
        if (inv.points <= 0) return;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t * 1.1);
        ctx.font = `800 ${Math.max(11, s * 0.85)}px 'Bricolage Grotesque', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = inv.kind === 'gold' ? KIND_COLOUR.gold : LASER;
        ctx.fillText(`+${inv.points}`, x, y - s * (0.9 + t * 1.6));
        ctx.restore();
      });
      continue;
    }

    const landed = inv.state === 'landed';
    const alpha = landed ? Math.max(0, 1 - age / AFTERGLOW) : 1;
    const colour = landed ? BAD : own;
    ctx.globalAlpha = alpha;

    // Ledger lines.
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.3;
    const ledgers: number[] = [];
    if (staff === 'treble') {
      for (let l = 0; l >= step; l -= 2) ledgers.push(l);
      for (let l = 12; l <= step; l += 2) ledgers.push(l);
    } else {
      for (let l = 0; l <= step; l += 2) ledgers.push(l);
      for (let l = -12; l >= step; l -= 2) ledgers.push(l);
    }
    for (const l of ledgers) {
      ctx.beginPath();
      ctx.moveTo(x - s * 1, yOn(l, staff));
      ctx.lineTo(x + s * 1, yOn(l, staff));
      ctx.stroke();
    }

    // Stem, with an antenna on the end (a badge for the special ones).
    const middle = staff === 'treble' ? 6 : -6;
    const inBeam = inv.boss && !landed && boss.length > 1;
    const up = inv.boss || step < middle;
    const sx = up ? x + s * 0.56 : x - s * 0.56;
    const ey = inBeam ? beamY : up ? y - s * 3.2 : y + s * 3.2;
    const wobble = scene.iced ? 0 : Math.sin(scene.time * 6 + inv.id) * s * 0.18;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(1.5, s * 0.12);
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.lineTo(sx, ey);
    ctx.stroke();
    if (!inBeam) drawAntenna(ctx, inv.kind, sx + wobble, ey + (up ? -s * 0.35 : s * 0.35), s, colour, scene.time);

    // Singing: the head swells for a moment and sound rings spread out.
    const sang = scene.time - inv.sangAt;
    const swell = !landed && sang < 0.25 ? 1 + 0.28 * (1 - sang / 0.25) : 1;
    if (!landed && sang < 0.45) {
      ctx.save();
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(1.2, s * 0.1);
      ctx.globalAlpha = alpha * (1 - sang / 0.45);
      for (const r of [1.1, 1.7]) {
        ctx.beginPath();
        ctx.arc(x, y, s * (r + sang * 2), Math.PI * 0.75, Math.PI * 1.25);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Head, with two eyes on the base. Close to it, they narrow.
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(swell, swell);
    ctx.rotate(-0.35);
    ctx.shadowColor = colour;
    ctx.shadowBlur = s * (inv.kind === 'normal' ? 0.6 : 1.2);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.66, s * 0.47, 0, 0, Math.PI * 2);
    ctx.fill();
    if (scene.iced && !landed) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(230, 250, 255, 0.85)';
      ctx.lineWidth = Math.max(1, s * 0.07);
      ctx.stroke();
    }
    ctx.restore();
    drawEyes(ctx, x, y, s, inv, scene.time, !landed && inv.x < 0.3);

    if (isBlack(inv.midi)) drawAccidental(ctx, inv.flat ? 'flat' : 'sharp', x - s * 1.6, y, s, colour);
    ctx.globalAlpha = 1;

    const above = inv.boss ? y + s * 1.8 : up ? Math.min(ey - s * 1.4, y - s * 1.6) : y - s * 1.7;
    if (landed) pops.push(() => label(ctx, invaderName(inv.midi, inv.flat), x + s * 1.2, above, s, BAD, alpha));
    else if (scene.names || inv.hintUntil > scene.time)
      pops.push(() => label(ctx, invaderName(inv.midi, inv.flat), x, above, s, INK, 1));
  }

  drawCannon(ctx, cannonX, fx.cannonY, s, scene, fx);
  for (const pop of pops) pop();
}

/** The antenna on the end of the stem: a ball, or a badge that says what a special one does. */
function drawAntenna(
  ctx: CanvasRenderingContext2D,
  kind: InvaderKind,
  x: number,
  y: number,
  s: number,
  colour: string,
  time: number,
) {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  ctx.shadowColor = colour;
  if (kind === 'normal') {
    ctx.beginPath();
    ctx.arc(x, y, s * 0.26, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'gold') {
    // A spinning star.
    ctx.shadowBlur = s * 0.8;
    ctx.translate(x, y);
    ctx.rotate(time * 2);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = s * (i % 2 ? 0.22 : 0.55);
      const a = (i / 10) * Math.PI * 2;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'repair') {
    // A plus: a shield back.
    ctx.shadowBlur = s * 0.6;
    const a = s * 0.5;
    const b = s * 0.17;
    ctx.fillRect(x - a, y - b, a * 2, b * 2);
    ctx.fillRect(x - b, y - a, b * 2, a * 2);
  } else {
    // A snowflake.
    ctx.shadowBlur = s * 0.6;
    ctx.lineWidth = Math.max(1.4, s * 0.11);
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI + time * 0.6;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(a) * s * 0.5, y - Math.sin(a) * s * 0.5);
      ctx.lineTo(x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawEyes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  inv: Invader,
  time: number,
  close: boolean,
) {
  const blink = !close && Math.sin(time * 1.7 + inv.id * 2.3) > 0.97;
  for (const ex of [-0.26, 0.14]) {
    const cx = x + ex * s;
    const cy = y - s * 0.02 - ex * s * 0.3;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(cx, cy, s * 0.15, blink ? s * 0.03 : close ? s * 0.1 : s * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    if (blink) continue;
    ctx.fillStyle = '#1B1F3B';
    ctx.beginPath();
    ctx.arc(cx - s * 0.05, cy, s * 0.075, 0, Math.PI * 2);
    ctx.fill();
    if (close) {
      // Narrowed and glaring: a brow slanting in towards the middle.
      ctx.strokeStyle = '#1B1F3B';
      ctx.lineWidth = Math.max(1.2, s * 0.08);
      ctx.lineCap = 'round';
      const inward = ex < 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(cx - inward * s * 0.16, cy - s * 0.2);
      ctx.lineTo(cx + inward * s * 0.12, cy - s * 0.08);
      ctx.stroke();
    }
  }
}

/** A zapped invader: the laser, a flash, a ring and pieces flying off. */
function drawBlast(
  ctx: CanvasRenderingContext2D,
  inv: Invader,
  x: number,
  y: number,
  age: number,
  s: number,
  colour: string,
  cannonX: number,
  cannonY: number,
  calm: boolean,
) {
  const t = Math.min(1, age / AFTERGLOW);
  ctx.save();
  ctx.lineCap = 'round';
  if (age < 0.16) {
    // The laser, from the cannon's nose to the invader.
    const fade = 1 - age / 0.16;
    ctx.strokeStyle = LASER;
    ctx.shadowColor = LASER;
    ctx.shadowBlur = s * 1.2;
    ctx.globalAlpha = fade;
    ctx.lineWidth = s * 0.34 * fade + 1;
    ctx.beginPath();
    ctx.moveTo(cannonX + s * 1.3, cannonY);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = s * 0.1 * fade + 0.5;
    ctx.stroke();
  }
  if (age < 0.1) {
    // A white flash where it was.
    ctx.globalAlpha = 1 - age / 0.1;
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = colour;
    ctx.shadowBlur = s * 2;
    ctx.beginPath();
    ctx.arc(x, y, s * (0.9 + age * 8), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  // A shock ring.
  ctx.globalAlpha = Math.max(0, 1 - t * 1.6);
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(1, s * 0.18 * (1 - t));
  ctx.beginPath();
  ctx.arc(x, y, s * (0.8 + t * (inv.boss ? 6 : 4)), 0, Math.PI * 2);
  ctx.stroke();
  // Pieces of the head flying off and falling.
  const pieces = calm ? 5 : inv.boss || inv.kind !== 'normal' ? 16 : 11;
  ctx.fillStyle = colour;
  ctx.globalAlpha = Math.max(0, 1 - t);
  for (let k = 0; k < pieces; k++) {
    const a = hash(inv.id, k) * Math.PI * 2;
    const speed = s * (3 + hash(inv.id, k + 40) * 6);
    const px = x + Math.cos(a) * speed * t;
    const py = y + Math.sin(a) * speed * t + s * 5 * t * t;
    const size = s * (0.1 + 0.18 * hash(inv.id, k + 80)) * (1 - t * 0.5);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a + t * 8);
    ctx.fillRect(-size, -size * 0.6, size * 2, size * 1.2);
    ctx.restore();
  }
  ctx.restore();
}

/** The player's ship by the base: recoils and flashes when it fires, smokes when it's jammed. */
function drawCannon(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, scene: InvaderScene, fx: InvaderFx) {
  const since = scene.time - fx.firedAt;
  const recoil = since < 0.12 ? (1 - since / 0.12) * s * 0.5 : 0;
  const shake = scene.jammed && !scene.calm ? Math.sin(scene.time * 60) * s * 0.12 : 0;
  const cx = x - recoil;
  const cy = y + shake;
  const body = scene.jammed ? BAD : LASER;
  ctx.save();
  if (since < 0.08) {
    // The muzzle flash.
    ctx.globalAlpha = 1 - since / 0.08;
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = LASER;
    ctx.shadowBlur = s * 1.5;
    ctx.beginPath();
    ctx.arc(cx + s * 1.4, cy, s * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // A dart-shaped ship: body, fins, cockpit.
  ctx.fillStyle = body;
  ctx.shadowColor = body;
  ctx.shadowBlur = s * 0.6;
  ctx.beginPath();
  ctx.moveTo(cx + s * 1.3, cy);
  ctx.lineTo(cx - s * 0.2, cy - s * 0.85);
  ctx.lineTo(cx + s * 0.1, cy - s * 0.25);
  ctx.lineTo(cx - s * 0.55, cy - s * 0.25);
  ctx.lineTo(cx - s * 0.55, cy + s * 0.25);
  ctx.lineTo(cx + s * 0.1, cy + s * 0.25);
  ctx.lineTo(cx - s * 0.2, cy + s * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(27, 31, 59, 0.85)';
  ctx.beginPath();
  ctx.ellipse(cx + s * 0.35, cy, s * 0.32, s * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!scene.jammed) {
    // Exhaust flicker.
    ctx.fillStyle = 'rgba(255, 120, 60, 0.8)';
    const flame = s * (0.25 + 0.15 * Math.sin(scene.time * 40));
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.55, cy - s * 0.16);
    ctx.lineTo(cx - s * 0.55 - flame, cy);
    ctx.lineTo(cx - s * 0.55, cy + s * 0.16);
    ctx.fill();
  } else {
    // Smoke from a jammed cannon.
    ctx.fillStyle = 'rgba(200, 200, 210, 0.35)';
    for (let i = 0; i < 3; i++) {
      const p = (scene.time * 1.5 + i / 3) % 1;
      ctx.beginPath();
      ctx.arc(cx + s * (0.4 - p * 0.6), cy - s * (0.6 + p * 1.6), s * (0.15 + p * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** A little three-pointed crown. */
function drawCrown(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, colour: string) {
  const w = s * 0.75;
  ctx.save();
  ctx.fillStyle = colour;
  ctx.shadowColor = colour;
  ctx.shadowBlur = s * 0.5;
  ctx.beginPath();
  ctx.moveTo(x - w, y + s * 0.4);
  ctx.lineTo(x - w, y - s * 0.35);
  ctx.lineTo(x - w / 2, y + s * 0.05);
  ctx.lineTo(x, y - s * 0.5);
  ctx.lineTo(x + w / 2, y + s * 0.05);
  ctx.lineTo(x + w, y - s * 0.35);
  ctx.lineTo(x + w, y + s * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** A note name in a small rounded bubble. */
function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  s: number,
  colour: string,
  alpha: number,
) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.font = `800 ${Math.max(12, s * 1.05)}px 'Bricolage Grotesque', system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(text).width;
  const pw = tw + s * 0.9;
  const ph = s * 1.5;
  ctx.fillStyle = 'rgba(10, 12, 30, 0.75)';
  ctx.beginPath();
  ctx.roundRect(x - pw / 2, y - ph / 2, pw, ph, ph / 2);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y + 1);
  ctx.restore();
}
