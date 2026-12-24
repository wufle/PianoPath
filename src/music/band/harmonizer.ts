/**
 * The band's ears: choosing chords that fit whatever the player plays.
 *
 * "Follow me" works like a pianist accompanying a child who is making up a
 * tune. Nobody can know the next bar's chord before hearing it, so:
 *  - over the bar line the band carries on with the chord it was playing
 *    (unless the player has already leant into the new bar),
 *  - as soon as the first notes of the new bar have sounded, it settles on
 *    the chord that fits them best, weighed against the habits of the style
 *    (V goes home, ii goes to V, I, IV and V are the everyday chords),
 *  - after that it changes only if the player clearly clashes with the chord
 *    (holds a note a semitone from it) or plays a run of notes that all belong
 *    to another chord, or, half-way through the bar, the first half clearly
 *    pointed elsewhere.
 * Chords or bass notes from the left hand set the chord straight away. Until
 * the band knows the key it plays open chords (no third), which fit almost
 * anything.
 *
 * "Band picks the chords": the style's own patterns in the player's key.
 *
 * Times are in beats from the band's first beat; `seconds` (any clock) is for
 * the key, whose memory fades over time.
 */
import { isBlack } from '../notes';
import {
  chordPcs,
  isMinorish,
  parseRoman,
  pc,
  recognizeChord,
  sameChord,
  type Chord,
  type Key,
  type Quality,
} from './chords';
import { HARMONY_STYLES, MAJOR_MOVES, MINOR_MOVES, type HarmonyStyle } from './harmonyStyles';
import { KeyFollower, KeyTracker } from './key';
import { Listener, type HeardNote } from './listener';

export const BAR_BEATS = 4;
export const SLOT_BEATS = 2;

export type Mode = 'follow' | 'band';
/** Why the band chose a chord (for the screen and for tests). */
export type Reason = 'start' | 'keep' | 'tune' | 'chords' | 'fix' | 'pattern';

export interface Decision {
  chord: Chord | null;
  /** The chord as a Roman numeral in the key, or '' when it has none. */
  numeral: string;
  /** 0–1: how sure the band is. Below about 0.4 it plays open, simple chords. */
  confidence: number;
  reason: Reason;
  /**
   * The band hasn't heard the new bar yet and is carrying on with the chord
   * before: chord players may wait a moment before playing.
   */
  tentative: boolean;
}

const NONE: Decision = { chord: null, numeral: '', confidence: 0, reason: 'start', tentative: false };

/** The knobs that shape the band's choices (exported so the tests can compare settings). */
export interface Weights {
  /** How much the notes count against chord habits. */
  tune: number;
  /** How much chord habits (which chord usually follows which) count. */
  habit: number;
  /** Liking for the everyday chords (I, IV, V) over the rarer ones. */
  common: number;
  /** Liking for keeping the chord going into a new bar. */
  stay: number;
  /** Keeping the chord half-way through a bar is more natural than changing. */
  halfBar: number;
  /** A tonic chord at the start of a four-bar phrase, and the dominant at its end. */
  phrase: number;
  /** Changing again after settling: how much the player must have played, and how much better the new chord must fit. */
  fixEvidence: number;
  fixMargin: number;
}

export const DEFAULT_WEIGHTS: Weights = {
  tune: 2.4,
  habit: 0.5,
  common: 1,
  stay: 0.3,
  halfBar: 0.8,
  phrase: 0.25,
  fixEvidence: 0.8,
  fixMargin: 0.6,
};

/** How everyday each chord is (most tunes children play need only I, IV and V). */
const COMMON: Record<string, number> = {
  I: 0.6,
  V: 0.45,
  IV: 0.4,
  vi: 0.2,
  ii: 0.1,
  iii: 0,
  bVII: 0.1,
  i: 0.6,
  iv: 0.4,
  bVI: 0.2,
  bIII: 0.15,
  v: 0.1,
};

/** Beats a chord from the left hand lasts once it's let go, before the band follows the tune again. */
export const CHORD_HOLD = 8;

