import { useRef, useState } from 'react';
import { formatChord } from '../../music/chordfinder/chordName';
import type { MusicalKey } from '../../music/chordfinder/key';
import type { ProgressionItem } from '../../music/chordfinder/progression';
import { ChordSymbol } from './ChordSymbol';
import { insertionPoint, isNoMove, targetIndex } from './sortable';
import { useApp } from '../../AppContext';

interface ChordChipsProps {
  items: readonly ProgressionItem[];
  musicalKey: MusicalKey;
  /** Index being played back, highlighted. */
  playing: number | null;
  /** The chord picked to change, outlined. */
  selected: number | null;
  /** Click a chord: hear it and pick it. */
  onSelect: (index: number) => void;
  onRemove: (index: number) => void;
  onMove: (from: number, to: number) => void;
}

interface Drag {
  from: number;
  startX: number;
  startY: number;
  /** Pointer offset inside the chip, so the ghost doesn't jump. */
  offX: number;
  offY: number;
  x: number;
  y: number;
  point: number;
  active: boolean;
}

/** Pixels the pointer must move before a press becomes a drag (so clicks still play). */
const DRAG_THRESHOLD = 6;

/** The progression as chips: click to hear, drag to reorder (mouse or touch), × to remove. */
export function ChordChips({ items, musicalKey, playing, selected, onSelect, onRemove, onMove }: ChordChipsProps) {
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const suppressClick = useRef(false);
  const touch = useApp().touch;

  const chipBoxes = () =>
    [...(list.current?.querySelectorAll<HTMLElement>('li.chip-chord') ?? [])].map((el) => el.getBoundingClientRect());

  const onPointerDown = (e: React.PointerEvent<HTMLLIElement>, i: number) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.chip-x')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    // No pointer capture yet: with it, Chrome sends the click to the chip instead of its button.
    setDrag({
      from: i,
      startX: e.clientX,
      startY: e.clientY,
      offX: e.clientX - rect.left,
      offY: e.clientY - rect.top,
      x: e.clientX,
      y: e.clientY,
      point: i,
      active: false,
    });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLLIElement>) => {
    if (!drag) return;
    // The button came up somewhere else before it was a drag.
    if (e.buttons === 0) return setDrag(null);
    const moved = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    if (!drag.active && moved < DRAG_THRESHOLD) return;
    if (!drag.active) e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      ...drag,
      active: true,
      x: e.clientX,
      y: e.clientY,
      point: insertionPoint(chipBoxes(), e.clientX, e.clientY),
    });
  };

  const onPointerUp = () => {
    if (drag?.active) {
      if (!isNoMove(drag.from, drag.point)) onMove(drag.from, targetIndex(drag.from, drag.point));
      // The pointerup is followed by a click on the chip; don't play it after a drag.
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 0);
    }
    setDrag(null);
  };

  const showMarker = (p: number) => drag?.active && drag.point === p && !isNoMove(drag.from, drag.point);
  const dragged = drag?.active ? items[drag.from] : undefined;

  return (
    <>
      <ol ref={list} className={`chips${drag?.active ? ' sorting' : ''}`} aria-label="Chords in order">
        {items.map((item, i) => (
          <ChipSlot key={`${i}-${item.id.rootPc}-${item.id.type}`} marker={showMarker(i)}>
            <li
              className={`chip-chord${playing === i ? ' playing' : ''}${selected === i ? ' selected' : ''}${drag?.active && drag.from === i ? ' dragging' : ''}`}
              onPointerDown={(e) => onPointerDown(e, i)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => setDrag(null)}
            >
              <button
                type="button"
                className="chip-play"
                onClick={() => !suppressClick.current && onSelect(i)}
                aria-pressed={selected === i}
                onKeyDown={(e) => {
                  // Alt+Arrow moves the chord for keyboard users.
                  if (!e.altKey) return;
                  if (e.key === 'ArrowLeft' && i > 0) onMove(i, i - 1);
                  else if (e.key === 'ArrowRight' && i < items.length - 1) onMove(i, i + 1);
                  else return;
                  e.preventDefault();
                }}
                title="Click to hear it and change it. Drag to move it (or Alt+←/→)."
              >
                <ChordSymbol name={formatChord(item.id, musicalKey)} />
              </button>
              <button type="button" className="chip-x" onClick={() => onRemove(i)} aria-label="Remove chord">
                ×
              </button>
            </li>
          </ChipSlot>
        ))}
        {showMarker(items.length) && <li className="drop-marker" aria-hidden="true" />}
      </ol>
      {dragged && drag && (
        <div
          className="chip-chord chip-ghost"
          style={{ left: drag.x - drag.offX, top: drag.y - drag.offY }}
          aria-hidden="true"
        >
          <span className="chip-play">
            <ChordSymbol name={formatChord(dragged.id, musicalKey)} />
          </span>
        </div>
      )}
      <p className="chips-hint">
        {touch ? 'Tap' : 'Click'} a chord to hear it and try it another way. Drag chords to change the order.
      </p>
    </>
  );
}

function ChipSlot({ marker, children }: { marker: boolean | undefined; children: React.ReactNode }) {
  return (
    <>
      {marker && <li className="drop-marker" aria-hidden="true" />}
      {children}
    </>
  );
}
