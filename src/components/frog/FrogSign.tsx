import { hopWords, type FrogUnit, type Hop } from '../../music/frog';
import { isBlack, whiteIndex } from '../../music/notes';
import { Icon } from '../Icon';

interface Props {
  /** One hop, or the whole golden run. */
  hops: Hop[];
  /** Which one to play now. */
  index: number;
  unit: FrogUnit;
  clef: 'treble' | 'bass';
  /** Say in words what the staff or the ear is asking (after a splash). */
  help: boolean;
  onListen: () => void;
}

/** The wooden sign that says where to hop: in words, on a staff, or by ear. */
export function FrogSign({ hops, index, unit, clef, help, onListen }: Props) {
  const hop = hops[index];
  if (!hop) return null;
  const words = hopWords(hop, unit);
  const golden = hop.golden;
  return (
    <div
      className={`frog-sign${golden ? ' golden' : ''}`}
      role="status"
      aria-label={hop.cue === 'words' || help ? words : undefined}
    >
      {golden && <span className="frog-sign-tag">Golden run</span>}
      {hop.cue === 'words' &&
        (golden ? (
          <div className="frog-chips">
            {hops.map((h, i) => (
              <span key={i} className={`frog-chip${i < index ? ' done' : i === index ? ' now' : ''}`}>
                {i < index ? <Icon name="check" size={18} /> : <HopArrow up={h.up} size={18} />}
                {hopWords(h, unit).replace(/ (up|down)$/, '')}
              </span>
            ))}
          </div>
        ) : (
          <div className="frog-words" key={`${hop.from}-${hop.to}`}>
            <HopPicture hop={hop} unit={unit} />
            <strong>{words}</strong>
            <HopArrow up={hop.up} size={30} />
          </div>
        ))}
      {hop.cue === 'staff' && <StaffHops hops={hops} index={index} clef={clef} />}
      {hop.cue === 'ear' && (
        <button className="frog-listen" onClick={onListen}>
          <Icon name="ear" size={30} />
          <span>Hear it again</span>
        </button>
      )}
      {help && hop.cue !== 'words' && <strong className="frog-sign-help">{words}</strong>}
    </div>
  );
}

function HopArrow({ up, size }: { up: boolean; size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`hop-arrow ${up ? 'up' : 'down'}`} aria-hidden>
      {/* Up the piano is to the right, down is to the left. */}
      <path
        d={up ? 'M4 18 Q8 5 18 9 M18 9 l-6.5 -2.5 M18 9 l-3 6' : 'M20 8 Q14 3 6 15 M6 15 l0.5 -7 M6 15 l6.5 -2.5'}
      />
    </svg>
  );
}

/** The hop on a tiny row of pads, for players who can't read the words yet. */
function HopPicture({ hop, unit }: { hop: Hop; unit: FrogUnit }) {
  const n = unit === 'half' ? hop.size + 1 : hop.size;
  const w = 15;
  const total = n * w + 6;
  const x = (i: number) => 3 + w / 2 + (hop.up ? i : n - 1 - i) * w;
  return (
    <svg viewBox={`0 0 ${total} 34`} height={34} className="hop-picture" aria-hidden>
      <path d={`M${x(0)} 22 Q${(x(0) + x(n - 1)) / 2} ${n > 3 ? -8 : 0} ${x(n - 1)} 21`} className="hop-arc" />
      {Array.from({ length: n }, (_, i) => (
        <ellipse
          key={i}
          cx={x(i)}
          cy={27}
          rx={6}
          ry={3.8}
          className={i === 0 ? 'pad-from' : i === n - 1 ? 'pad-to' : 'pad-over'}
        />
      ))}
    </svg>
  );
}

const C4 = whiteIndex(60);

/** The frog's note and the next one (or the whole run) on a staff. Read the distance, not the names. */
function StaffHops({ hops, index, clef }: { hops: Hop[]; index: number; clef: 'treble' | 'bass' }) {
  const notes = [hops[0]!.from, ...hops.map((h) => h.to)];
  const bottom = clef === 'treble' ? 2 : -10;
  const gap = 11;
  const y = (step: number) => 72 - (step - bottom) * (gap / 2);
  const dx = notes.length > 2 ? 40 : 58;
  const width = 58 + dx * notes.length;
  return (
    <svg viewBox={`0 -8 ${width} 108`} className="frog-staff" style={{ aspectRatio: `${width} / 108` }} aria-hidden>
      {[0, 1, 2, 3, 4].map((l) => (
        <line key={l} x1={4} x2={width - 4} y1={y(bottom + l * 2)} y2={y(bottom + l * 2)} className="staff-line" />
      ))}
      <text x={24} y={clef === 'treble' ? y(4) + 15 : y(-4) + 17} className={`staff-clef ${clef}`} textAnchor="middle">
        {clef === 'treble' ? '𝄞' : '𝄢'}
      </text>
      {notes.map((m, i) => {
        const step = whiteIndex(m) - C4;
        const cx = 50 + dx * (i + 0.5);
        const cy = y(step);
        const up = step < bottom + 4;
        const ledgers: number[] = [];
        for (let l = bottom - 2; l >= step; l -= 2) ledgers.push(l);
        for (let l = bottom + 10; l <= step; l += 2) ledgers.push(l);
        const state = i < index ? 'done' : i === index ? 'from' : i === index + 1 ? 'to' : 'later';
        return (
          <g key={i} className={`staff-note ${state}`}>
            {ledgers.map((l) => (
              <line key={l} x1={cx - 12} x2={cx + 12} y1={y(l)} y2={y(l)} className="staff-line" />
            ))}
            <line
              x1={up ? cx + 6 : cx - 6}
              x2={up ? cx + 6 : cx - 6}
              y1={cy}
              y2={cy + (up ? -32 : 32)}
              className="stem"
            />
            <ellipse cx={cx} cy={cy} rx={7} ry={5.1} transform={`rotate(-20 ${cx} ${cy})`} />
            {isBlack(m) && (
              <text x={cx - 16} y={cy + 5} className="staff-sharp">
                ♯
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