// How well a note sits on a chord, by its distance above the root: chord notes
// best, gentle colour notes fine, a semitone above a chord note (or a tritone)
// clashes.
const MAJOR_FIT = [1, -1, 0.15, -0.8, 1, -1, -0.8, 0.95, -0.9, 0.15, -0.15, -0.1];
const MINOR_FIT = [1, -1, 0.15, 1, -1, 0.1, -0.8, 0.95, -0.9, 0, 0.3, -0.6];
const OPEN_FIT = [1, -1, 0.2, 0.4, 0.4, 0.1, -0.8, 0.95, -0.6, 0.2, 0.2, -0.3];
// Blues: the "blue" notes (flat 3rd, flat 5th, flat 7th) sound right over major chords.
const BLUES_MAJOR_FIT = [1, -1, 0.15, 0.3, 1, -0.6, 0, 0.95, -0.9, 0.15, 0.6, -0.4];

/** How well a note (pitch class) fits a chord: about −1 (clash) to 1 (a chord note). */
export function noteFit(chord: Chord, p: number, blues = false): number {
  const iv = pc(p - chord.root);
  if (chord.quality === '5' || chord.quality === 'sus2' || chord.quality === 'sus4') return OPEN_FIT[iv]!;
  if (isMinorish(chord)) return MINOR_FIT[iv]!;
  return (blues ? BLUES_MAJOR_FIT : MAJOR_FIT)[iv]!;
}

/** A metric weight: the first beat of a bar matters most, off-beats least. */
function metric(beat: number): number {
  const pos = ((beat % BAR_BEATS) + BAR_BEATS) % BAR_BEATS;
  if (Math.abs(pos - Math.round(pos)) > 0.1) return 0.7;
  const b = Math.round(pos) % BAR_BEATS;
  return b === 0 ? 1.4 : b === 2 ? 1.2 : 1;
}

const triadQuality = (c: Chord): Quality => (isMinorish(c) ? 'min' : 'maj');

type Evidence = { p: number; w: number }[];

export class Harmonizer {
  readonly listener: Listener;
  key: Key | null = null;
  current: Decision = NONE;
  private tracker = new KeyTracker();
  private follower = new KeyFollower();
  private keyFromTracker = false;
  private whiteKeys = false;
  private slotStart = 0;
  private slot = -1;
  /** Waiting to hear the first notes of the bar. */
  private listening = false;
  /** Already changed once since the last decision. */
  private fixed = false;
  /** The chord before this bar (for habits). */
  private before = '';
  /** Chord input already acted on (its start beat). */
  private usedInput = -Infinity;

  constructor(
    private style: HarmonyStyle = HARMONY_STYLES.pop,
    private mode: Mode = 'follow',
    private weights: Weights = DEFAULT_WEIGHTS,
    beatSeconds: () => number = () => 0.5,
  ) {
    this.listener = new Listener(beatSeconds);
  }

  setStyle(style: HarmonyStyle): void {
    this.style = style;
  }

  setMode(mode: Mode): void {
    this.mode = mode;
  }

  noteOn(midi: number, velocity: number, beat: number, seconds: number): void {
    this.listener.noteOn(midi, velocity, beat);
    this.tracker.noteOn(midi, seconds);
  }

  noteOff(midi: number, beat: number, seconds: number): void {
    this.listener.noteOff(midi, beat);
    this.tracker.noteOff(midi, seconds);
  }

  reset(): void {
    this.listener.reset();
    this.tracker.reset();
    this.follower.reset();
    this.key = null;
    this.keyFromTracker = false;
    this.whiteKeys = false;
    this.current = NONE;
    this.slot = -1;
    this.listening = false;
    this.before = '';
    this.usedInput = -Infinity;
  }

  private prefersMinor(): boolean {
    return this.style.id === 'hiphop' || this.style.id === 'funk';
  }

