/** Where Echo Parrot's battles happen: a painted backdrop for each rival, and the lights that move on it. */
import type { RivalId } from '../../music/parrot';

type Ctx = CanvasRenderingContext2D;

/** Colours for the lights and speakers of each place. */
export const NEON: Record<RivalId, { a: string; b: string; floor: string; amp: string }> = {
  crumbs: { a: '255, 170, 70', b: '90, 220, 190', floor: '#1C1A26', amp: '#2A2735' },
  gary: { a: '255, 120, 90', b: '120, 220, 255', floor: '#3A2430', amp: '#4A2F3A' },
  hoot: { a: '70, 230, 255', b: '255, 60, 170', floor: '#12142B', amp: '#1D2042' },
  magda: { a: '255, 205, 70', b: '120, 150, 255', floor: '#1D1622', amp: '#2E2436' },
  valentina: { a: '255, 90, 170', b: '80, 240, 230', floor: '#2A1240', amp: '#3B1A58' },
  mortimer: { a: '140, 255, 120', b: '150, 120, 255', floor: '#10161B', amp: '#1E282C' },
  echo: { a: '255, 60, 70', b: '255, 200, 50', floor: '#170A18', amp: '#2C1226' },
  mirror: { a: '190, 215, 255', b: '190, 215, 255', floor: '#0B1020', amp: '#18203A' },
};

/** Where the floor starts, as a share of the height. */
export const FLOOR = 0.84;

const rand = (i: number) => {
  const x = Math.sin(i * 91.7 + 3.1) * 43758.5453;
  return x - Math.floor(x);
};

