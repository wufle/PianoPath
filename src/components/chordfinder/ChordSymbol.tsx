import type { ChordName } from '../../music/chordfinder/chordName';

interface ChordSymbolProps {
  name: ChordName;
  className?: string;
  style?: React.CSSProperties;
}

/** A chord name set like a lead sheet: root, smaller "m", raised extension, slash bass. */
export function ChordSymbol({ name, className = '', style }: ChordSymbolProps) {
  return (
    <span className={`sym ${className}`} style={style} aria-label={name.text}>
      {name.root}
      {name.quality && <span className="q">{name.quality}</span>}
      {name.ext && <sup>{name.ext}</sup>}
      {name.bass && <span className="slash">/{name.bass}</span>}
    </span>
  );
}
