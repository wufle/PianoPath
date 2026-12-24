import { useEffect, useState } from 'react';
import { bus, midiButtons, touchDial } from './bus';

export type MidiStatus = 'unsupported' | 'requesting' | 'denied' | 'ready';

export interface MidiState {
  status: MidiStatus;
  devices: string[];
}

/**
 * Controllers that are wheels, knobs, sliders or pedals rather than buttons:
 * mod wheel, breath, volume, pan, expression, sustain/soft/sostenuto pedals,
 * effects depth, and the channel-mode messages (120+).
 */
const CONTINUOUS_CONTROLLERS = new Set([
  1, 2, 7, 8, 10, 11, 64, 65, 66, 67, 68, 69, 71, 72, 73, 74, 91, 93, 120, 121, 122, 123, 124, 125, 126, 127,
]);

/** Connects to every MIDI keyboard that's plugged in and forwards its notes to the bus. */
export function useMidi(): MidiState {
  const supported = typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator;
  const [status, setStatus] = useState<MidiStatus>(supported ? 'requesting' : 'unsupported');
  const [access, setAccess] = useState<MIDIAccess | null>(null);
  const [devices, setDevices] = useState<string[]>([]);

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    navigator.requestMIDIAccess().then(
      (a) => {
        if (cancelled) return;
        setAccess(a);
        setStatus('ready');
      },
      () => !cancelled && setStatus('denied'),
    );
    return () => {
      cancelled = true;
    };
  }, [supported]);

  useEffect(() => {
    if (!access) return;
    /** Keys down, so they can be let go if the keyboard is unplugged. */
    const down = new Set<number>();
    const releaseAll = () => {
      down.forEach((midi) => bus.emit({ type: 'off', midi, velocity: 0, source: 'midi' }));
      down.clear();
    };
    const handler = (e: MIDIMessageEvent) => {
      const d = e.data;
      if (!d || d.length < 2) return;
      const kind = d[0]! & 0xf0;
      // Buttons and pads that send program changes or controller presses.
      if (kind === 0xc0) return midiButtons.emit();
      if (kind === 0xb0) {
        // Buttons send their maximum value when pressed; knobs pass through every value, so need it exactly.
        if (d.length >= 3 && d[2] === 127 && !CONTINUOUS_CONTROLLERS.has(d[1]!)) midiButtons.emit();
        return;
      }
      if (d.length < 3) return;
      const midi = d[1]!;
      const velocity = d[2]!;
      if (kind === 0x90 && velocity > 0) {
        down.add(midi);
        bus.emit({ type: 'on', midi, velocity: touchDial.midi ?? velocity, source: 'midi' });
      } else if (kind === 0x80 || (kind === 0x90 && velocity === 0)) {
        down.delete(midi);
        bus.emit({ type: 'off', midi, velocity: 0, source: 'midi' });
      }
    };
    let inputs: MIDIInput[] = [];
    const attach = () => {
      const before = inputs;
      before.forEach((i) => i.removeEventListener('midimessage', handler));
      inputs = [];
      access.inputs.forEach((i) => {
        if (i.state !== 'connected') return;
        i.addEventListener('midimessage', handler);
        inputs.push(i);
      });
      // One was unplugged: its keys will never say they came up.
      if (before.some((i) => !inputs.includes(i))) releaseAll();
      setDevices(inputs.map((i) => i.name ?? 'MIDI keyboard'));
    };
    attach();
    access.addEventListener('statechange', attach);
    return () => {
      releaseAll();
      access.removeEventListener('statechange', attach);
      inputs.forEach((i) => i.removeEventListener('midimessage', handler));
    };
  }, [access]);

  return { status, devices };
}
