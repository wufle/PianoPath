import { useEffect, useMemo, useRef } from 'react';
import { bus } from '../input/bus';
import { layoutKeyboard, type KeyLayout } from '../music/keyboardLayout';
import { strengthAt } from '../music/touch';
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
  /** Pressing a key calls this instead of playing it (e.g. to latch notes on and off). */
  onTap?: (midi: number) => void;
  /** How to write each note's name (e.g. spelled for the key: F# or Gb). */
  label?: (midi: number) => string;
  className?: string;
  /** Pressing nearer the bottom of a key plays it louder (Ghost House). */
  touchDepth?: boolean;
}

export function Keyboard({
  low,
  high,
  marks,
  names,
  nameOnly,
  hints,
  playable = true,
  onTap,
  label = noteName,
  className,
  touchDepth,
}: Props) {
  const keys = useMemo(() => layoutKeyboard(low, high), [low, high]);
  const pointers = useRef(new Map<number, number>());

  const release = (pointerId: number) => {
    const midi = pointers.current.get(pointerId);
    if (midi === undefined) return;
    pointers.current.delete(pointerId);
    bus.emit({ type: 'off', midi, velocity: 0, source: 'screen' });
  };

  // A held key can vanish (another screen opens, the keyboard moves up): it still has to be let go.
  useEffect(() => {
    const held = pointers.current;
    const up = (e: PointerEvent) => release(e.pointerId);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      [...held.keys()].forEach(release);
    };
  }, []);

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
          if (onTap) return onTap(k.midi);
          e.currentTarget.setPointerCapture(e.pointerId);
          release(e.pointerId);
          pointers.current.set(e.pointerId, k.midi);
          const box = e.currentTarget.getBoundingClientRect();
          const velocity = touchDepth ? strengthAt((e.clientY - box.top) / box.height) : 90;
          bus.emit({ type: 'on', midi: k.midi, velocity, source: 'screen' });
        }}
        onPointerUp={(e) => release(e.pointerId)}
        onPointerCancel={(e) => release(e.pointerId)}
        onLostPointerCapture={(e) => release(e.pointerId)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {hints?.get(k.midi) && <span className="hint">{hints.get(k.midi)}</span>}
        {k.midi === MIDDLE_C && <span className="middle-c" title="Middle C" />}
        {mark?.finger && <span className="finger">{mark.finger}</span>}
        {showName && <span className="name">{label(k.midi)}</span>}
      </button>
    );
  };

  return (
    <div
      className={`kb${touchDepth ? ' touch-depth' : ''} ${className ?? ''}`}
      role="group"
      aria-label="Piano keyboard"
    >
      {keys.filter((k) => !k.black).map(renderKey)}
      {keys.filter((k) => k.black).map(renderKey)}
    </div>
  );
}
