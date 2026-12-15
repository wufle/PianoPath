import { useMemo, useRef } from 'react';
import { bus } from '../input/bus';
import { layoutKeyboard, type KeyLayout } from '../music/keyboardLayout';
import { MIDDLE_C, noteName, noteNameWithOctave } from '../music/notes';

export interface KeyMark {
  /** Fill colour (key is lit). */
  fill?: string;
  /** Outline colour (key to press next). */
  ring?: string;
  finger?: number;
  /** Extra-strong highlight with a bouncing arrow (when the player is stuck). */
  hint?: boolean;
  /** Soft tint: a key that sounds good right now (jam mode). */
  glow?: string;
  /** Stronger tint, for notes of the chord the band is playing. */
  glowStrong?: boolean;
}

interface Props {
  low: number;
  high: number;
  marks?: ReadonlyMap<number, KeyMark>;
  /** Print note letters on the keys. */
  names?: boolean;
  /** Only print letters on these keys (overrides `names`). */
  nameOnly?: ReadonlySet<number>;
  /** Computer-key letters to show. */
  hints?: ReadonlyMap<number, string>;
  /** Pressing keys plays them (sends to the input bus). */
  playable?: boolean;
  className?: string;
}

export function Keyboard({ low, high, marks, names, nameOnly, hints, playable = true, className }: Props) {
  const keys = useMemo(() => layoutKeyboard(low, high), [low, high]);
  const pointers = useRef(new Map<number, number>());

  const release = (pointerId: number) => {
    const midi = pointers.current.get(pointerId);
    if (midi === undefined) return;
    pointers.current.delete(pointerId);
    bus.emit({ type: 'off', midi, velocity: 0, source: 'screen' });
  };

  const renderKey = (k: KeyLayout) => {
    const mark = marks?.get(k.midi);
    const showName = nameOnly ? nameOnly.has(k.midi) : names && (!k.black || !!mark?.fill || !!mark?.ring);
    const style: React.CSSProperties & Record<string, string> = {
      left: `${k.left * 100}%`,
      width: `${k.width * 100}%`,
    };
    if (mark?.fill) style['--fill'] = mark.fill;
    if (mark?.ring) style['--ring'] = mark.ring;
    if (mark?.glow) style['--glow'] = mark.glow;
    return (
      <button
        key={k.midi}
        type="button"
        tabIndex={-1}
        className={`key ${k.black ? 'black' : 'white'}${mark?.fill ? ' lit' : ''}${mark?.ring ? ' target' : ''}${mark?.hint ? ' hint' : ''}${mark?.glow ? ' glow' : ''}${mark?.glowStrong ? ' strong' : ''}`}
        style={style}
        aria-label={noteNameWithOctave(k.midi)}
        onPointerDown={(e) => {
          if (!playable) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          release(e.pointerId);
          pointers.current.set(e.pointerId, k.midi);
          bus.emit({ type: 'on', midi: k.midi, velocity: 90, source: 'screen' });
        }}
        onPointerUp={(e) => release(e.pointerId)}
        onPointerCancel={(e) => release(e.pointerId)}
        onLostPointerCapture={(e) => release(e.pointerId)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {hints?.get(k.midi) && <span className="hint">{hints.get(k.midi)}</span>}
        {k.midi === MIDDLE_C && <span className="middle-c" title="Middle C" />}
        {mark?.finger && <span className="finger">{mark.finger}</span>}
        {showName && <span className="name">{noteName(k.midi)}</span>}
      </button>
    );
  };

  return (
    <div className={`kb ${className ?? ''}`} role="group" aria-label="Piano keyboard">
      {keys.filter((k) => !k.black).map(renderKey)}
      {keys.filter((k) => k.black).map(renderKey)}
    </div>
  );
}
