import { chordTypeName } from '../../music/chordfinder/chordName';
import { describeInKey } from '../../music/chordfinder/describe';
import { plainDescription } from '../../music/chordfinder/plain';
import type { Detection } from '../../music/chordfinder/detect';
import type { MusicalKey } from '../../music/chordfinder/key';
import { ChordSymbol } from './ChordSymbol';
import { ROLE_COLOURS } from './roles';

interface ChordHeaderProps {
  detection: Detection;
  musicalKey: MusicalKey;
  /** False when showing the last chord after the keys were released. */
  live: boolean;
  /** Beginner mode: say how it feels instead of naming the theory. */
  simple?: boolean;
}

/** The chord being held: big lead-sheet name, what it is, and its tones. */
export function ChordHeader({ detection, musicalKey, live, simple }: ChordHeaderProps) {
  switch (detection.kind) {
    case 'none':
      return (
        <div className="chord-header">
          <div className="sym big placeholder">—</div>
          <p className="desc">Play a chord on your keyboard, or click the keys below.</p>
        </div>
      );
    case 'note':
      return (
        <div className="chord-header">
          <div className="sym big">{detection.name}</div>
          <p className="desc">A single note. Add two more to make a chord.</p>
        </div>
      );
    case 'interval':
      return (
        <div className="chord-header">
          <div className="sym big">
            {detection.names[0]}
            <span className="plus">+</span>
            {detection.names[1]}
          </div>
          <p className="desc">
            {simple
              ? `${detection.names[0]} and ${detection.names[1]}. Add one more note to make a chord.`
              : detection.description}
          </p>
        </div>
      );
    case 'cluster':
      return (
        <div className="chord-header">
          <div className="sym big cluster">{detection.names.join(' ')}</div>
          <p className="desc">These notes don't make a standard chord.</p>
        </div>
      );
    case 'chord':
      return (
        <div className={`chord-header${live ? '' : ' released'}`}>
          <ChordSymbol name={detection.name} className="big" />
          <p className="desc">
            {simple
              ? `${detection.name.root} ${chordTypeName(detection.id.type)}. ${plainDescription(musicalKey, detection.id)}`
              : `${detection.description} ${describeInKey(musicalKey, detection.id)}`}
          </p>
          <div className="tones">
            {detection.tones.map((t) => (
              <span key={t.pc}>
                <i className="dot" style={{ background: ROLE_COLOURS[t.role] }} />
                {t.name} <span className="muted-inline">{t.label}</span>
              </span>
            ))}
            {!simple && detection.alternates.length > 0 && (
              <span className="muted-inline alt">
                Also reads as {detection.alternates.map((a) => a.text).join(', ')}
              </span>
            )}
            {!live && <span className="cf-tag">last played</span>}
          </div>
        </div>
      );
  }
}
