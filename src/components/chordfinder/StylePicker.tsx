import { STYLE_IDS, STYLES, type StyleId } from '../../music/chordfinder/styles';

interface StylePickerProps {
  value: StyleId;
  onChange: (style: StyleId) => void;
}

/** "What feel are you going for?" — reshapes the suggestions. */
export function StylePicker({ value, onChange }: StylePickerProps) {
  return (
    <div className="style-picker">
      <div className="style-buttons" role="radiogroup" aria-label="Style of suggestions">
        {STYLE_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            className={value === id ? 'active' : ''}
            onClick={() => onChange(id)}
            title={STYLES[id].blurb}
          >
            {STYLES[id].label}
          </button>
        ))}
      </div>
      <p className="style-blurb">{STYLES[value].blurb}</p>
    </div>
  );
}
