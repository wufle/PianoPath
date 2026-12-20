import { formatChord, type ChordId } from '../../music/chordfinder/chordName';
import { harmonicFunction, romanNumeral, type HarmonicFunction } from '../../music/chordfinder/harmony';
import type { MusicalKey } from '../../music/chordfinder/key';

const W = 1120;
const H = 330;
const LANES: [HarmonicFunction, string, string, string, number][] = [
  ['tension', 'Tension', 'dominant', 'var(--seventh)', 60],
  ['away', 'Away', 'subdominant', 'var(--third)', 165],
  ['home', 'Home', 'tonic', 'var(--root)', 270],
];
const PLAIN_LANES: Record<HarmonicFunction, string> = {
  tension: 'wants to resolve',
  away: 'moving away',
  home: 'settled',
};
const LANE_Y = Object.fromEntries(LANES.map((l) => [l[0], l[4]])) as Record<HarmonicFunction, number>;
const LANE_COLOUR = Object.fromEntries(LANES.map((l) => [l[0], l[3]])) as Record<HarmonicFunction, string>;

interface ContourProps {
  chords: readonly ChordId[];
  musicalKey: MusicalKey;
  /** Chord being played back, highlighted. */
  step: number | null;
  /** The top suggestion after the last chord, drawn as a dashed continuation. */
  next: ChordId | null;
  /** Beginner mode: no Roman numerals or theory subtitles. */
  simple?: boolean;
}

/** The progression as a line across home, away and tension. */
export function Contour({ chords, musicalKey, step, next, simple }: ContourProps) {
  const left = 230;
  const right = W - 60;
  const slots = chords.length + (next ? 1 : 0);
  const spacing = Math.min(220, (right - left) / Math.max(1, slots - 1 || 1));
  const compact = spacing < 110;
  const pts = chords.map((c, i) => {
    const fn = harmonicFunction(musicalKey, c);
    return { x: left + i * spacing, y: LANE_Y[fn], fn, c };
  });
  const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const mx = (a.x + b.x) / 2;
    return `C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
  };
  const path = pts.length
    ? `M${pts[0]!.x} ${pts[0]!.y} ` +
      pts
        .slice(1)
        .map((p, i) => curve(pts[i]!, p))
        .join(' ')
    : '';
  const last = pts.at(-1);
  const nextPt = next && last ? { x: last.x + spacing, y: LANE_Y[harmonicFunction(musicalKey, next)] } : null;

  return (
    <svg className="contour" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Progression contour">
      {LANES.map(([fn, name, sub, colour, y]) => (
        <g key={fn}>
          <line x1={150} x2={W} y1={y} y2={y} stroke="var(--line)" strokeDasharray="2 6" />
          <text x={0} y={y - 2} fontSize={17} fontWeight={700} fill={`color-mix(in srgb, ${colour} 65%, var(--ink))`}>
            {name}
          </text>
          <text x={0} y={y + 20} fontSize={13} fill="var(--muted)">
            {simple ? PLAIN_LANES[fn] : sub}
          </text>
        </g>
      ))}
      {path && <path d={path} fill="none" stroke="var(--ink)" strokeWidth={2.5} strokeLinecap="round" opacity={0.85} />}
      {last && nextPt && next && (
        <g>
          <path
            d={`M${last.x} ${last.y} ${curve(last, nextPt)}`}
            fill="none"
            stroke="var(--muted)"
            strokeWidth={2.5}
            strokeDasharray="3 8"
            strokeLinecap="round"
          />
          <circle
            cx={nextPt.x}
            cy={nextPt.y}
            r={9}
            fill="none"
            stroke="var(--muted)"
            strokeWidth={2}
            strokeDasharray="3 4"
          />
          <text
            x={nextPt.x}
            y={nextPt.y + (nextPt.y < 100 ? 34 : -22)}
            textAnchor="middle"
            fontSize={13}
            fill="var(--muted)"
          >
            then {simple ? formatChord(next, musicalKey).text : romanNumeral(musicalKey, next)}?
          </text>
        </g>
      )}
      {pts.map((p, i) => {
        const name = formatChord(p.c, musicalKey);
        const colour = LANE_COLOUR[p.fn];
        const above = p.y >= 100;
        const ty = above ? p.y - (compact ? 40 : 62) : p.y + (compact ? 48 : 66);
        const playing = step === i;
        return (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={compact ? 20 : 30} fill={colour} opacity={playing ? 0.35 : 0.16} />
            <circle cx={p.x} cy={p.y} r={compact ? 8 : 12} fill={colour} />
            {playing && <circle cx={p.x} cy={p.y} r={compact ? 14 : 20} fill="none" stroke={colour} strokeWidth={2} />}
            <text
              x={p.x}
              y={ty}
              textAnchor="middle"
              fontSize={compact ? 18 : 30}
              fontWeight={300}
              fill="var(--ink)"
              letterSpacing={-1}
            >
              <tspan>{name.root}</tspan>
              {name.quality && <tspan fontSize={compact ? 15 : 24}>{name.quality}</tspan>}
              {name.ext && (
                <tspan fontSize={compact ? 10 : 15} dy={compact ? -7 : -12}>
                  {name.ext}
                </tspan>
              )}
            </text>
            {!compact && !simple && (
              <text x={p.x} y={ty + (above ? -38 : 24)} textAnchor="middle" fontSize={14} fill="var(--muted)">
                {romanNumeral(musicalKey, p.c)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
