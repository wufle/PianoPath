/** Draws the falling notes for a play-along onto a canvas. */
import type { Engine } from '../music/engine';
import type { KeyLayout } from '../music/keyboardLayout';
import { noteName } from '../music/notes';

export const HAND_COLOURS = { R: '#3E8EF7', L: '#FF8A3D' } as const;
const HIT = '#22B573';
const MISSED = '#6B7590';

/** Seconds of music visible above the keys. */
const VISIBLE_SECONDS = 3.2;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rr);
}

export function drawWaterfall(
  canvas: HTMLCanvasElement,
  engine: Engine,
  keys: readonly KeyLayout[],
  opts: { names: boolean; time: number; chords?: readonly { start: number; name: string }[] },
): void {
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

  const { song } = engine;
  const beat = engine.beat;
  const pxPerBeat = h / (VISIBLE_SECONDS * engine.bps);
  const yOf = (b: number) => h - (b - beat) * pxPerBeat;
  const byMidi = new Map(keys.map((k) => [k.midi, k]));

  // Lanes behind black keys, to help line notes up with keys.
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (const k of keys) if (k.black) ctx.fillRect(k.left * w, 0, k.width * w, h);
  // Octave lines at each C.
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (const k of keys) if (!k.black && k.midi % 12 === 0) ctx.fillRect(k.left * w, 0, 1, h);

  // Bar lines.
  const firstBar = Math.floor((beat - song.pickup) / song.beatsPerBar) * song.beatsPerBar + song.pickup;
  for (let b = firstBar; yOf(b) > 0; b += song.beatsPerBar) {
    if (b < 0 || b > song.length) continue;
    const y = yOf(b);
    if (y > h) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, y, w, 1);
  }

  const waiting = engine.waiting;
  const pulse = 0.5 + 0.5 * Math.sin(opts.time * 6);

  song.notes.forEach((n, i) => {
    const k = byMidi.get(n.midi);
    if (!k) return;
    const yBottom = yOf(n.start);
    const yTop = yOf(n.start + n.dur);
    if (yTop > h || yBottom < 0) return;
    const state = engine.states[i]!;
    const pad = Math.max(1.5, k.width * w * 0.08);
    const x = k.left * w + pad;
    const bw = k.width * w - pad * 2;
    const bh = Math.max(8, yBottom - yTop - 2);

    const practised = engine.practised(n);
    let colour: string = HAND_COLOURS[n.hand];
    if (state === 'hit') colour = HIT;
    else if (state === 'missed') colour = MISSED;

    ctx.globalAlpha = practised || engine.opts.practice === 'none' ? 1 : 0.45;
    // Glow on the note waiting to be played.
    const isTarget = state === 'pending' && practised && waiting && Math.abs(n.start - beat) < 1e-6;
    if (isTarget) {
      ctx.shadowColor = colour;
      ctx.shadowBlur = 12 + pulse * 14;
    }
    ctx.fillStyle = colour;
    roundRect(ctx, x, yBottom - bh, bw, bh, 8);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Soft highlight down the left edge.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, x + 2, yBottom - bh + 2, Math.max(2, bw * 0.22), bh - 4, 4);
    ctx.fill();

    // Labels: finger number in a circle, note name at the bottom.
    const fontSize = Math.min(18, Math.max(10, bw * 0.42));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cx = x + bw / 2;
    if (bh > fontSize * 1.4) {
      if (opts.names) {
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.font = `700 ${fontSize}px Figtree, sans-serif`;
        ctx.fillText(noteName(n.midi), cx, yBottom - fontSize * 0.8);
      }
      if (n.finger && bh > fontSize * 3) {
        const r = fontSize * 0.62;
        const cy = yBottom - bh + r + 4;
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = colour;
        ctx.font = `800 ${fontSize * 0.85}px Figtree, sans-serif`;
        ctx.fillText(String(n.finger), cx, cy + 1);
      }
    }
    ctx.globalAlpha = 1;
  });

  // Chord names at the right edge, where the backing changes chord.
  if (opts.chords) {
    ctx.font = `700 13px Figtree, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const c of opts.chords) {
      const y = yOf(c.start);
      if (y < 12 || y > h - 4) continue;
      const tw = ctx.measureText(c.name).width + 14;
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      roundRect(ctx, w - tw - 8, y - 11, tw, 22, 11);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillText(c.name, w - 15, y);
    }
  }

  // Beat counter: 1 2 3 4, with the current beat lit.
  if (beat >= 0 && beat < song.length && song.beatsPerBar <= 6) {
    const bpb = song.beatsPerBar;
    const current = Math.floor((((beat - song.pickup) % bpb) + bpb) % bpb);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < bpb; i++) {
      const cx = 22 + i * 26;
      const on = i === current;
      ctx.fillStyle = on ? 'rgba(255, 194, 61, 0.95)' : 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(cx, 22, on ? 11 : 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = on ? '#1B1F3B' : 'rgba(255,255,255,0.55)';
      ctx.font = `800 ${on ? 13 : 11}px Figtree, sans-serif`;
      ctx.fillText(String(i + 1), cx, 23);
    }
  }

  // Count-in numbers.
  if (beat < 0 && engine.opts.mode === 'timed') {
    const n = Math.ceil(-beat);
    const frac = -beat - Math.floor(-beat);
    ctx.globalAlpha = 0.3 + 0.7 * frac;
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${Math.min(120, h * 0.35)}px 'Bricolage Grotesque', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), w / 2, h * 0.45);
    ctx.globalAlpha = 1;
  }

  // The line where notes meet the keys.
  ctx.fillStyle = waiting ? `rgba(255, 214, 102, ${0.6 + pulse * 0.4})` : 'rgba(255, 214, 102, 0.75)';
  ctx.fillRect(0, h - 3, w, 3);
}
