import { useEffect, useRef, useState } from 'react';
import { appSounding, bus, micGate, micInput, micTuning } from './bus';
import { micStrength } from '../music/touch';
import { NoteTracker, detectPitch, rms } from './pitch';

export type MicStatus = 'off' | 'starting' | 'on' | 'error';

/** Lowest note to listen for (about E2) – keeps pitch detection fast. */
const MIN_FREQ = 80;
const FRAME_MS = 30;

/**
 * Listens to an acoustic piano through the microphone and sends the notes it
 * hears to the bus. One note at a time.
 */
export function useMic(enabled: boolean, sensitivity: number) {
  const [status, setStatus] = useState<MicStatus>('off');
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState<number | null>(null);
  const trackerRef = useRef(new NoteTracker());

  // Sensitivity 0–1 → level threshold (higher sensitivity = quieter notes count).
  useEffect(() => {
    trackerRef.current.setThreshold(0.004 + (1 - sensitivity) * 0.05);
  }, [sensitivity]);

  useEffect(() => {
    if (!enabled) {
      setStatus('off');
      return;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let timer = 0;
    let current: number | null = null;
    // Browsers only offer the microphone on secure pages (https, or this computer).
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      return;
    }
    setStatus('starting');

    navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        micInput.stream = s;
        ctx = new AudioContext();
        void ctx.resume();
        const source = ctx.createMediaStreamSource(s);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 2048;
        source.connect(analyser);
        const buf = new Float32Array(1024);
        const sr = ctx.sampleRate;
        setStatus('on');

        let frames = 0;
        // The last few levels: a note is noticed just after its loudest moment.
        const recent: number[] = [];
        timer = window.setInterval(() => {
          analyser.getFloatTimeDomainData(buf);
          const lvl = rms(buf);
          if (++frames % 3 === 0) setLevel(lvl);
          recent.push(lvl);
          if (recent.length > 4) recent.shift();
          trackerRef.current.scale = micTuning.threshold;
          const now = performance.now();
          // Ignore input while the app is demonstrating a song.
          const gated = now < micGate.until;
          const pitch = gated ? null : detectPitch(buf, sr, MIN_FREQ);
          for (const ev of trackerRef.current.frame(pitch, gated ? 0 : lvl)) {
            if (ev.type === 'on') {
              // Skip notes the app is playing itself (the other hand).
              const until = appSounding.get(ev.midi);
              if (until !== undefined && until > now) continue;
              current = ev.midi;
              setHeard(ev.midi);
              bus.emit({
                type: 'on',
                midi: ev.midi,
                velocity: 90,
                source: 'mic',
                strength: micStrength(Math.max(...recent)),
              });
            } else if (ev.midi === current) {
              current = null;
              setHeard(null);
              bus.emit({ type: 'off', midi: ev.midi, velocity: 0, source: 'mic' });
            }
          }
        }, FRAME_MS);
      })
      .catch(() => !cancelled && setStatus('error'));

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (current !== null) bus.emit({ type: 'off', midi: current, velocity: 0, source: 'mic' });
      if (stream && micInput.stream === stream) micInput.stream = null;
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
      setLevel(0);
      setHeard(null);
    };
  }, [enabled]);

  return { status, level, heard };
}
