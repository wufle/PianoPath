import type { InvaderLevel } from '../music/invaders';
import { whiteIndex } from '../music/notes';

/** A little picture for a level: a few of its notes marching along a staff, with eyes. */
export function InvaderArt({ level }: { level: Pick<InvaderLevel, 'notes' | 'clef'> }) {
  const notes = level.notes;
  // Spread picks over the level's range, always the same for the same level.
  const picks = [0.1, 0.85, 0.4, 0.65].map((f) => notes[Math.round(f * (notes.length - 1))]!);
  const bottom = level.clef === 'bass' ? -10 : level.clef === 'grand' ? -4 : 2;
  const yOf = (midi: number) => {
    const step = whiteIndex(midi) - whiteIndex(60);
    return Math.max(8, Math.min(58, 48 - (step - bottom) * 4));
  };
  return (
    <svg viewBox="0 0 120 64" className="invader-svg" aria-hidden>
      {[0, 1, 2, 3, 4].map((l) => (
        <line key={l} x1="4" x2="116" y1={48 - l * 8} y2={48 - l * 8} className="art-line" />
      ))}
      <rect x="16" y="12" width="3" height="40" rx="1.5" className="art-wall" />
      <path d="M5 28 L14 32 L5 36 Q8 32 5 28z" className="art-cannon" />
      {picks.map((m, i) => {
        const x = 36 + i * 21;
        const y = yOf(m);
        const up = y > 30;
        return (
          <g key={i}>
            <line
              x1={up ? x + 4.5 : x - 4.5}
              x2={up ? x + 4.5 : x - 4.5}
              y1={y}
              y2={up ? y - 22 : y + 22}
              className="art-stem"
            />
            <circle cx={up ? x + 4.5 : x - 4.5} cy={up ? y - 24 : y + 24} r="2.2" className="art-head" />
            <ellipse cx={x} cy={y} rx="5.6" ry="4" transform={`rotate(-20 ${x} ${y})`} className="art-head" />
            <circle cx={x - 2} cy={y} r="1.3" fill="#fff" />
            <circle cx={x + 1.4} cy={y - 1} r="1.3" fill="#fff" />
          </g>
        );
      })}
    </svg>
  );
}
