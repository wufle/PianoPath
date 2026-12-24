import { useEffect, useRef } from 'react';
import { drawGhost, type GhostMood, type GhostPose } from './ghost';

interface Props {
  size: number;
  mood?: GhostMood;
  hat?: GhostPose['hat'];
  tint?: string;
  /** Only a shape, for one you haven't got the file on yet. */
  hidden?: boolean;
  /** Bob about. */
  alive?: boolean;
  look?: number;
  eyes?: GhostPose['eyes'];
  horns?: boolean;
}

/** One of the game's ghosts as a picture, for menus and messages. */
export function GhostPic({ size, mood = 'happy', hat, tint = '#8FE3C8', hidden, alive, look, eyes, horns }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(size * dpr);
    const still = !alive || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const draw = (now: number) => {
      const t = still ? 0.6 : now / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      drawGhost(ctx, {
        x: size * 0.5,
        y: size * 0.58 + (still ? 0 : Math.sin(t * 2) * size * 0.025),
        r: size * 0.25,
        t,
        mood,
        hat,
        tint,
        look,
        eyes,
        horns,
      });
      if (!still) raf = requestAnimationFrame(draw);
    };
    draw(performance.now());
    return () => cancelAnimationFrame(raf);
  }, [size, mood, hat, tint, alive, look, eyes, horns]);
  return (
    <canvas
      ref={ref}
      className={`ghost-pic${hidden ? ' unknown' : ''}`}
      style={{ width: size, height: size }}
      aria-hidden
    />
  );
}
