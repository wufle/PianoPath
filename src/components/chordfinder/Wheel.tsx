import { Note } from '@tonaljs/tonal';
import type { ChordId } from '../../music/chordfinder/chordName';
import { chordQuality } from '../../music/chordfinder/harmony';
import type { MusicalKey } from '../../music/chordfinder/key';
import { pitchClass } from '../../music/notes';

const MAJORS = ['C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'D♭', 'A♭', 'E♭', 'B♭', 'F'];
const MINORS = ['Am', 'Em', 'Bm', 'F♯m', 'C♯m', 'G♯m', 'E♭m', 'B♭m', 'Fm', 'Cm', 'Gm', 'Dm'];

export type CellState = 'home' | 'strong' | 'near' | 'target' | 'current';

interface WheelProps {
  musicalKey: MusicalKey;
  /** Highlight per cell, keyed by "<pc>:major" or "<pc>:minor". */
  states: ReadonlyMap<string, CellState>;
  centre: [string, string];
  size: number;
  onPick?: (id: ChordId) => void;
}

export function cellKey(id: ChordId): string | null {
  const q = chordQuality(id.type);
  if (q === 'major') return `${pitchClass(id.rootPc)}:major`;
  if (q === 'minor') return `${pitchClass(id.rootPc)}:minor`;
  return null;
}

const STEP = (Math.PI * 2) / 12;
const GAP = 0.012;

function arc(r1: number, r2: number, a0: number, a1: number): string {
  const p = (r: number, a: number) => [r * Math.sin(a), -r * Math.cos(a)] as const;
  const [x0, y0] = p(r2, a0);
  const [x1, y1] = p(r2, a1);
  const [x2, y2] = p(r1, a1);
  const [x3, y3] = p(r1, a0);
  return `M${x0} ${y0}A${r2} ${r2} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r1} ${r1} 0 0 0 ${x3} ${y3}Z`;
}

// Every cell has its own outline so the two rings show up in every skin.
const CELL = 'var(--cf-cell)';
const OUTLINE = 'var(--cf-cell-line)';
/** Dark text on the bright chord-tone fills (gold, pink), the same in every skin. */
const ON_COLOUR = '#1B1F3B';

const STYLE: Record<CellState | 'none', { fill: string; stroke: string; text: string; weight: number }> = {
  none: { fill: CELL, stroke: OUTLINE, text: 'var(--ink-2)', weight: 500 },
  home: { fill: 'var(--root)', stroke: 'var(--root)', text: ON_COLOUR, weight: 700 },
  strong: {
    fill: `color-mix(in srgb, var(--ink) 12%, ${CELL})`,
    stroke: 'var(--ink)',
    text: 'var(--ink)',
    weight: 700,
  },
  near: {
    fill: `color-mix(in srgb, var(--third) 28%, ${CELL})`,
    stroke: 'var(--third)',
    text: 'var(--ink)',
    weight: 600,
  },
  target: { fill: 'var(--seventh)', stroke: 'var(--seventh)', text: ON_COLOUR, weight: 700 },
  current: {
    fill: `color-mix(in srgb, var(--root) 30%, ${CELL})`,
    stroke: 'var(--root)',
    text: 'var(--ink)',
    weight: 700,
  },
};

/** Circle of fifths, rotated so the key (or its relative major) sits at the top. */
export function Wheel({ musicalKey, states, centre, size, onPick }: WheelProps) {
  const tonic = Note.chroma(musicalKey.tonic) ?? 0;
  const topMajorPc = musicalKey.mode === 'major' ? tonic : pitchClass(tonic + 3);
  const rotation = (topMajorPc * 7) % 12; // index of the top cell in fifths order

  const cells = [];
  for (let slot = 0; slot < 12; slot++) {
    const i = (slot + rotation) % 12;
    const a0 = slot * STEP - STEP / 2 + GAP;
    const a1 = slot * STEP + STEP / 2 - GAP;
    const mid = slot * STEP;
    const majorPc = (i * 7) % 12;
    const minorPc = pitchClass(majorPc + 9);
    for (const ring of ['major', 'minor'] as const) {
      const pc = ring === 'major' ? majorPc : minorPc;
      const label = ring === 'major' ? MAJORS[i]! : MINORS[i]!;
      const [r1, r2] = ring === 'major' ? [128, 196] : [76, 124];
      const state = states.get(`${pc}:${ring}`) ?? 'none';
      const st = STYLE[state];
      const rr = (r1 + r2) / 2;
      cells.push(
        <g
          key={`${ring}${i}`}
          className={onPick ? 'cell clickable' : 'cell'}
          onClick={onPick ? () => onPick({ rootPc: pc, type: ring === 'major' ? 'M' : 'm' }) : undefined}
        >
          <title>{label}</title>
          <path d={arc(r1, r2, a0, a1)} fill={st.fill} stroke={st.stroke} strokeWidth={state === 'none' ? 1.5 : 2.5} />
          <text
            x={rr * Math.sin(mid)}
            y={-rr * Math.cos(mid) + (ring === 'major' ? 7 : 5)}
            textAnchor="middle"
            fontSize={ring === 'major' ? 20 : 15}
            fontWeight={st.weight}
            fill={st.text}
          >
            {label}
          </text>
        </g>,
      );
    }
  }

  return (
    <svg
      className="wheel"
      width={size}
      height={size}
      viewBox="-200 -200 400 400"
      role="img"
      aria-label="Circle of fifths"
    >
      {cells}
      <text x={0} y={-6} textAnchor="middle" fontSize={15} fill="var(--muted)">
        {centre[0]}
      </text>
      <text x={0} y={18} textAnchor="middle" fontSize={22} fontWeight={600} fill="var(--ink)">
        {centre[1]}
      </text>
    </svg>
  );
}
