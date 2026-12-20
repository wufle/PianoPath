/**
 * Draws Note Invaders onto a canvas: a staff in space, the base on the left
 * beside the clef, and the invaders (real notes, with eyes) marching towards
 * it. Notes sit on their true line or space, so reading them is the game.
 */
import { AFTERGLOW, invaderName, staffFor, type Invader, type InvaderClef } from '../music/invaders';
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

export interface InvaderScene {
  clef: InvaderClef;
  invaders: readonly Invader[];
  time: number;
  shields: number;
  /** Shields at the start. */
  maxShields: number;
  colour: string;
  /** Show every invader's name (for a grown-up helping, or the first level). */
  names: boolean;
  /** The cannon is jammed after a wrong key. */
  jammed: boolean;
}

/** Things that move smoothly between frames (kept by the screen). */
export interface InvaderFx {
  cannonY: number | null;
  /** Game time the base was last hit, for a red flash. */
  hurtAt: number;
  /** Set by the drawing: the smallest gap between invaders, as a fraction of the staff. */
  spacing: number;
}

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
  const baseX = clefW + s * 2.6;
  const startX = baseX + s * 1.6;
  const endX = w - s * 1.8;
  const xOf = (x: number) => startX + x * (endX - startX);
  // Tell the game how close together invaders may march (about four line gaps).
  fx.spacing = Math.min(0.5, (s * 4) / Math.max(1, endX - startX));

  // Staff lines.
  ctx.strokeStyle = LINE;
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

  // The base: a glowing wall, greener with more shields left.
  const hurt = Math.max(0, 1 - (scene.time - fx.hurtAt) / 0.6);
  const wallColour = scene.shields >= scene.maxShields ? GOOD : scene.shields > 1 ? LASER : BAD;
  ctx.save();
  ctx.shadowColor = hurt > 0 ? BAD : wallColour;
  ctx.shadowBlur = s * (0.8 + hurt * 1.5);
  ctx.strokeStyle = hurt > 0 ? BAD : wallColour;
  ctx.globalAlpha = 0.55 + 0.45 * hurt;
  ctx.lineWidth = s * 0.28;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(baseX, staffTop - s * 2);
  ctx.lineTo(baseX, staffBottom + s * 2);
  ctx.stroke();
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
  fx.cannonY = fx.cannonY === null ? aim : fx.cannonY + (aim - fx.cannonY) * 0.18;

  // The boss tune: its notes march in a row, joined by a beam like quavers.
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
  if (boss.length) {
    // A crown over the front of the tune: that's the one to play next.
    const fx0 = xOf(boss[0]!.x) + s * 0.56;
    drawCrown(ctx, fx0, beamY - s * 1.1, s, LASER);
  }

  for (const inv of scene.invaders) {
    const { step, staff, y } = yOfInvader(inv);
    const x = xOf(inv.x);
    const age = scene.time - inv.since;

    if (inv.state === 'zapped') {
      const t = Math.min(1, age / AFTERGLOW);
      // Laser from the cannon.
      if (age < 0.18) {
        ctx.save();
        ctx.strokeStyle = LASER;
        ctx.shadowColor = LASER;
        ctx.shadowBlur = s;
        ctx.globalAlpha = 1 - age / 0.18;
        ctx.lineWidth = s * 0.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(baseX - s * 0.2, y);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.restore();
      }
      // Sparks flying out.
      ctx.fillStyle = scene.colour;
      ctx.globalAlpha = 1 - t;
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2 + inv.id;
        const r = s * (0.6 + t * 3.2);
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, s * 0.22 * (1 - t * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      label(ctx, invaderName(inv.midi, inv.flat), x, y - s * (2.4 + t * 1.5), s, GOOD, 1 - t * 0.7);
      continue;
    }

    const landed = inv.state === 'landed';
    const alpha = landed ? Math.max(0, 1 - age / AFTERGLOW) : 1;
    const colour = landed ? BAD : scene.colour;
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

    // Stem with an antenna ball on the end.
    const middle = staff === 'treble' ? 6 : -6;
    const inBeam = inv.boss && !landed && boss.length > 1;
    const up = inv.boss || step < middle;
    const sx = up ? x + s * 0.56 : x - s * 0.56;
    const ey = inBeam ? beamY : up ? y - s * 3.2 : y + s * 3.2;
    const wobble = Math.sin(scene.time * 6 + inv.id) * s * 0.18;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(1.5, s * 0.12);
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.lineTo(sx, ey);
    ctx.stroke();
    ctx.fillStyle = colour;
    if (!inBeam) {
      ctx.beginPath();
      ctx.arc(sx + wobble, ey + (up ? -s * 0.3 : s * 0.3), s * 0.26, 0, Math.PI * 2);
      ctx.fill();
    }

    // Singing: the head swells for a moment and sound rings spread out.
    const sang = scene.time - inv.sangAt;
    const swell = !landed && sang < 0.3 ? 1 + 0.25 * (1 - sang / 0.3) : 1;
    if (!landed && sang < 0.5) {
      ctx.save();
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(1.2, s * 0.1);
      ctx.globalAlpha = alpha * (1 - sang / 0.5);
      for (const r of [1.1, 1.7]) {
        ctx.beginPath();
        ctx.arc(x, y, s * (r + sang * 2), Math.PI * 0.75, Math.PI * 1.25);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Head, with two eyes looking at the base.
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(swell, swell);
    ctx.rotate(-0.35);
    ctx.shadowColor = colour;
    ctx.shadowBlur = s * 0.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.66, s * 0.47, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const blink = Math.sin(scene.time * 1.7 + inv.id * 2.3) > 0.97;
    for (const ex of [-0.26, 0.14]) {
      const cx = x + ex * s;
      const cy = y - s * 0.02 - ex * s * 0.3;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(cx, cy, s * 0.15, blink ? s * 0.03 : s * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!blink) {
        ctx.fillStyle = '#1B1F3B';
        ctx.beginPath();
        ctx.arc(cx - s * 0.05, cy, s * 0.075, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (isBlack(inv.midi)) drawAccidental(ctx, inv.flat ? 'flat' : 'sharp', x - s * 1.6, y, s, colour);
    ctx.globalAlpha = 1;

    const above = inv.boss ? y + s * 1.8 : up ? Math.min(ey - s * 1.4, y - s * 1.6) : y - s * 1.7;
    if (landed) label(ctx, invaderName(inv.midi, inv.flat), x + s * 1.2, above, s, BAD, alpha);
    else if (scene.names || inv.hintUntil > scene.time)
      label(ctx, invaderName(inv.midi, inv.flat), x, above, s, INK, 1);
  }

  // The cannon, beside the wall, following its target.
  const cy = fx.cannonY + (scene.jammed ? Math.sin(scene.time * 60) * s * 0.12 : 0);
  const cannon = scene.jammed ? BAD : LASER;
  ctx.save();
  ctx.fillStyle = cannon;
  ctx.shadowColor = cannon;
  ctx.shadowBlur = s * 0.5;
  ctx.beginPath();
  ctx.moveTo(baseX - s * 1.5, cy - s * 0.7);
  ctx.lineTo(baseX - s * 0.2, cy);
  ctx.lineTo(baseX - s * 1.5, cy + s * 0.7);
  ctx.quadraticCurveTo(baseX - s * 1.1, cy, baseX - s * 1.5, cy - s * 0.7);
  ctx.fill();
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
