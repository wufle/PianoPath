import { useEffect, useRef } from 'react';
import type { BirdId, OutfitId, RivalId } from '../../music/parrot';
import { fitCanvas } from '../frog/pondArt';
import { BIRD_LOOKS, STANDING, drawBird, rivalLook, type BirdPose } from './birdDraw';
import { drawLights, paintVenue } from './venues';

/** Draw once the canvas has a size, and again whenever it changes. */
function usePicture(paint: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void, moving = false) {
  const ref = useRef<HTMLCanvasElement>(null);
  const paintRef = useRef(paint);
  paintRef.current = paint;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let raf = 0;
    const draw = () => {
      const fit = fitCanvas(canvas);
      if (!fit) return;
      fit.ctx.clearRect(0, 0, fit.w, fit.h);
      paintRef.current(fit.ctx, fit.w, fit.h, performance.now() / 1000);
    };
    if (moving && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const loop = () => {
        draw();
        raf = requestAnimationFrame(loop);
      };
      loop();
      return () => cancelAnimationFrame(raf);
    }
    draw();
    const size = new ResizeObserver(draw);
    size.observe(canvas);
    return () => size.disconnect();
  });
  return ref;
}

/** A rival at home, for its card. Without one it's the Home tile: Echo, dressed up. */
export function RivalArt({ rival, you = 'stray', beaten }: { rival?: RivalId; you?: BirdId; beaten?: boolean }) {
  const id = rival ?? 'echo';
  const ref = usePicture((ctx, w, h) => {
    paintVenue(ctx, id, w, h);
    drawLights(ctx, id, w, h, 0.15, 0.6);
    const stand = (x: number, u: number, flip: boolean, draw: () => void) => {
      ctx.save();
      ctx.translate(x, h * 1.02);
      ctx.scale(flip ? -u : u, u);
      draw();
      ctx.restore();
    };
    const u = h * 0.094;
    const pose: BirdPose = { ...STANDING, beak: 0.8, fear: -0.7, nod: -0.3, lean: 0.06, t: 0.2 };
    stand(w * (rival ? 0.62 : 0.68), u, true, () =>
      drawBird(
        ctx,
        rivalLook(id, you),
        beaten ? { ...pose, beak: 0, bald: 1, fear: 0.7, nod: 0.5, lean: 0 } : pose,
        !rival ? ['shades', 'chain'] : id === 'echo' && !beaten ? ['chain'] : [],
      ),
    );
    if (!rival) stand(w * 0.26, u * 0.86, false, () => drawBird(ctx, BIRD_LOOKS.stray, { ...pose, beak: 0.2 }, []));
  });
  return <canvas ref={ref} className={`art eb-art${rival ? '' : ' game-art'}`} aria-hidden />;
}

/** One bird on its own, dressed. `moving` makes it nod along. */
export function BirdPortrait({
  bird,
  wears = [],
  locked,
  moving,
}: {
  bird: BirdId;
  wears?: readonly (OutfitId | null)[];
  locked?: boolean;
  moving?: boolean;
}) {
  const ref = usePicture((ctx, w, h, t) => {
    const u = Math.min(h / 11.6, w / 8);
    ctx.translate(w * 0.47, h * 0.97);
    ctx.scale(u, u);
    const nod = moving ? Math.abs(Math.sin(t * 4.4)) : 0;
    drawBird(
      ctx,
      BIRD_LOOKS[bird],
      { ...STANDING, t: moving ? t : 0.8, nod: nod * 0.5, squash: moving ? 0.25 - nod * 0.3 : 0, fear: -0.3 },
      wears,
    );
  }, moving);
  return <canvas ref={ref} className={`eb-portrait${locked ? ' locked' : ''}`} aria-hidden />;
}

/** One feather, for the lives and the pile. */
export function Feather({ on = true, size = 26 }: { on?: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`eb-feather${on ? ' on' : ''}`} aria-hidden>
      <path d="M19 3C11 4 5 10 5 18l2 1C9 12 13 7 19 3z" />
      <path d="M19 3c-1 7-5 13-12 16 1-6 5-12 12-16z" opacity="0.7" />
      <path d="M4 21l4-4" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
