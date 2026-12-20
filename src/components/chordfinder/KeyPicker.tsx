import { keyLabel, MAJOR_TONICS, MINOR_TONICS, prettyAccidentals, type MusicalKey } from '../../music/chordfinder/key';

export const AUTO = 'auto';

interface KeyPickerProps {
  /** The key in use (picked or detected). */
  current: MusicalKey;
  /** The picked key, or null when auto-detecting. */
  picked: MusicalKey | null;
  /** "detected" once there are chords to go on, else "default". */
  source: 'detected' | 'default';
  onPick: (key: MusicalKey | null) => void;
}

const encode = (k: MusicalKey) => `${k.tonic}:${k.mode}`;

export function KeyPicker({ current, picked, source, onPick }: KeyPickerProps) {
  const [tonicLabel, ...modeWords] = keyLabel(current).split(' ');
  return (
    <label className="pill keypicker" title="Pick a key, or let Chord finder detect it from what you play">
      <span>
        Key{' '}
        <b>
          {tonicLabel} {modeWords.join(' ')}
        </b>
        {picked ? '' : `, ${source}`}
      </span>
      <select
        aria-label="Key"
        value={picked ? encode(picked) : AUTO}
        onChange={(e) => {
          const v = e.target.value;
          if (v === AUTO) return onPick(null);
          const [tonic, mode] = v.split(':') as [string, MusicalKey['mode']];
          onPick({ tonic, mode });
        }}
      >
        <option value={AUTO}>Detect from what I play</option>
        <optgroup label="Major">
          {MAJOR_TONICS.map((t) => (
            <option key={t} value={`${t}:major`}>
              {prettyAccidentals(t)} major
            </option>
          ))}
        </optgroup>
        <optgroup label="Minor">
          {MINOR_TONICS.map((t) => (
            <option key={t} value={`${t}:minor`}>
              {prettyAccidentals(t)} minor
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  );
}
