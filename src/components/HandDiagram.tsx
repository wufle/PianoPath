import { HAND_COLOURS } from './waterfall';

/**
 * Fingers 2–5 as rounded bars that reach well down into the palm, so the hand
 * reads as one connected shape: centre x, top y, and a slight fan-out tilt.
 */
const FINGERS = [
  { n: 2, cx: 44, top: 8, tilt: -5 },
  { n: 3, cx: 68, top: 0, tilt: 0 },
  { n: 4, cx: 92, top: 8, tilt: 5 },
  { n: 5, cx: 116, top: 28, tilt: 11 },
];
/** The thumb grows from the lower left of the palm and points up and out. */
const THUMB = { pivotX: 42, pivotY: 132, length: 62, angle: -52 };
const W = 22;
/** Palm: square-ish top so the fingers join it, round bottom. */
const PALM = 'M44 72 H114 Q128 72 128 88 V132 Q128 168 92 168 H66 Q30 168 30 132 V88 Q30 72 44 72 Z';

function Num({
  x,
  y,
  n,
  colour,
  mirrored,
  tilt,
}: {
  x: number;
  y: number;
  n: number;
  colour: string;
  mirrored: boolean;
  /** The finger's rotation, undone so the number stays upright. */
  tilt: number;
}) {
  return (
    <>
      <circle cx={x} cy={y} r={9.5} fill="white" />
      <text
        x={x}
        y={y + 0.5}
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily="Bricolage Grotesque, sans-serif"
        fontWeight="800"
        fontSize="13"
        fill={colour}
        // Undo the finger's tilt and the mirroring, so numbers sit upright and read the right way round.
        transform={`rotate(${-tilt} ${x} ${y})${mirrored ? ` translate(${2 * x},0) scale(-1,1)` : ''}`}
      >
        {n}
      </text>
    </>
  );
}

function Hand({ side, colour }: { side: 'L' | 'R'; colour: string }) {
  const mirrored = side === 'L';
  // Drawn as a right hand, palm down (thumb on the left); the left hand is mirrored.
  return (
    <g transform={mirrored ? 'translate(158,0) scale(-1,1)' : undefined}>
      {/* Fingers first, so the palm covers where they join. */}
      {FINGERS.map((f) => (
        <g key={f.n} transform={`rotate(${f.tilt} ${f.cx} 100)`}>
          <rect x={f.cx - W / 2} y={f.top} width={W} height={110 - f.top} rx={W / 2} fill={colour} />
        </g>
      ))}
      <g transform={`rotate(${THUMB.angle} ${THUMB.pivotX} ${THUMB.pivotY})`}>
        <rect
          x={THUMB.pivotX - W / 2}
          y={THUMB.pivotY - THUMB.length}
          width={W}
          height={THUMB.length + 14}
          rx={W / 2}
          fill={colour}
        />
      </g>
      <path d={PALM} fill={colour} />
      {/* Soft knuckle line so the fingers read as part of the hand. */}
      <path
        d="M40 86 Q79 78 120 86"
        stroke="white"
        strokeOpacity={0.18}
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
      />

      {/* Finger numbers on the tips. */}
      {FINGERS.map((f) => (
        <g key={f.n} transform={`rotate(${f.tilt} ${f.cx} 100)`}>
          <Num x={f.cx} y={f.top + 12} n={f.n} colour={colour} mirrored={mirrored} tilt={f.tilt} />
        </g>
      ))}
      <g transform={`rotate(${THUMB.angle} ${THUMB.pivotX} ${THUMB.pivotY})`}>
        <Num
          x={THUMB.pivotX}
          y={THUMB.pivotY - THUMB.length + 12}
          n={1}
          colour={colour}
          mirrored={mirrored}
          tilt={THUMB.angle}
        />
      </g>
    </g>
  );
}

/** Both hands, palms down, with finger numbers. */
export function HandDiagram() {
  return (
    <div className="hands">
      <figure>
        <svg viewBox="-24 -6 206 182" width="190" height="168" role="img" aria-label="Left hand finger numbers">
          <Hand side="L" colour={HAND_COLOURS.L} />
        </svg>
        <figcaption>Left hand</figcaption>
      </figure>
      <figure>
        <svg viewBox="-24 -6 206 182" width="190" height="168" role="img" aria-label="Right hand finger numbers">
          <Hand side="R" colour={HAND_COLOURS.R} />
        </svg>
        <figcaption>Right hand</figcaption>
      </figure>
    </div>
  );
}
