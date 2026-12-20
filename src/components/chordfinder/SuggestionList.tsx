import { formatChord } from '../../music/chordfinder/chordName';
import type { MusicalKey } from '../../music/chordfinder/key';
import { PLAIN_TAGS } from '../../music/chordfinder/plain';
import type { Suggestion } from '../../music/chordfinder/suggest';
import { ChordSymbol } from './ChordSymbol';

interface SuggestionListProps {
  suggestions: Suggestion[];
  musicalKey: MusicalKey;
  selected: string | null;
  /** Beginner mode: no Roman numerals, feeling words for tags. */
  simple?: boolean;
  onHover: (s: Suggestion | null) => void;
  onSelect: (s: Suggestion) => void;
}

/** "Where to go next": each row previews on hover, pins on click. */
export function SuggestionList({ suggestions, musicalKey, selected, simple, onHover, onSelect }: SuggestionListProps) {
  if (suggestions.length === 0) {
    return <p className="next-empty">Play a chord to see where to go next.</p>;
  }
  return (
    <ul className={`cf-next${simple ? ' simple' : ''}`} onMouseLeave={() => onHover(null)}>
      {suggestions.map((s) => (
        <li key={s.text}>
          <button
            type="button"
            className={`next-row${selected === s.text ? ' selected' : ''}`}
            onMouseEnter={() => onHover(s)}
            onFocus={() => onHover(s)}
            onBlur={() => onHover(null)}
            onClick={() => onSelect(s)}
            aria-pressed={selected === s.text}
          >
            <ChordSymbol name={formatChord(s.id, musicalKey)} className="row-sym" />
            {!simple && <span className="roman">{s.roman}</span>}
            <span className="why">{s.reason}</span>
            <span className={`cf-chip chip-${s.tag.replace(' ', '-')}`}>{simple ? PLAIN_TAGS[s.tag] : s.tag}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
