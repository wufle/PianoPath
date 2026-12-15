import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../AppContext';
import { computerKeyLabels } from '../input/useComputerKeys';
import { noteName, noteNameWithOctave } from '../music/notes';
import { useWindowWidth } from '../useWindowWidth';
import { Keyboard, type KeyMark } from './Keyboard';
import { Icon } from './Icon';

const RAINBOW = ['#EF5B5B', '#F2884B', '#FFD166', '#3CC37E', '#3D9BE9', '#7B6CF2', '#D96BD1'];
const LETTER_INDEX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];

/** Just play, with each note shown in its own colour. */
export function FreePlay({ onBack }: { onBack: () => void }) {
  const { held, setKeysBase, touch, midi } = useApp();
  const width = useWindowWidth();
  const octaves = width >= 1100 ? 4 : width >= 760 ? 3 : 2;
  const [shift, setShift] = useState(0);
  const low = Math.max(21, Math.min(96 - octaves * 12, 48 - (octaves > 2 ? 12 : 0) + shift * 12));
  const high = low + octaves * 12;

  useEffect(() => setKeysBase(48 + shift * 12), [shift, setKeysBase]);

  const colourOf = (m: number) => RAINBOW[LETTER_INDEX[m % 12]!]!;
  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    held.forEach((k) => m.set(k, { fill: colourOf(k) }));
    return m;
  }, [held]);
  const notes = [...held].sort((a, b) => a - b);
  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(48 + shift * 12) : undefined;

  return (
    <div className="free">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onBack}>
          <Icon name="back" size={20} />
          <span>Back</span>
        </button>
        <h1>Free play</h1>
        <span className="spacer" />
        <button className="btn small ghost" onClick={() => setShift(shift - 1)} disabled={low - 12 < 21}>
          <Icon name="back" size={18} /> Lower
        </button>
        <button className="btn small ghost" onClick={() => setShift(shift + 1)} disabled={high + 12 > 108}>
          Higher <Icon name="next" size={18} />
        </button>
      </header>
      <div className="free-stage">
        {notes.length === 0 ? (
          <p className="muted big-hint">Play anything! Make up your own song.</p>
        ) : (
          <div className="bubbles">
            {notes.map((n) => (
              <span key={n} className="bubble" style={{ background: colourOf(n) }} title={noteNameWithOctave(n)}>
                {noteName(n)}
              </span>
            ))}
          </div>
        )}
      </div>
      <Keyboard low={low} high={high} marks={marks} names hints={hints} className="free-kb" />
    </div>
  );
}
