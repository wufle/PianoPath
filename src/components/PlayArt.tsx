/**
 * Pictures for the Play tiles on Home (Free play, Jam, Chords), drawn to sit
 * beside the Note Invaders and Echo Parrot pictures.
 */
import { Icon } from './Icon';

const W = 120;
const H = 64;

/** A short keyboard (C to C), with the given white keys pressed in their colours. */
function MiniKeys({ pressed = {} }: { pressed?: Record<number, string> }) {
  const n = 8;
  const kw = 11.5;
  const x0 = (W - n * kw) / 2;
  const y0 = 22;
  const kh = 34;
  const blacks = [0, 1, 3, 4, 5]; // black key after these white keys (C D _ F G A)
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <rect
          key={i}
          x={x0 + i * kw + 0.6}
          y={y0}
          width={kw - 1.2}
          height={kh}
          rx={2.5}
          fill={pressed[i] ?? '#fff'}
          stroke="rgba(27,31,59,0.18)"
          strokeWidth={0.8}
        />
      ))}
      {blacks
        .filter((b) => b < n - 1)
        .map((b) => (
          <rect
            key={`b${b}`}
            x={x0 + (b + 1) * kw - 3.4}
            y={y0}
            width={6.8}
            height={kh * 0.6}
            rx={1.6}
            fill="#1B1F3B"
          />
        ))}
    </g>
  );
}

/** Free play: a keyboard with notes floating up from it. */
export function FreePlayArt() {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="art play-art" aria-hidden>
      <MiniKeys pressed={{ 2: 'var(--unit)', 5: 'var(--unit)' }} />
      <g fill="currentColor" opacity={0.75}>
        <circle cx={40} cy={16} r={3.4} />
        <rect x={42.6} y={5} width={1.6} height={11} rx={0.8} />
        <circle cx={76} cy={13} r={3.4} />
        <rect x={78.6} y={2} width={1.6} height={11} rx={0.8} />
      </g>
    </svg>
  );
}

/** Chords: three keys pressed together, in the chord finder's root / third / fifth colours. */
export function ChordsArt() {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="art play-art" aria-hidden>
      <MiniKeys pressed={{ 0: '#f2b544', 2: '#3fae9a', 4: '#9283e6' }} />
      <text x={W / 2} y={15} textAnchor="middle" className="play-art-label">
        C
      </text>
    </svg>
  );
}

/** Jam: the band's instruments. */
export function JamArt() {
  return (
    <span className="art play-art jam-art" aria-hidden>
      <Icon name="guitar" size={38} />
      <Icon name="drum" size={38} />
      <Icon name="trumpet" size={38} />
    </span>
  );
}
