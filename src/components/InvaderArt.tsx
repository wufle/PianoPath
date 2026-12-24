import { isEndless, type InvaderLevel } from '../music/invaders';
import { whiteIndex } from '../music/notes';

/** Stars in the picture: the same for every level. */
const STARS = Array.from({ length: 22 }, (_, i) => ({
  x: (i * 53 + 11) % 120,
  y: (i * 37 + 5) % 64,
  r: i % 4 === 0 ? 0.9 : 0.5,
}));

/** A little picture for a level: a few of its notes marching along a staff in space, with eyes. */
export function InvaderArt({ level }: { level: Pick<InvaderLevel, 'notes' | 'clef'> & Partial<Pick<InvaderLevel, 'waves'>> }) {
  const notes = level.notes;
  // Spread picks over the level's range, always the same for the same level.
  const picks = [0.1, 0.85, 0.4, 0.65].map((f) => notes[Math.round(f * (notes.length - 1))]!);
  const bottom = level.clef === 'bass' ? -10 : level.clef === 'grand' ? -4 : 2;
  const yOf = (midi: number) => {
    const step = whiteIndex(midi) - whiteIndex(60);
    return Math.max(8, Math.min(58, 48 - (step - bottom) * 4));
  };
  const endless = level.waves !== undefined && isEndless({ waves: level.waves });
  return (
    <svg viewBox="0 0 120 64" className="invader-svg" aria-hidden>
      <rect width="120" height="64" className="art-sky" />
      {STARS.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={0.6} />
      ))}
      {[0, 1, 2, 3, 4].map((l) => (
        <line key={l} x1="4" x2="116" y1={48 - l * 8} y2={48 - l * 8} className="art-line" />
      ))}
      <rect x="17" y="12" width="2.6" height="40" rx="1.3" className="art-wall" />
      <path d="M4 28.5 L15 32 L4 35.5 L6.5 32 Z" className="art-cannon" />
      <line x1="15" y1="32" x2="34" y2={yOf(picks[0]!)} className="art-laser" />
      {picks.map((m, i) => {
        const x = 36 + i * 21;
        const y = yOf(m);
        const up = y > 30;
        const sx = up ? x + 4.5 : x - 4.5;
        return (
          <g key={i} opacity={endless ? 1 - i * 0.12 : 1}>
            <line x1={sx} x2={sx} y1={y} y2={up ? y - 22 : y + 22} className="art-stem" />
            <circle cx={sx} cy={up ? y - 24 : y + 24} r="2.2" className="art-head" />
            <ellipse cx={x} cy={y} rx="5.6" ry="4" transform={`rotate(-20 ${x} ${y})`} className="art-head" />
            <circle cx={x - 2} cy={y} r="1.3" fill="#fff" />
            <circle cx={x + 1.4} cy={y - 1} r="1.3" fill="#fff" />
          </g>
        );
      })}
      {i0Burst(36, yOf(picks[0]!))}
    </svg>
  );
}

/** A little burst on the front invader, where the laser hits. */
function i0Burst(x: number, y: number) {
  return (
    <g className="art-burst">
      {[0, 1, 2, 3, 4, 5].map((k) => {
        const a = (k / 6) * Math.PI * 2 + 0.3;
        return (
          <line key={k} x1={x + Math.cos(a) * 7} y1={y + Math.sin(a) * 6} x2={x + Math.cos(a) * 10} y2={y + Math.sin(a) * 8.5} />
        );
      })}
    </g>
  );
}