  /**
   * The key. While the player uses only white keys it's C major (or A minor,
   * if the tune clearly leans that way): a child playing only white keys is
   * almost always there, and their notes alone often fit several keys. Once
   * black keys come in, the tracker decides.
   */
  private updateKey(seconds: number): void {
    const recent = this.listener.notes;
    const guess = this.tracker.guess(seconds, this.prefersMinor());
    if (recent.length > 0 && recent.every((n) => !isBlack(n.midi))) {
      const aMinor = !!guess && guess.scores[9 + 12]! > guess.scores[0]! + 0.08;
      this.key = aMinor ? { tonic: 9, minor: true } : { tonic: 0, minor: false };
      this.whiteKeys = true;
      this.keyFromTracker = this.tracker.recentNotes >= 4;
      return;
    }
    if (this.whiteKeys) {
      // The first black keys: the key may be something else entirely.
      this.whiteKeys = false;
      this.follower.reset();
    }
    const changed = this.follower.update(guess);
    if (changed) {
      this.key = changed;
      this.keyFromTracker = true;
    } else if (!this.follower.key && recent.length > 0) this.key = null;
  }

  private keyConfidence(): number {
    return !this.key ? 0 : this.keyFromTracker ? 0.9 : 0.55;
  }

  /** The chord for the half-bar slot starting at beat `slot × 2`, decided at `now` (a moment before). */
  decide(slot: number, now: number, seconds: number): Decision {
    const barStart = slot % 2 === 0;
    if (barStart) this.before = this.current.numeral;
    this.slot = slot;
    this.slotStart = slot * SLOT_BEATS;
    this.fixed = false;
    this.listening = false;
    this.updateKey(seconds);
    this.current = this.choose(now, barStart);
    return this.current;
  }

  private choose(now: number, barStart: boolean): Decision {
    if (this.mode === 'band') return this.pattern();
    const input = this.chordInput(now);
    if (input) return input;
    if (!this.key) return this.openChord(now);
    const list = this.key.minor ? this.style.minor : this.style.major;
    const known = list.includes(this.current.numeral) ? this.current.numeral : '';
    if (barStart) {
      // Notes pushed into the new bar (played just before it) belong to its chord.
      const pushed = this.notes(this.slotStart - 0.5, now, false);
      this.listening = true;
      if (total(pushed) < 0.4 && known) return this.decision(known, pushed, 'keep', true);
      const best = this.rank(pushed, known, { midBar: false, minEvidence: 1 })[0]!;
      return this.decision(best.numeral, pushed, total(pushed) > 0 ? 'tune' : 'keep', total(pushed) < 0.4);
    }
    // Half-way through the bar: the first half's notes, keeping the chord unless they clearly point elsewhere.
    const half = this.notes(this.slotStart - SLOT_BEATS, now, true);
    const best = this.rank(half, known, { midBar: true, minEvidence: 1 })[0]!;
    return this.decision(best.numeral, half, best.numeral === known ? 'keep' : 'tune', false);
  }

  private decision(numeral: string, evidence: Evidence, reason: Reason, tentative: boolean): Decision {
    const confidence = this.keyConfidence() * (tentative ? 0.7 : 1);
    return { chord: this.colour(numeral, evidence, confidence), numeral, confidence, reason, tentative };
  }

  /** Chords or bass notes the player gave recently. */
  private chordInput(now: number): Decision | null {
    const ci = this.listener.chordInput;
    if (!ci) return null;
    const held = this.listener.held().some((n) => n.role === 'chord');
    if (!held && now - ci.start > CHORD_HOLD) return null;
    const chord = recognizeChord(ci.midis, this.key);
    if (!chord) return null;
    this.usedInput = ci.start;
    return { chord, numeral: this.numeralOf(chord), confidence: 0.9, reason: 'chords', tentative: false };
  }

  /** Before the key is known: a bare fifth on the note the player has leant on most. */
  private openChord(now: number): Decision {
    const notes = this.listener.tune(this.slotStart - 4, now + 1e-9);
    if (notes.length === 0) return this.current.chord ? this.current : NONE;
    const w = new Array<number>(12).fill(0);
    for (const n of notes) w[pc(n.midi)]! += Math.min(2, (n.end ?? now) - n.start + 0.5) * (n === notes[0] ? 1.5 : 1);
    const root = w.indexOf(Math.max(...w));
    return { chord: { root, quality: '5' }, numeral: '', confidence: 0.2, reason: 'start', tentative: false };
  }

  /** The style's chord pattern, in the key (or C major until there is one). */
  private pattern(): Decision {
    const token = this.patternToken(this.slot);
    const key = this.key ?? { tonic: 0, minor: false };
    return {
      chord: parseRoman(token, key),
      numeral: token.replace(/maj7|ø|7/g, ''),
      confidence: this.key ? 0.9 : 0.5,
      reason: 'pattern',
      tentative: false,
    };
  }

