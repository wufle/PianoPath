import { SIGNS, targetZone, type Ask, type Encounter, type GhostGame, type PlayedNote } from '../../music/ghosthouse';
import { whiteIndex } from '../../music/notes';
import { TOUCH_COLOURS, touchColour } from './stage';

const ASK_COLOUR: Record<Ask, string> = {
  soft: TOUCH_COLOURS.soft,
  medium: TOUCH_COLOURS.medium,
  loud: TOUCH_COLOURS.loud,
  grow: TOUCH_COLOURS.medium,
  fade: TOUCH_COLOURS.medium,
  still: '#E8E4D4',
};

/** The sign a composer would write: p, mf, f, or a hairpin, or a rest. */
export function TouchSign({ ask, size = 46 }: { ask: Ask; size?: number }) {
  const s = SIGNS[ask];
  return (
    <span
      className={`touch-sign ${ask}`}
      style={{ width: size * 1.25, height: size, '--sign': ASK_COLOUR[ask] } as React.CSSProperties}
      role="img"
      aria-label={`${s.word}, ${s.means}`}
    >
      {ask === 'grow' || ask === 'fade' ? (
        <svg viewBox="0 0 50 30" width={size * 0.9} height={size * 0.54} aria-hidden>
          <path
            d={ask === 'grow' ? 'M46 4L5 15L46 26' : 'M4 4L45 15L4 26'}
            fill="none"
            stroke="currentColor"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : ask === 'still' ? (
        <svg viewBox="0 0 20 40" width={size * 0.4} height={size * 0.8} aria-hidden>
          <path
            d="M6 2L14.5 13C10.500 17 11 20 16 26C9 24 6 28 11 36C2 32 2 23 10 23.500L4 15C9 11 9 7 6 2z"
            fill="currentColor"
          />
        </svg>
      ) : (
        <span className="touch-letter" style={{ fontSize: size * 0.8 }}>
          {s.sign}
        </span>
      )}
    </span>
  );
}

const W = 260;
const H = 56;
/** Half the height of the wedge at `x` (0–1): a hairpin that opens from soft to loud. */
const open = (x: number) => 4 + x * 15;
const wedge = (from: number, to: number) => {
  const x0 = 6 + from * (W - 12);
  const x1 = 6 + to * (W - 12);
  return `M${x0} ${22 - open(from)}L${x1} ${22 - open(to)}V${22 + open(to)}L${x0} ${22 + open(from)}z`;
};

/** A picture of loudness: the bright part is where the next note should land, the pin is the last one. */
export function TouchMeter({ encounter, game }: { encounter: Encounter | null; game: GhostGame }) {
  const zone = encounter ? targetZone(encounter, game.done, game.last) : null;
  const last: PlayedNote | undefined = game.notes[game.notes.length - 1];
  const mid = zone ? (zone.from + zone.to) / 2 : 0.5;
  return (
    <svg className="touch-meter" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Loudness, from soft to loud">
      <path d={wedge(0, 1)} className="meter-back" strokeLinejoin="round" />
      {zone && (
        <path
          d={wedge(zone.from, zone.to)}
          fill={touchColour(mid)}
          stroke={touchColour(mid)}
          strokeWidth="3"
          strokeLinejoin="round"
          className="meter-zone"
        />
      )}
      <text x="8" y="53" className="meter-end">
        soft
      </text>
      <text x={W - 8} y="53" textAnchor="end" className="meter-end">
        loud
      </text>
      {last && (
        <g className="meter-pin" style={{ transform: `translateX(${6 + last.level * (W - 12)}px)` }}>
          <line y1="0" y2="44" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
          <circle cy="22" r="7.5" fill={touchColour(last.level)} stroke="var(--ink)" strokeWidth="3" />
        </g>
      )}
    </svg>
  );
}

const C4 = whiteIndex(60);

/** The tune's next few notes on a staff, with the loudness sign written underneath like real music. */
export function TuneStrip({ encounter, done }: { encounter: Encounter; done: number }) {
  const { notes = [], names = [], long = [], ask } = encounter;
  const gap = 9;
  const y = (step: number) => 52 - (step - 2) * (gap / 2);
  const head = notes.map((midi, i) => {
    const name = names[i] ?? '';
    // A flat is written on the line of the note above.
    const step = whiteIndex(name.includes('b') ? midi + 1 : midi) - C4;
    return { step, x: 58 + i * 27, sign: name.includes('#') ? '♯' : name.includes('b') ? '♭' : '', long: !!long[i] };
  });
  // Short notes are joined in fours; a long note stands alone.
  const beams: number[][] = [];
  let run: number[] = [];
  head.forEach((h, i) => {
    if (!h.long) run.push(i);
    if (h.long || run.length === 4 || i === head.length - 1) {
      if (run.length) beams.push(run);
      run = [];
    }
  });
  const width = Math.max(190, 58 + notes.length * 27);
  const colour = (i: number) => (i < done ? 'var(--good)' : i === done ? 'var(--ink)' : 'var(--ink-2)');
  return (
    <svg className="tune-strip" viewBox={`0 0 ${width} 106`} role="img" aria-label={`Notes: ${names.join(' ')}`}>
      {[2, 4, 6, 8, 10].map((l) => (
        <line key={l} x1="2" x2={width - 2} y1={y(l)} y2={y(l)} className="strip-line" />
      ))}
      <text x="4" y={y(2) + 9} className="strip-clef">
        𝄞
      </text>
      {done < head.length && <rect x={head[done]!.x - 12} y="1" width="25" height="86" rx="9" className="strip-next" />}
      {beams.map((b) => {
        const top = Math.min(...b.map((i) => y(head[i]!.step))) - 27;
        const x0 = head[b[0]!]!.x + 5;
        const x1 = head[b[b.length - 1]!]!.x + 5;
        return (
          <g key={b[0]}>
            {b.map((i) => (
              <line
                key={i}
                x1={head[i]!.x + 5}
                x2={head[i]!.x + 5}
                y1={y(head[i]!.step)}
                y2={top}
                className="strip-stem"
              />
            ))}
            {b.length > 1 ? (
              <rect x={x0 - 0.8} y={top} width={x1 - x0 + 1.6} height="4.5" fill="var(--ink-2)" />
            ) : (
              <path d={`M${x0} ${top}q2 8 8 12`} className="strip-stem" fill="none" />
            )}
          </g>
        );
      })}
      {head.map((h, i) => (
        <g key={i}>
          {[0, -2]
            .filter((l) => h.step <= l)
            .map((l) => (
              <line key={l} x1={h.x - 10} x2={h.x + 10} y1={y(l)} y2={y(l)} className="strip-line ledger" />
            ))}
          {h.long && <line x1={h.x + 5} x2={h.x + 5} y1={y(h.step)} y2={y(h.step) - 27} className="strip-stem" />}
          <ellipse
            cx={h.x}
            cy={y(h.step)}
            rx="5.8"
            ry="4.3"
            fill={colour(i)}
            transform={`rotate(-20 ${h.x} ${y(h.step)})`}
          />
          {h.sign && (
            <text x={h.x - 10} y={y(h.step) + 5} textAnchor="middle" className="strip-sign">
              {h.sign}
            </text>
          )}
        </g>
      ))}
      {ask === 'grow' || ask === 'fade' ? (
        <path
          d={
            ask === 'grow'
              ? `M${width - 10} 91L${head[0]!.x - 6} 97L${width - 10} 103`
              : `M${head[0]!.x - 6} 91L${width - 10} 97L${head[0]!.x - 6} 103`
          }
          className="strip-hairpin"
        />
      ) : (
        <text x={head[0]!.x - 6} y="102" className="strip-dynamic">
          {SIGNS[ask].sign}
        </text>
      )}
    </svg>
  );
}

/** Every note of the round as a dot, high for loud: the shape of your playing. */
export function TouchGraph({ notes }: { notes: readonly PlayedNote[] }) {
  const w = 320;
  const h = 84;
  const x = (i: number) => 14 + (i / Math.max(1, notes.length - 1)) * (w - 28);
  const y = (v: number) => h - 14 - v * (h - 28);
  return (
    <svg className="touch-graph" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="How soft and loud each note was">
      <text x="6" y="11">
        loud
      </text>
      <text x="6" y={h - 3}>
        soft
      </text>
      <polyline points={notes.map((n, i) => `${x(i)},${y(n.level)}`).join(' ')} />
      {notes.map((n, i) => (
        <circle
          key={i}
          cx={x(i)}
          cy={y(n.level)}
          r={n.verdict === 'good' ? 4.2 : 3.4}
          fill={n.verdict === 'good' ? touchColour(n.level) : 'transparent'}
          stroke={touchColour(n.level)}
          strokeWidth="1.8"
        />
      ))}
    </svg>
  );
}

/** A life: a torch battery, full or dead. */
export function Battery({ lit }: { lit: boolean }) {
  return (
    <svg viewBox="0 0 14 26" width="15" height="27" className={`battery${lit ? ' lit' : ''}`} aria-hidden>
      <rect x="4.5" y="1" width="5" height="3" rx="1" className="battery-cap" />
      <rect x="1.5" y="4" width="11" height="21" rx="2.5" className="battery-case" />
      {lit ? (
        <rect x="3.7" y="6.2" width="6.6" height="16.6" rx="1.2" className="battery-charge" />
      ) : (
        <path d="M4 10L10 19M10 10L4 19" stroke="#FF4B3A" strokeWidth="1.8" strokeLinecap="round" />
      )}
    </svg>
  );
}
