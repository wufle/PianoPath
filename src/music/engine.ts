/**
 * The play-along engine. Pure logic with time passed in, so it can be tested
 * without a browser.
 *
 * - "wait" mode: the music stops at each note until the right key is pressed.
 * - "timed" mode: the music keeps going; notes are judged on timing.
 *
 * Notes in a hand that isn't being practised are played by the app ("auto").
 */
import type { BackingEvent } from './harmony';
import type { Hand, Song, SongNote } from './song';

export type Mode = 'wait' | 'timed';
export type Practice = Hand | 'both' | 'none';
export type NoteState = 'pending' | 'hit' | 'missed' | 'auto';
export type Timing = 'perfect' | 'good';

export interface EngineOptions {
  mode: Mode;
  /** Speed multiplier, 1 = the song's own tempo. */
  speed: number;
  practice: Practice;
  /** Beats of lead-in before the first note (counted in with clicks in timed mode). */
  leadIn?: number;
  /** Accompaniment to play along (sorted by start). */
  backing?: BackingEvent[];
}

export type EngineEvent =
  | { type: 'auto'; note: SongNote; seconds: number }
  | { type: 'miss'; note: SongNote }
  | { type: 'beat'; beat: number; accent: boolean }
  | { type: 'backing'; event: BackingEvent; seconds: number };

export type PressResult =
  | { type: 'hit'; note: SongNote; timing: Timing }
  | { type: 'wrong' }
  /** Right key, too early to count; ignored rather than punished. */
  | { type: 'early' };

export interface Score {
  total: number;
  hits: number;
  perfect: number;
  missed: number;
  wrong: number;
  /** 0–1. */
  accuracy: number;
  stars: 0 | 1 | 2 | 3;
}

/** Timing windows in seconds. */
export const PERFECT_WINDOW = 0.09;
export const GOOD_WINDOW = 0.22;
/** In wait mode a key may be pressed this many beats before its note arrives. */
const WAIT_EARLY_BEATS = 0.6;
/** How much faster the music moves when the player is ahead of it in wait mode. */
const CATCH_UP_RATE = 5;
/** A matching key pressed this far ahead is "early" rather than wrong. */
const EARLY_IGNORE_BEATS = 2;
/**
 * How much a wrong key costs in wait mode, against one right note. At 1, a
 * song of 20 notes gets two stars with up to 8 wrong keys, three with up to 2.
 */
export const WAIT_WRONG_COST = 1;

export class Engine {
  readonly song: Song;
  readonly opts: Required<EngineOptions>;
  /** Current position in beats. Negative during the lead-in. */
  beat: number;
  readonly states: NoteState[];
  wrong = 0;
  perfect = 0;
  /** Wrong keys and misses blamed on each note (by note id), for finding tricky bars. */
  readonly mistakes: number[];
  private nextBacking = 0;
  paused = false;
  private last: number | null = null;
  /** Wait mode: the player got ahead of the music, so move quickly up to here. */
  private catchUpTo = -Infinity;
  private nextBeatTick: number;

  constructor(song: Song, opts: EngineOptions) {
    this.song = song;
    this.opts = { leadIn: opts.mode === 'timed' ? song.beatsPerBar : 2, backing: [], ...opts };
    this.beat = -this.opts.leadIn;
    this.nextBeatTick = Math.ceil(this.beat);
    this.states = song.notes.map(() => 'pending');
    this.mistakes = song.notes.map(() => 0);
  }

  /** No wrong keys and no missed notes so far. */
  get clean(): boolean {
    return this.wrong === 0 && !this.states.includes('missed');
  }

  /** The practised note nearest the current position, to blame a wrong key on. */
  private currentNote(): SongNote | undefined {
    let best: SongNote | undefined;
    this.song.notes.forEach((n, i) => {
      if (this.states[i] !== 'pending' || !this.practised(n)) return;
      if (!best || Math.abs(n.start - this.beat) < Math.abs(best.start - this.beat)) best = n;
    });
    return best;
  }

  /** Beats per second at the current speed. */
  get bps(): number {
    return (this.song.bpm * this.opts.speed) / 60;
  }

  practised(note: SongNote): boolean {
    const p = this.opts.practice;
    return p === 'both' || p === note.hand;
  }

  get done(): boolean {
    return this.beat >= this.song.length && !this.states.includes('pending');
  }

  /** Where wait mode stops: the start of the earliest practised note not yet played. */
  private waitPoint(): number {
    let point = Infinity;
    this.song.notes.forEach((n, i) => {
      if (this.states[i] === 'pending' && this.practised(n) && n.start < point) point = n.start;
    });
    return point;
  }

  /** True while wait mode is holding at a note. */
  get waiting(): boolean {
    return this.opts.mode === 'wait' && this.beat >= this.waitPoint() - 1e-9;
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
    this.last = null;
  }