  /** The pattern's chord for a slot (when the band picks the chords), so players can step into what's coming. */
  patternChord(slot: number): Chord | null {
    if (this.mode !== 'band') return null;
    return parseRoman(this.patternToken(slot), this.key ?? { tonic: 0, minor: false });
  }

  private patternToken(slot: number): string {
    const key = this.key ?? { tonic: 0, minor: false };
    const list = key.minor ? this.style.progressions.minor : this.style.progressions.major;
    const bar = Math.floor((slot * SLOT_BEATS) / BAR_BEATS);
    const prog = list.map((p) => p.split('|').map((b) => b.trim().split(/\s+/)));
    // Sections of at least eight bars, each a whole number of passes through its pattern.
    let section = 0;
    let at = bar;
    for (;;) {
      const len = prog[section % prog.length]!.length;
      const sectionLen = len >= 8 ? len : len * Math.ceil(8 / len);
      if (at < sectionLen) break;
      at -= sectionLen;
      section++;
    }
    const bars = prog[section % prog.length]!;
    const tokens = bars[at % bars.length]!;
    return tokens[tokens.length > 1 && slot % 2 === 1 ? 1 : 0]!;
  }

  /**
   * Tune notes that started between `from` and `now`, weighed by how long
   * they've sounded and where they fell in the bar. `overlapping`: also notes
   * that started earlier but were still sounding after `from`.
   */
  private notes(from: number, now: number, overlapping: boolean): Evidence {
    const out: Evidence = [];
    for (const n of this.listener.tune(from, now + 1e-9)) {
      if (!overlapping && n.start < from) continue;
      const sounded = Math.min(2, Math.max(0.15, Math.min(n.end ?? now, now) - Math.max(n.start, from)));
      out.push({ p: pc(n.midi), w: sounded * metric(n.start) });
    }
    return out;
  }

  /** Candidates, best first. */
  private rank(
    evidence: Evidence,
    prev: string,
    o: { midBar: boolean; minEvidence: number; habitScale?: number },
  ): { numeral: string; score: number; fit: number }[] {
    const key = this.key!;
    const w = this.weights;
    const blues = this.style.colour === 'blues';
    const moves = key.minor ? MINOR_MOVES : MAJOR_MOVES;
    const sum = total(evidence);
    const bar = Math.floor(this.slotStart / BAR_BEATS);
    const tonic = key.minor ? 'i' : 'I';
    const scale = o.habitScale ?? 1;
    const out = (key.minor ? this.style.minor : this.style.major).map((numeral) => {
      const chord = parseRoman(numeral, key);
      const fit = evidence.reduce((s, e) => s + e.w * noteFit(chord, e.p, blues), 0) / Math.max(o.minEvidence, sum);
      let habit = 0;
      let extra = w.common * (COMMON[numeral] ?? 0);
      if (prev) {
        const move = (moves[prev]?.[numeral] ?? 0.08) + (numeral === prev ? this.style.stay : 0);
        habit += Math.log(move + 0.05);
        if (numeral === prev) extra += o.midBar ? w.halfBar : w.stay;
      } else if (numeral === tonic) extra += 0.5;
      if (!o.midBar && bar % 4 === 0 && numeral === tonic) extra += w.phrase;
      if (!o.midBar && bar % 4 === 3 && numeral === 'V') extra += w.phrase * 0.6;
      return { numeral, fit, score: w.tune * fit + (w.habit * habit + extra) * scale };
    });
    return out.sort((a, b) => b.score - a.score);
  }

