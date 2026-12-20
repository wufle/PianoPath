import type { ChordName } from '../../music/chordfinder/chordName';
import { ChordSymbol } from './ChordSymbol';

interface PreviewHeaderProps {
  from: ChordName | null;
  to: ChordName;
  reason: string;
  moves: string[];
}

/** "Cmaj7 → G7" with why it works and how each finger moves. */
export function PreviewHeader({ from, to, reason, moves }: PreviewHeaderProps) {
  return (
    <div className="chord-header preview">
      <div className="preview-syms">
        {from && (
          <>
            <ChordSymbol name={from} className="mid from" />
            <svg width="70" height="30" viewBox="0 0 70 30" aria-hidden="true" className="arrow">
              <path
                d="M2 15H62M50 4L64 15L50 26"
                fill="none"
                stroke="var(--muted)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </>
        )}
        <ChordSymbol name={to} className="mid" />
      </div>
      <p className="reason">{reason}</p>
      {moves.length > 0 && (
        <div className="moves">
          {moves.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
      )}
    </div>
  );
}