function sky(ctx: Ctx, w: number, h: number, ...stops: string[]) {
  const g = ctx.createLinearGradient(0, 0, 0, h * FLOOR);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function glow(ctx: Ctx, x: number, y: number, r: number, rgb: string, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb}, ${a})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function neonText(ctx: Ctx, text: string, x: number, y: number, size: number, rgb: string, tilt = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.font = `800 ${size}px 'Bricolage Grotesque', sans-serif`;
  ctx.textAlign = 'center';
  ctx.shadowColor = `rgb(${rgb})`;
  ctx.shadowBlur = size * 0.7;
  ctx.fillStyle = `rgba(${rgb}, 0.95)`;
  ctx.fillText(text, 0, 0);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

const PAINT: Record<RivalId, (ctx: Ctx, w: number, h: number, f: number) => void> = {
  crumbs(ctx, w, h, f) {
    sky(ctx, w, h, '#1B2036', '#3A3348', '#5C4148');
    // Arches of the bridge, one behind the other.
    const span = Math.max(h * 1.1, w / 4);
    for (const [shift, colour, top] of [
      [span * 0.5, '#2F2B3B', 0.2],
      [0, '#24212F', 0.1],
    ] as const) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.rect(0, 0, w, f);
      for (let x = -span + shift; x < w + span; x += span) {
        ctx.moveTo(x + span * 0.12, f);
        ctx.lineTo(x + span * 0.12, f * (top + 0.42));
        ctx.bezierCurveTo(x + span * 0.2, f * top, x + span * 0.8, f * top, x + span * 0.88, f * (top + 0.42));
        ctx.lineTo(x + span * 0.88, f);
        ctx.closePath();
      }
      ctx.fill('evenodd');
    }
    // Paint on the pillars.
    const tag = (t: string, x: number, y: number, s: number, rgb: string, a: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.font = `800 ${s}px 'Bricolage Grotesque', sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = s * 0.16;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = `rgba(${rgb}, 0.9)`;
      ctx.strokeText(t, 0, 0);
      ctx.fillStyle = 'rgba(20, 16, 30, 0.95)';
      ctx.fillText(t, 0, 0);
      ctx.restore();
    };
    tag('MY BRIDGE', w * 0.5, f * 0.2, h * 0.1, '255, 122, 80', -0.05);
    tag('coo', w * 0.12, f * 0.66, h * 0.09, '90, 220, 190', -0.15);
    tag('BREAD', w * 0.88, f * 0.72, h * 0.08, '255, 205, 70', 0.1);
  },
  gary(ctx, w, h, f) {
    sky(ctx, w, h, '#2B1B4E', '#A03C68', '#FF9358');
    glow(ctx, w * 0.5, f * 0.68, h * 0.7, '255, 220, 130', 0.75);
    ctx.fillStyle = '#FFE3A0';
    ctx.beginPath();
    ctx.arc(w * 0.5, f * 0.7, h * 0.13, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#3B2458';
    ctx.fillRect(0, f * 0.72, w, f);
    ctx.fillStyle = 'rgba(255, 190, 120, 0.4)';
    for (let i = 0; i < 26; i++) {
      const y = f * (0.74 + rand(i) * 0.24);
      const len = w * 0.03 + rand(i + 50) * w * 0.05;
      ctx.fillRect(w * 0.5 + (rand(i + 90) - 0.5) * w * 0.4 - len / 2, y, len, h * 0.006);
    }
    // A big wheel nobody has checked lately.
    ctx.strokeStyle = '#2A1838';
    ctx.lineWidth = h * 0.012;
    const [x, y, r] = [w * 0.16, f * 0.45, h * 0.27];
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.stroke();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.stroke();
      ctx.fillStyle = i === 3 ? '#FF5E5E' : '#2A1838';
      ctx.fillRect(x + Math.cos(a) * r - h * 0.022, y + Math.sin(a) * r, h * 0.044, h * 0.04);
    }
    ctx.beginPath();
    ctx.moveTo(x - r * 0.5, f);
    ctx.lineTo(x, y);
    ctx.lineTo(x + r * 0.5, f);
    ctx.stroke();
    neonText(ctx, 'FISH & CHIPS', w * 0.84, f * 0.3, h * 0.08, '120, 220, 255', 0.03);
    neonText(ctx, '(NO REFUNDS)', w * 0.84, f * 0.4, h * 0.045, '255, 120, 90', 0.03);
  },
  hoot(ctx, w, h, f) {
    sky(ctx, w, h, '#070A20', '#171A4A', '#4A1F6B');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    for (let i = 0; i < 60; i++) ctx.fillRect(rand(i) * w, rand(i + 70) * f * 0.6, 1.4, 1.4);
    glow(ctx, w * 0.78, f * 0.24, h * 0.4, '200, 220, 255', 0.4);
    ctx.fillStyle = '#E9EEFF';
    ctx.beginPath();
    ctx.arc(w * 0.78, f * 0.24, h * 0.09, 0, 7);
    ctx.fill();
    for (const [layer, colour, base] of [
      [0, '#141740', 0.42],
      [1, '#0C0E2A', 0.3],
    ] as const) {
      for (let x = 0, i = layer * 40; x < w; i++) {
        const bw = h * (0.12 + rand(i) * 0.14);
        const bh = f * (base * 0.5 + rand(i + 20) * base);
        ctx.fillStyle = colour;
        ctx.fillRect(x, f - bh, bw + 1, bh);
        for (let k = 0; k < 14; k++) {
          if (rand(i * 31 + k) < 0.55) continue;
          ctx.fillStyle = rand(i * 17 + k) > 0.75 ? 'rgba(70, 230, 255, 0.7)' : 'rgba(255, 200, 110, 0.55)';
          ctx.fillRect(
            x + bw * (0.15 + (k % 3) * 0.28),
            f - bh + h * 0.03 + Math.floor(k / 3) * h * 0.05,
            bw * 0.13,
            h * 0.022,
          );
        }
        x += bw;
      }
    }
    neonText(ctx, 'NIGHT SHIFT', w * 0.5, f * 0.24, h * 0.12, '255, 60, 170');
  },
  magda(ctx, w, h, f) {
    sky(ctx, w, h, '#17111E', '#2B1F33', '#3A2836');
    // Shelves of things that belong to other people.
    for (let row = 0; row < 3; row++) {
      const y = f * (0.36 + row * 0.27);
      ctx.fillStyle = '#4A3040';
      ctx.fillRect(0, y, w, h * 0.018);
      for (let x = h * 0.05, i = row * 60; x < w; i++) {
        const s = h * (0.05 + rand(i) * 0.05);
        const kind = Math.floor(rand(i + 9) * 5);
        ctx.fillStyle = ['#FFC94D', '#8FA3D9', '#D98F5C', '#C9D3E8', '#7CD9C0'][Math.floor(rand(i + 5) * 5)]!;
        ctx.globalAlpha = 0.4 + rand(i + 3) * 0.35;
        ctx.beginPath();
        if (kind === 0) ctx.arc(x + s / 2, y - s / 2, s / 2, 0, 7);
        else if (kind === 1) ctx.rect(x, y - s * 1.3, s * 0.8, s * 1.3);
        else if (kind === 2) {
          // A cup, for winning something. Not by her.
          ctx.moveTo(x, y - s * 1.4);
          ctx.quadraticCurveTo(x + s * 0.1, y - s * 0.5, x + s * 0.4, y - s * 0.45);
          ctx.lineTo(x + s * 0.2, y);
          ctx.lineTo(x + s * 0.8, y);
          ctx.lineTo(x + s * 0.6, y - s * 0.45);
          ctx.quadraticCurveTo(x + s * 0.9, y - s * 0.5, x + s, y - s * 1.4);
        } else if (kind === 3) {
          ctx.rect(x, y - s * 0.7, s * 1.3, s * 0.7);
          ctx.rect(x + s * 0.3, y - s * 0.95, s * 0.7, s * 0.25);
        } else {
          ctx.ellipse(x + s * 0.4, y - s * 0.4, s * 0.32, s * 0.4, 0, 0, 7);
          ctx.rect(x + s * 0.32, y - s * 1.6, s * 0.16, s * 1.2);
        }
        ctx.fill();
        x += s * (1.4 + rand(i + 7));
      }
    }
    ctx.globalAlpha = 1;
    neonText(ctx, 'FINDERS KEEPERS', w * 0.5, f * 0.22, h * 0.1, '255, 205, 70');
  },
  valentina(ctx, w, h, f) {
    sky(ctx, w, h, '#2A0F55', '#B0307F', '#FF8E7A');
    glow(ctx, w * 0.5, f, h * 0.9, '255, 180, 140', 0.5);
    ctx.fillStyle = '#2FD6D0';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, f * 0.99, w * 0.42, h * 0.1, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = h * 0.008;
    for (let i = 0; i < 9; i++) {
      const x = w * (0.2 + rand(i) * 0.6);
      const y = f * (0.93 + rand(i + 20) * 0.09);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + h * 0.05, y - h * 0.012, x + h * 0.1, y);
      ctx.stroke();
    }
    const palm = (x: number, tall: number, lean: number) => {
      ctx.strokeStyle = '#1F0B38';
      ctx.fillStyle = '#1F0B38';
      ctx.lineWidth = h * 0.028;
      const [tx, ty] = [x + lean, f - tall];
      ctx.beginPath();
      ctx.moveTo(x, f);
      ctx.quadraticCurveTo(x + lean * 0.2, f - tall * 0.6, tx, ty);
      ctx.stroke();
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * 1.08 + (i / 6) * Math.PI * 1.16;
        const len = h * 0.24;
        const [ex, ey] = [tx + Math.cos(a) * len, ty + Math.sin(a) * len * 0.55 + len * 0.28];
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx + Math.cos(a) * len * 0.6, ty + Math.sin(a) * len * 0.75, ex, ey);
        ctx.quadraticCurveTo(tx + Math.cos(a) * len * 0.45, ty + Math.sin(a) * len * 0.35, tx, ty);
        ctx.fill();
      }
    };
    palm(w * 0.07, f * 0.68, h * 0.06);
    palm(w * 0.94, f * 0.76, -h * 0.08);
    palm(w * 0.86, f * 0.5, h * 0.05);
    neonText(ctx, 'Valentina’s', w * 0.34, f * 0.26, h * 0.11, '80, 240, 230', -0.06);
  },
  mortimer(ctx, w, h, f) {
    sky(ctx, w, h, '#0A1018', '#16262E', '#2F4A44');
    glow(ctx, w * 0.5, f * 0.32, h * 0.75, '190, 255, 180', 0.35);
    ctx.fillStyle = '#E4F5D2';
    ctx.beginPath();
    ctx.arc(w * 0.5, f * 0.32, h * 0.17, 0, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(140, 170, 130, 0.35)';
    for (const [x, y, r] of [
      [-0.05, -0.04, 0.035],
      [0.06, 0.03, 0.05],
      [-0.03, 0.08, 0.025],
    ] as const) {
      ctx.beginPath();
      ctx.arc(w * 0.5 + x * h, f * 0.32 + y * h, r * h, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = '#0B1216';
    const branch = (x: number, y: number, a: number, len: number, n: number) => {
      const [ex, ey] = [x + Math.cos(a) * len, y + Math.sin(a) * len];
      ctx.lineWidth = Math.max(1, n * h * 0.008);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      if (n > 1)
        for (const d of [-0.55, 0.35]) branch(ex, ey, a + d + (rand(n * 7 + len) - 0.5) * 0.4, len * 0.72, n - 1);
    };
    branch(w * 0.1, f, -1.35, h * 0.24, 6);
    branch(w * 0.93, f, -1.8, h * 0.2, 5);
    const names = ['R.I.P.', 'TOO SLOW', 'WRONG NOTE', 'GARY?', 'OOPS', 'NEXT'];
    for (let i = 0; i < 6; i++) {
      const s = h * (0.13 + rand(i) * 0.05);
      const x = w * (0.17 + i * 0.135);
      ctx.save();
      ctx.translate(x, f);
      ctx.rotate((rand(i + 4) - 0.5) * 0.24);
      ctx.fillStyle = i % 2 ? '#33444A' : '#3E5256';
      ctx.beginPath();
      ctx.moveTo(-s * 0.55, h * 0.04);
      ctx.lineTo(-s * 0.55, -s * 0.8);
      ctx.arc(0, -s * 0.8, s * 0.55, Math.PI, 0);
      ctx.lineTo(s * 0.55, h * 0.04);
      ctx.fill();
      ctx.fillStyle = 'rgba(8, 14, 16, 0.75)';
      ctx.font = `800 ${s * 0.19}px 'Bricolage Grotesque', sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(names[i]!, 0, -s * 0.72);
      ctx.restore();
    }
  },
  echo(ctx, w, h, f) {
    sky(ctx, w, h, '#0B0510', '#2A0A22', '#5A1024');
    // The stands: hundreds of eyes.
    for (let row = 0; row < 7; row++) {
      const y = f * (0.5 + row * 0.075);
      for (let i = 0; i < w / (h * 0.055); i++) {
        const x = i * h * 0.055 + (row % 2) * h * 0.027;
        ctx.fillStyle = `rgba(${14 + row * 5}, 6, ${18 + row * 5}, 1)`;
        ctx.beginPath();
        ctx.arc(x, y + rand(i + row * 99) * h * 0.012, h * 0.03, 0, 7);
        ctx.fill();
        if (rand(i * 3 + row * 41) > 0.45) {
          ctx.fillStyle = 'rgba(255, 210, 120, 0.55)';
          ctx.fillRect(x - h * 0.011, y - h * 0.004, h * 0.006, h * 0.006);
          ctx.fillRect(x + h * 0.007, y - h * 0.004, h * 0.006, h * 0.006);
        }
      }
    }
    ctx.fillStyle = '#12060F';
    ctx.fillRect(w * 0.5 - h * 0.44, f * 0.06, h * 0.88, h * 0.24);
    ctx.strokeStyle = 'rgba(255, 60, 70, 0.8)';
    ctx.lineWidth = h * 0.008;
    ctx.strokeRect(w * 0.5 - h * 0.44, f * 0.06, h * 0.88, h * 0.24);
    neonText(ctx, 'ECHO', w * 0.5, f * 0.06 + h * 0.18, h * 0.17, '255, 60, 70');
  },
  mirror(ctx, w, h, f) {
    sky(ctx, w, h, '#05070F', '#111A33', '#22305A');
    // A mirror in a mirror in a mirror.
    for (let i = 0; i < 9; i++) {
      const k = 0.76 ** i;
      const [mw, mh] = [Math.min(w * 0.92, h * 2.2) * k, f * 0.94 * k];
      const y = f * 0.5 - mh / 2;
      ctx.strokeStyle = `rgba(190, 215, 255, ${0.5 - i * 0.045})`;
      ctx.lineWidth = Math.max(1, h * 0.012 * k);
      ctx.strokeRect(w / 2 - mw / 2, y, mw, mh);
      ctx.fillStyle = 'rgba(150, 190, 255, 0.045)';
      ctx.fillRect(w / 2 - mw / 2, y, mw, mh);
    }
    glow(ctx, w / 2, f / 2, h * 0.3, '230, 240, 255', 0.5);
  },
};