  /** Advance to `now` (seconds, any clock). Returns what happened since the last call. */
  update(now: number): EngineEvent[] {
    const events: EngineEvent[] = [];
    if (this.last === null || this.paused) {
      this.last = now;
      return events;
    }
    // Clamp big gaps (a background tab) so the song doesn't jump ahead.
    const dt = Math.min(0.1, Math.max(0, now - this.last));
    this.last = now;

    const rate = this.beat < this.catchUpTo ? CATCH_UP_RATE : 1;
    let target = this.beat + dt * this.bps * rate;
    if (this.opts.mode === 'wait') target = Math.min(target, this.waitPoint());
    if (target <= this.beat) return events;
    this.beat = target;

    // Metronome ticks.
    while (this.nextBeatTick <= this.beat) {
      const rel = this.nextBeatTick - this.song.pickup;
      const accent = ((rel % this.song.beatsPerBar) + this.song.beatsPerBar) % this.song.beatsPerBar === 0;
      events.push({ type: 'beat', beat: this.nextBeatTick, accent });
      this.nextBeatTick++;
    }

    const backingList = this.opts.backing;
    while (this.nextBacking < backingList.length && backingList[this.nextBacking]!.start <= this.beat + 1e-9) {
      const ev = backingList[this.nextBacking++]!;
      events.push({ type: 'backing', event: ev, seconds: ev.dur / this.bps });
    }

    const goodBeats = GOOD_WINDOW * this.bps;
    this.song.notes.forEach((n, i) => {
      if (this.states[i] !== 'pending') return;
      if (!this.practised(n)) {
        if (n.start <= this.beat) {
          this.states[i] = 'auto';
          events.push({ type: 'auto', note: n, seconds: n.dur / this.bps });
        }
      } else if (this.opts.mode === 'timed' && this.beat > n.start + goodBeats) {
        this.states[i] = 'missed';
        this.mistakes[i]!++;
        events.push({ type: 'miss', note: n });
      }
    });
    return events;
  }

  /**
   * A key was pressed. Call `update(now)` first so the position is current.
   * With `wholeChord` (the microphone, which hears one note at a time), any
   * note of a chord counts for every note played with it.
   */
  press(midi: number, { wholeChord = false }: { wholeChord?: boolean } = {}): PressResult {
    const r = this.pressOne(midi);
    if (r.type === 'hit') {
      // One key can't be pressed twice at once: it also covers the other hand's copy of
      // the same note (both thumbs on Middle C), or the whole chord for the microphone.
      this.song.notes.forEach((n, i) => {
        if (n.start !== r.note.start || this.states[i] !== 'pending' || !this.practised(n)) return;
        if (wholeChord || n.midi === midi) this.hit(n, r.timing);
      });
    }
    return r;
  }

  private pressOne(midi: number): PressResult {
    const candidates = this.song.notes.filter((n, i) => this.states[i] === 'pending' && this.practised(n));
    const same = candidates.filter((n) => n.midi === midi).sort((a, b) => a.start - b.start);

    if (this.opts.mode === 'wait') {
      // The next note(s) to play are always accepted, however far ahead: players set their own pace.
      const next = this.waitPoint();
      const note = same.find((n) => n.start <= Math.max(this.beat + WAIT_EARLY_BEATS, next + 1e-9));
      if (note) {
        if (note.start > this.beat) this.catchUpTo = Math.max(this.catchUpTo, note.start);
        return this.hit(note, 'perfect');
      }
      if (same.some((n) => n.start <= next + EARLY_IGNORE_BEATS)) return { type: 'early' };
      this.blameWrong();
      return { type: 'wrong' };
    } else {
      const window = GOOD_WINDOW * this.bps;
      const note = same.find((n) => Math.abs(n.start - this.beat) <= window);
      if (note) {
        const off = Math.abs(note.start - this.beat) / this.bps;
        return this.hit(note, off <= PERFECT_WINDOW ? 'perfect' : 'good');
      }
    }
    if (same.some((n) => n.start <= this.beat + EARLY_IGNORE_BEATS)) return { type: 'early' };
    this.blameWrong();
    return { type: 'wrong' };
  }

  private blameWrong(): void {
    this.wrong++;
    const n = this.currentNote();
    if (n) this.mistakes[n.id]!++;
  }

  private hit(note: SongNote, timing: Timing): PressResult {
    this.states[note.id] = 'hit';
    if (timing === 'perfect') this.perfect++;
    return { type: 'hit', note, timing };
  }

  /** Practised notes to press next (wait mode) or very soon (timed). */
  targets(): SongNote[] {
    const until =
      this.opts.mode === 'wait'
        ? Math.max(this.beat + WAIT_EARLY_BEATS, this.waitPoint() + 1e-9)
        : this.beat + GOOD_WINDOW * this.bps;
    return this.song.notes.filter((n, i) => this.states[i] === 'pending' && this.practised(n) && n.start <= until);
  }

  score(): Score {
    let total = 0;
    let hits = 0;
    let missed = 0;
    this.song.notes.forEach((n, i) => {
      if (!this.practised(n)) return;
      total++;
      if (this.states[i] === 'hit') hits++;
      if (this.states[i] === 'missed') missed++;
    });
    const good = hits - this.perfect;
    const points = this.opts.mode === 'wait' ? hits : this.perfect + good * 0.8;
    // Wrong keys cost more when the music waits (there's no timing to get right).
    const penalty = Math.min(this.wrong, total) * (this.opts.mode === 'wait' ? WAIT_WRONG_COST : 0.5);
    const accuracy = total === 0 ? 1 : Math.max(0, points / (total + penalty));
    let stars: Score['stars'] = accuracy >= 0.9 ? 3 : accuracy >= 0.7 ? 2 : accuracy >= 0.4 ? 1 : 0;
    // Finishing in wait mode always earns a star.
    if (this.opts.mode === 'wait' && stars === 0) stars = 1;
    return { total, hits, perfect: this.perfect, missed, wrong: this.wrong, accuracy, stars };
  }
}