  /** Sevenths for styles that use them, when the band is sure and the tune doesn't clash with them. */
  private colour(numeral: string, evidence: Evidence, confidence: number): Chord {
    const key = this.key!;
    const base = parseRoman(numeral, key);
    const style = this.style.colour;
    if (style === 'plain' || confidence < 0.45) return base;
    const minor = isMinorish(base);
    let quality: Quality = base.quality;
    if (style === 'blues') quality = minor ? 'm7' : '7';
    else if (style === 'jazz') quality = minor ? 'm7' : numeral === 'V' ? '7' : 'maj7';
    else quality = minor ? 'm7' : numeral === 'V' || numeral === 'I' || numeral === 'IV' ? '7' : base.quality;
    const coloured = { root: base.root, quality };
    const seventh = chordPcs(coloured)[3];
    if (seventh === undefined) return base;
    // The tune leaning on a note a semitone from the added seventh: leave it out.
    const clash = evidence
      .filter((e) => pc(e.p - seventh) === 1 || pc(seventh - e.p) === 1)
      .reduce((s, e) => s + e.w, 0);
    return clash > 0.3 ? base : coloured;
  }

  private numeralOf(chord: Chord): string {
    const key = this.key;
    if (!key) return '';
    const list = key.minor ? this.style.minor : this.style.major;
    return (
      list.find(
        (n) => parseRoman(n, key).root === chord.root && triadQuality(parseRoman(n, key)) === triadQuality(chord),
      ) ?? ''
    );
  }

  /**
   * Part-way through a slot (called every step): settling on the bar's chord
   * once its first notes have sounded, a new chord from the left hand, or a
   * change because the player clearly went somewhere else. Returns the new
   * decision, or null when nothing changed.
   */
  revise(now: number): Decision | null {
    if (this.slot < 0 || this.mode === 'band') return null;
    const ci = this.listener.chordInput;
    if (ci && ci.start > this.usedInput) {
      const d = this.chordInput(now);
      if (d) return sameChord(d.chord, this.current.chord) ? null : (this.current = d);
      // Not a chord the band knows: carry on following the tune.
    }
    if (this.current.reason === 'chords' && this.chordInput(now)) return null;
    if (!this.key || !this.current.chord || this.current.reason === 'start') return null;
    const into = now - this.slotStart;
    const known = (this.key.minor ? this.style.minor : this.style.major).includes(this.current.numeral)
      ? this.current.numeral
      : '';

    if (this.listening) {
      // The bar's first notes (including any pushed in just before it).
      const first = this.notes(this.slotStart - 0.3, now, false).filter((e) => e.w > 0);
      if (first.length === 0) {
        if (into < SLOT_BEATS - 0.25) return null;
        this.listening = false;
        return null;
      }
      if (into < 0.05) return null;
      this.listening = false;
      const best = this.rank(first, this.before, { midBar: false, minEvidence: 0.5 })[0]!;
      if (best.numeral === known) {
        if (!this.current.tentative) return null;
        return (this.current = { ...this.current, tentative: false, confidence: this.keyConfidence(), reason: 'tune' });
      }
      return (this.current = this.decision(best.numeral, first, 'tune', false));
    }

    if (this.fixed || into < 0.2 || into > SLOT_BEATS - 0.5) return null;
    const w = this.weights;
    const evidence = this.notes(this.slotStart - 0.2, now, true);
    const sum = total(evidence);
    if (sum <= 0) return null;
    const blues = this.style.colour === 'blues';
    const cur = this.current.chord;
    const curFit = evidence.reduce((s, e) => s + e.w * noteFit(cur, e.p, blues), 0) / Math.max(1, sum);
    // A note held on the beat a semitone from the chord: don't wait for more.
    const harsh = this.listener
      .tune(this.slotStart - 0.2, now + 1e-9)
      .some(
        (n) =>
          Math.abs(metric(n.start) - 0.7) > 0.01 &&
          Math.min(n.end ?? now, now) - n.start >= 0.3 &&
          noteFit(cur, n.midi, blues) <= -0.9,
      );
    if (!harsh && sum < w.fixEvidence) return null;
    const ranked = this.rank(evidence, known, { midBar: true, minEvidence: 1, habitScale: 0.4 });
    const best = ranked.find((r) => r.numeral !== known);
    if (!best) return null;
    const better = sum >= w.fixEvidence && best.fit - curFit >= w.fixMargin && curFit <= 0.3;
    const rescue = harsh && best.fit > curFit + 0.4;
    if (!better && !rescue) return null;
    this.fixed = true;
    this.current = { ...this.decision(best.numeral, evidence, 'fix', false) };
    return this.current;
  }
}

function total(e: Evidence): number {
  return e.reduce((s, x) => s + x.w, 0);
}

export type { HeardNote };
