/** Little pictures for Chord Chef: Home and level tiles, the recipe on small keys, and hearts. */
import { useEffect, useRef } from 'react';
import { moodOf, named, type Dish, type Guest, type Order } from '../../music/chef';
import { layoutKeyboard } from '../../music/keyboardLayout';
import { DISH_SIZES, drawBase, drawFront, drawLayer, drawTopping } from './dishes';
import { GUEST_TOP } from './guests';
import { ROLE_COLOURS, oval } from './paint';
import { paintGuest } from './scene';

/** A customer beside the dish they love, drawn once at the size of the tile. */
export function ChefPicture({ guest, dish, order }: { guest: Guest; dish: Dish; order: Order }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const paint = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      if (w === 0 || h === 0) return;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      const c = el.getContext('2d');
      if (!c) return;
      // Everything is placed on a 240 × 128 picture.
      const k = Math.min(w / 240, h / 128) * dpr;
      c.setTransform(k, 0, 0, k, (w * dpr - 240 * k) / 2, (h * dpr - 128 * k) / 2);
      // Night outside, whatever the skin.
      c.save();
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sky = c.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#150E30');
      sky.addColorStop(1, '#5B2A7A');
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h);
      c.restore();
      oval(c, 196, 26, 15, 15, '#FFF0C4');
      oval(c, 191, 23, 3, 3, '#EBD79C');
      oval(c, 201, 31, 4, 4, '#EBD79C');
      const { chord, bass } = order;
      const start = bass ? chord.notes.indexOf(bass) : 0;
      const size = DISH_SIZES[dish];
      const four = chord.notes.length > 3;
      const mood = moodOf(chord);
      c.save();
      c.translate(74, 130);
      // Tall ears and hats need a little more room.
      const g = Math.min(0.78, 122 / GUEST_TOP[guest]);
      c.scale(g, g);
      paintGuest(c, guest, mood === 'happy' ? 1 : 0.2);
      c.restore();
      c.save();
      c.translate(172, 118);
      const s = four ? 0.6 : 0.68;
      c.scale(s, s);
      drawBase(c, dish);
      chord.notes.forEach((_, i) => {
        const n = chord.notes[(start + i) % chord.notes.length]!;
        c.save();
        c.translate(0, -(size.base + size.layer * i));
        drawLayer(c, dish, n.role, n.name);
        c.restore();
      });
      drawFront(c, dish);
      c.translate(0, -(size.base + size.layer * chord.notes.length));
      drawTopping(c, dish, mood);
      c.restore();
    };
    paint();
    // The labels need the web font.
    void document.fonts?.ready.then(paint);
    const ro = new ResizeObserver(paint);
    ro.observe(el);
    return () => ro.disconnect();
  }, [guest, dish, order]);
  return <canvas ref={ref} className="chef-picture" aria-hidden />;
}

const HOME_ORDER = named('C');
/** The tile on Home. */
export function ChefArt() {
  return (
    <span className="art chef-art">
      <ChefPicture guest="vampire" dish="burger" order={HOME_ORDER} />
    </span>
  );
}

/** The order's notes on a small keyboard, in their colours. */
export function RecipeKeys({ order, keys, low }: { order: Order; keys: readonly number[]; low: number }) {
  const all = layoutKeyboard(low, low + 19);
  const inks = new Map(keys.map((k) => [k, order.chord.notes.find((n) => n.pc === k % 12)!]));
  const W = 330;
  const H = 74;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="chef-recipe-keys"
      role="img"
      aria-label={`${order.chord.name} on the keys`}
    >
      {[false, true].map((black) =>
        all
          .filter((k) => k.black === black)
          .map((k) => {
            const note = inks.get(k.midi);
            const x = k.left * W;
            const w = k.width * W;
            const h = black ? H * 0.6 : H - 1;
            return (
              <g key={k.midi}>
                <rect
                  x={x + 0.7}
                  y={-4}
                  width={w - 1.4}
                  height={h + 4}
                  rx={black ? 3 : 5}
                  fill={note ? ROLE_COLOURS[note.role] : black ? '#262B4D' : '#FFFEFA'}
                />
                {note && (
                  <text
                    x={x + w / 2}
                    y={h - 8}
                    textAnchor="middle"
                    fontSize={black ? 11 : 14}
                    fontWeight={800}
                    fill="#fff"
                  >
                    {note.name}
                  </text>
                )}
              </g>
            );
          }),
      )}
    </svg>
  );
}

/** Someone's face, for their review. */
export function GuestFace({ guest, happy }: { guest: Guest; happy: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 132, 132);
    const g = 126 / (GUEST_TOP[guest] - 40);
    c.setTransform(g, 0, 0, g, 66, 130 + 40 * g);
    paintGuest(c, guest, happy ? 1 : -0.6);
  }, [guest, happy]);
  return <canvas ref={ref} width={132} height={132} className="chef-face" aria-hidden />;
}

export function Flame({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <path
        d="M12 1c1 5 7 7 7 13a7 7 0 0 1-14 0c0-3 2-4 2.500-7C9 8 10 9 10.500 10.500 12 8 12.500 5 12 1z"
        fill="#FF5A2A"
      />
      <path d="M12 11c.5 2.500 3.500 3.500 3.500 6a3.500 3.500 0 0 1-7 0c0-2 2.500-3 3.500-6z" fill="#FFD23D" />
    </svg>
  );
}

export function Heart({ on, size = 22 }: { on: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`chef-heart${on ? ' on' : ''}`} aria-hidden>
      <path d="M12 21C5 15.500 2 12 2 8a5.300 5.300 0 0 1 10-2.500A5.300 5.300 0 0 1 22 8c0 4-3 7.500-10 13z" />
    </svg>
  );
}

export function Coin({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <circle cx="12" cy="13" r="10" fill="#D98E12" />
      <circle cx="12" cy="11.500" r="10" fill="#FFC23D" />
      <circle cx="12" cy="11.500" r="6.500" fill="none" stroke="#FFE59A" strokeWidth="2" />
    </svg>
  );
}