export function paintVenue(ctx: Ctx, id: RivalId, w: number, h: number) {
  const f = h * FLOOR;
  PAINT[id](ctx, w, h, f);
  const { floor, a } = NEON[id];
  const g = ctx.createLinearGradient(0, f, 0, h);
  g.addColorStop(0, floor);
  g.addColorStop(1, '#05040B');
  ctx.fillStyle = g;
  ctx.fillRect(0, f, w, h - f);
  ctx.fillStyle = `rgba(${a}, 0.35)`;
  ctx.fillRect(0, f, w, Math.max(1, h * 0.006));
}

/** The lights over it, moving with the beat. `heat` 0–1 is how well it's going. */
export function drawLights(ctx: Ctx, id: RivalId, w: number, h: number, beat: number, heat: number) {
  const { a, b } = NEON[id];
  const pulse = Math.exp(-(((beat % 1) + 1) % 1) * 3.2);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beams = 2 + Math.round(heat * 4);
  for (let i = 0; i < beams; i++) {
    const x = (w * (i + 0.5)) / beams;
    const swing = Math.sin(beat * 0.39 + i * 1.9) * 0.5;
    const g = ctx.createLinearGradient(0, 0, 0, h * FLOOR);
    const rgb = i % 2 ? b : a;
    g.addColorStop(0, `rgba(${rgb}, ${0.12 + 0.2 * pulse * (0.4 + heat)})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    const fx = x + swing * h * 0.8;
    ctx.beginPath();
    ctx.moveTo(x - h * 0.015, 0);
    ctx.lineTo(x + h * 0.015, 0);
    ctx.lineTo(fx + h * 0.17, h * FLOOR);
    ctx.lineTo(fx - h * 0.17, h * FLOOR);
    ctx.fill();
  }
  glow(ctx, w / 2, h * FLOOR, h * 0.8, a, 0.08 + 0.1 * pulse);
  ctx.restore();
}
