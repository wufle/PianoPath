/**
 * Draws notes on a music staff (treble, bass, or both) onto a canvas. Used as
 * a scrolling strip above the falling notes, and as still pictures in lessons.
 */
import { isBlack, whiteIndex } from '../music/notes';

export type Clef = 'treble' | 'bass' | 'grand';
export type StaffNoteState = 'pending' | 'hit' | 'missed' | 'auto' | 'target';

export interface StaffNote {
  midi: number;
  start: number;
  dur: number;
  state: StaffNoteState;
  /** Colour for a target note (the hand's colour). */
  colour?: string;
  /** Which hand plays it: decides the staff in a grand staff. */
  hand?: 'L' | 'R';
}

export interface StaffColours {
  ink: string;
  muted: string;
  line: string;
  paper: string;
  good: string;
}

export interface StaffOptions {
  clef: Clef;
  notes: readonly StaffNote[];
  /** Beat that sits on the playhead. */
  beat: number;
  barStarts: readonly number[];
  colours: StaffColours;
  /** Draw the playhead line (scrolling strip). */
  playhead: boolean;
}

const C4 = whiteIndex(60);
/** Diatonic steps above middle C (each line or space is one step). */
const stepOf = (midi: number) => whiteIndex(midi) - C4;

const TREBLE_LINES = [2, 4, 6, 8, 10];
const BASS_LINES = [-10, -8, -6, -4, -2];

export function clefFor(hands: readonly string[], low: number): Clef {
  if (hands.includes('L') && hands.includes('R')) return 'grand';
  if (hands.includes('L')) return 'bass';
  return low < 52 ? 'grand' : 'treble';
}

