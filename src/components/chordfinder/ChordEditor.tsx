import { useEffect, useRef, useState } from 'react';
import { formatChord } from '../../music/chordfinder/chordName';
import { prettyAccidentals, spellPitchClass, type MusicalKey } from '../../music/chordfinder/key';
import type { ProgressionItem } from '../../music/chordfinder/progression';
import { bassVariations, flavourVariations, type Variation } from '../../music/chordfinder/variations';
import { Icon } from '../Icon';
import { ChordSymbol } from './ChordSymbol';

interface ChordEditorProps {
  item: ProgressionItem;
  index: number;
  count: number;
  musicalKey: MusicalKey;
  touch: boolean;
  /** Move the chord one place earlier (-1) or later (+1). */
  onMove: (dir: -1 | 1) => void;
  /** Swap in a variation. */
  onReplace: (item: ProgressionItem) => void;
  /** Hear a chord on its own (the first click on a variation). */
  onPreview: (item: ProgressionItem) => void;
  /** Hear the chord with the ones either side of it. */
  onHearInPlace: () => void;
  onRemove: () => void;
  onClose: () => void;
}

/** The chord you picked in My chords: move it and hear it in place, or try it another way. */
export function ChordEditor(props: ChordEditorProps) {
  const { item, index, count, musicalKey, touch, onMove, onReplace, onPreview, onHearInPlace, onRemove, onClose } =
    props;
  // Bring the panel into view when a chord is picked (on small screens it can open below the fold).
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    // Braces matter: newer browsers return a promise from scrollIntoView, which React would call as a cleanup.
    void panel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [index]);
  const spell = (pc: number) => prettyAccidentals(spellPitchClass(pc, musicalKey));
  const basses = bassVariations(item, spell);
  const flavours = flavourVariations(item);

  // First click on a choice plays it; a second click on the same one swaps it in.
  const [trying, setTrying] = useState<string | null>(null);
  const itemText = formatChord(item.id, musicalKey).text;
  useEffect(() => setTrying(null), [itemText, index]);

  const row = (list: Variation[], current?: number) =>
    list.map((v, i) => {
      const text = formatChord(v.item.id, musicalKey).text;
      const isTrying = trying === text;
      return (
        <button
          key={text}
          type="button"
          className={`pill variation${i === current ? ' on' : ''}${isTrying ? ' trying' : ''}`}
          aria-pressed={i === current}
          onClick={() => {
            if (i === current) return;
            if (isTrying) {
              setTrying(null);
              onReplace(v.item);
            } else {
              setTrying(text);
              onPreview(v.item);
            }
          }}
        >
          <ChordSymbol name={formatChord(v.item.id, musicalKey)} />
          <span className="variation-word">{isTrying ? `${touch ? 'Tap' : 'Click'} again to use it` : v.label}</span>
        </button>
      );
    });

  return (
    <section ref={panel} className="chord-editor" aria-label={`Change ${formatChord(item.id, musicalKey).text}`}>
      <div className="editor-top">
        <ChordSymbol name={formatChord(item.id, musicalKey)} className="editor-sym" />
        <span className="muted-inline">
          Chord {index + 1} of {count}
        </span>
        <span className="editor-moves">
          <button type="button" className="pill" onClick={() => onMove(-1)} disabled={index === 0}>
            <Icon name="back" size={16} /> Earlier
          </button>
          <button type="button" className="pill" onClick={() => onMove(1)} disabled={index === count - 1}>
            Later <Icon name="next" size={16} />
          </button>
          <button type="button" className="pill" onClick={onHearInPlace}>
            <Icon name="play" size={14} /> Hear it in place
          </button>
          <button type="button" className="pill" onClick={onRemove}>
            <Icon name="trash" size={16} /> Remove
          </button>
          <button type="button" className="pill icon" onClick={onClose} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </span>
      </div>
      <div className="variation-group">
        <h3>Change the bottom note</h3>
        <div className="variations">{row(basses, 0)}</div>
      </div>
      <div className="variation-group">
        <h3>Try another flavour</h3>
        <div className="variations">{row(flavours)}</div>
      </div>
      <p className="chips-hint">
        {touch ? 'Tap' : 'Click'} a choice to hear it. {touch ? 'Tap' : 'Click'} it again to use it, and you’ll hear it
        with the chords around it.
      </p>
    </section>
  );
}
