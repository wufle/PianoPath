import { useMemo } from 'react';

const COLOURS = ['#FFD166', '#3D9BE9', '#F2884B', '#3CC37E', '#EF5B9C', '#9B7BF2'];

/** A burst of falling confetti, pure CSS. */
export function Confetti({ count = 70 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.6,
        duration: 1.8 + Math.random() * 1.6,
        colour: COLOURS[i % COLOURS.length]!,
        size: 6 + Math.random() * 8,
        spin: Math.random() * 720 - 360,
        drift: Math.random() * 120 - 60,
      })),
    [count],
  );
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          style={
            {
              left: `${p.left}%`,
              width: p.size,
              height: p.size * 0.5,
              background: p.colour,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
              '--spin': `${p.spin}deg`,
              '--drift': `${p.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
