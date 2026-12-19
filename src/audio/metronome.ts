/**
 * A steady click on the audio clock, for recording your own song in time.
 * Clicks are scheduled a little ahead so they never stutter.
 */
import { markAppSounding } from '../input/bus';
import { synth } from './synth';

const LOOKAHEAD = 0.25;
/** The click's pitches (1320 Hz ≈ E6, 1760 Hz = A6), kept away from the microphone. */
const CLICK_NOTES = [88, 93];

export class Metronome {
  private timer: number | null = null;
  private beatTimers: number[] = [];

  /**
   * Start clicking. Returns the time of the first click as `performance.now()`
   * milliseconds, or null if audio isn't running. `onBeat` gets each beat number
   * (0, 1, 2…) as it sounds.
   */
  start(bpm: number, beatsPerBar: number, onBeat?: (beat: number) => void): number | null {
    this.stop();
    synth.unlock();
    if (synth.suspended) return null;
    const spb = 60 / bpm;
    const audioStart = synth.now() + 0.15;
    const perfStart = performance.now() + 150;
    let next = 0;
    const tick = () => {
      const until = synth.now() + LOOKAHEAD;
      while (audioStart + next * spb < until) {
        const when = audioStart + next * spb;
        synth.click(next % beatsPerBar === 0, when);
        const beat = next;
        const delay = Math.max(0, (when - synth.now()) * 1000);
        this.beatTimers.push(
          window.setTimeout(() => {
            CLICK_NOTES.forEach((m) => markAppSounding(m, 0.1));
            onBeat?.(beat);
          }, delay),
        );
        next++;
      }
      // Forget timers that have already fired.
      if (this.beatTimers.length > 16) this.beatTimers = this.beatTimers.slice(-8);
    };
    tick();
    this.timer = window.setInterval(tick, 50);
    return perfStart;
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.beatTimers.forEach((t) => window.clearTimeout(t));
    this.beatTimers = [];
  }
}
