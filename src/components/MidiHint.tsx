import { useApp } from '../AppContext';

/** Shown under a button that the MIDI keyboard can press. */
export function MidiHint() {
  const { midi } = useApp();
  if (midi.devices.length === 0) return null;
  return <p className="midi-hint">or press any key on your keyboard</p>;
}