export function drawStaff(canvas: HTMLCanvasElement, o: StaffOptions): void {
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

  // Vertical layout: which steps are visible, and the gap between lines (s).
  // In a grand staff the two staves are pushed apart by GAP steps each, so clefs and ledger lines have room.
  const GAP = o.clef === 'grand' ? 2.5 : 0;
  const span =
    o.clef === 'grand'
      ? { top: 13 + GAP, bottom: -13 - GAP }
      : o.clef === 'treble'
        ? { top: 13, bottom: -5 }
        : { top: 5, bottom: -13 };
  const s = Math.min(h / ((span.top - span.bottom) / 2 + 1), 18);
  const centre = (span.top + span.bottom) / 2;
  const home: 'treble' | 'bass' = o.clef === 'bass' ? 'bass' : 'treble';
  const yOn = (step: number, staff: 'treble' | 'bass') =>
    h / 2 - (step + (staff === 'treble' ? GAP : -GAP) - centre) * (s / 2);
  const lineList: { step: number; staff: 'treble' | 'bass' }[] =
    o.clef === 'grand'
      ? [
          ...TREBLE_LINES.map((l) => ({ step: l, staff: 'treble' as const })),
          ...BASS_LINES.map((l) => ({ step: l, staff: 'bass' as const })),
        ]
      : (o.clef === 'treble' ? TREBLE_LINES : BASS_LINES).map((l) => ({ step: l, staff: home }));
  const lineYs = lineList.map((l) => yOn(l.step, l.staff));
  const clefW = s * 3.6;
  const playX = clefW + s * 2.2;
  const pxPerBeat = s * 3.6;
  const xOf = (beat: number) => playX + (beat - o.beat) * pxPerBeat;

  // Staff lines.
  ctx.strokeStyle = o.colours.line;
  ctx.lineWidth = 1.2;
  for (const y of lineYs) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Bar lines.
  const staffTop = Math.min(...lineYs);
  const staffBottom = Math.max(...lineYs);
  ctx.strokeStyle = o.colours.muted;
  for (const b of o.barStarts) {
    const x = xOf(b) - s * 0.9;
    if (x < clefW || x > w) continue;
    ctx.beginPath();
    ctx.moveTo(x, staffTop);
    ctx.lineTo(x, staffBottom);
    ctx.stroke();
  }

  // Notes.
  for (const n of o.notes) {
    const x = xOf(n.start);
    if (x < clefW - s || x > w + s * 2) continue;
    const step = stepOf(n.midi);
    const staff: 'treble' | 'bass' =
      o.clef === 'grand' ? (n.hand ? (n.hand === 'L' ? 'bass' : 'treble') : step >= 0 ? 'treble' : 'bass') : home;
    const y = yOn(step, staff);
    const colour =
      n.state === 'hit'
        ? o.colours.good
        : n.state === 'missed' || n.state === 'auto'
          ? o.colours.muted
          : n.state === 'target'
            ? (n.colour ?? o.colours.ink)
            : o.colours.ink;
    ctx.strokeStyle = o.colours.ink;
    ctx.globalAlpha = x < playX - s ? Math.max(0.15, 1 - (playX - x) / (s * 4)) : 1;

    // Ledger lines above/below the staff this note belongs to.
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = o.colours.muted;
    const ledgers: number[] = [];
    const inTreble = staff === 'treble';
    if (inTreble) {
      for (let l = 0; l >= step; l -= 2) ledgers.push(l);
      for (let l = 12; l <= step; l += 2) ledgers.push(l);
    } else {
      for (let l = 0; l <= step; l += 2) ledgers.push(l);
      for (let l = -12; l >= step; l -= 2) ledgers.push(l);
    }
    for (const l of ledgers) {
      ctx.beginPath();
      ctx.moveTo(x - s * 0.95, yOn(l, staff));
      ctx.lineTo(x + s * 0.95, yOn(l, staff));
      ctx.stroke();
    }

    // Note head: hollow for half and whole notes.
    const hollow = n.dur >= 2 - 1e-9;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.35);
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.62, s * 0.44, 0, 0, Math.PI * 2);
    if (hollow) {
      ctx.lineWidth = s * 0.17;
      ctx.strokeStyle = colour;
      ctx.stroke();
    } else {
      ctx.fillStyle = colour;
      ctx.fill();
    }
    ctx.restore();

    // Stem (not for whole notes), with flags for short notes.
    if (n.dur < 4 - 1e-9) {
      const middle = inTreble ? 6 : -6;
      const up = step < middle;
      const sx = up ? x + s * 0.56 : x - s * 0.56;
      const ey = up ? y - s * 3.4 : y + s * 3.4;
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(1.3, s * 0.1);
      ctx.beginPath();
      ctx.moveTo(sx, y);
      ctx.lineTo(sx, ey);
      ctx.stroke();
      const flags = n.dur < 0.5 - 1e-9 ? 2 : n.dur < 1 - 1e-9 ? 1 : 0;
      for (let f = 0; f < flags; f++) {
        const fy = ey + (up ? 1 : -1) * f * s * 0.8;
        ctx.beginPath();
        ctx.moveTo(sx, fy);
        ctx.quadraticCurveTo(sx + s * 1.1, fy + (up ? 1 : -1) * s * 0.9, sx + s * 0.6, fy + (up ? 1 : -1) * s * 2);
        ctx.stroke();
      }
    }

    // Dot for dotted notes.
    const dotted = [0.75, 1.5, 3, 6].some((d) => Math.abs(n.dur - d) < 1e-9);
    if (dotted) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(x + s * 1.05, y - (step % 2 === 0 ? s * 0.3 : 0), s * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sharp sign.
    if (isBlack(n.midi)) {
      ctx.fillStyle = colour;
      ctx.font = `${s * 1.8}px 'Noto Music', 'Segoe UI Symbol', 'Apple Symbols', serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♯', x - s * 1.5, y);
    }
    ctx.globalAlpha = 1;
  }

  // Clef panel on the left, covering notes that have scrolled past.
  ctx.fillStyle = o.colours.paper;
  ctx.fillRect(0, 0, clefW, h);
  ctx.strokeStyle = o.colours.line;
  ctx.lineWidth = 1.2;
  for (const y of lineYs) {
    ctx.beginPath();
    ctx.moveTo(s * 0.4, y);
    ctx.lineTo(clefW, y);
    ctx.stroke();
  }
  ctx.fillStyle = o.colours.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const clefFont = (size: number) => `${size}px 'Noto Music', 'Segoe UI Symbol', 'Apple Symbols', serif`;
  if (o.clef !== 'bass') {
    ctx.font = clefFont(s * 6.2);
    ctx.fillText('𝄞', s * 1.9, yOn(2, 'treble') + s * 1.35);
  }
  if (o.clef !== 'treble') {
    ctx.font = clefFont(s * 3.4);
    ctx.fillText('𝄢', s * 1.9, yOn(-4, 'bass') + s * 1.55);
  }
  if (o.clef === 'grand') {
    // Brace line joining the two staves.
    ctx.fillRect(s * 0.4, yOn(10, 'treble'), 2, yOn(-10, 'bass') - yOn(10, 'treble'));
  }

  if (o.playhead) {
    ctx.strokeStyle = 'rgba(255, 194, 61, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(playX, staffTop - s * 1.5);
    ctx.lineTo(playX, staffBottom + s * 1.5);
    ctx.stroke();
  }
}

/** Read the current skin's colours for the staff. */
export function staffColours(): StaffColours {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    ink: v('--ink', '#1b1f3b'),
    muted: v('--muted', '#8a8fa8'),
    line: v('--muted', '#8a8fa8'),
    paper: v('--card', '#ffffff'),
    good: v('--good', '#22b573'),
  };
}
