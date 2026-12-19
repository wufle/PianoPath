/**
 * Where the sheet music needs rests: the silences in each hand's part, split
 * at bar lines and written with the usual rest lengths.
 */
import type { Hand, Song } from './song';

export interface Rest {
  start: number;
  /** Length in beats: 2, 1 or ½ (a whole-bar rest has `bar` set and lasts the whole bar). */
  dur: number;
  hand: Hand;
  /** A rest for the whole bar, written as a whole rest whatever the time signature. */
  bar?: boolean;
}

const EPS = 1e-6;

/** Rests for every hand in the song. Silences shorter than half a beat are left out. */
export function restsFor(song: Pick<Song, 'notes' | 'hands' | 'length' | 'beatsPerBar' | 'pickup'>): Rest[] {
  const out: Rest[] = [];
  const bpb = song.beatsPerBar;
  // Bar starts: the pickup bar (if any) starts at 0, then every bpb beats from the pickup.
  const barStartOf = (t: number) =>
    t < song.pickup - EPS ? 0 : song.pickup + Math.floor((t - song.pickup + EPS) / bpb) * bpb;
  const barEndOf = (t: number) => (t < song.pickup - EPS ? song.pickup : barStartOf(t) + bpb);

  for (const hand of song.hands) {
    const notes = song.notes.filter((n) => n.hand === hand).sort((a, b) => a.start - b.start);
    const gaps: [number, number][] = [];
    let cursor = 0;
    for (const n of notes) {
      if (n.start > cursor + EPS) gaps.push([cursor, n.start]);
      cursor = Math.max(cursor, n.start + n.dur);
    }
    if (song.length > cursor + EPS) gaps.push([cursor, song.length]);

    for (const [from, to] of gaps) {
      // Rests start on a half beat.
      let t = Math.max(0, Math.ceil(from * 2 - EPS) / 2);
      while (t < to - 0.5 + EPS) {
        const barStart = barStartOf(t);
        const barEnd = Math.min(barEndOf(t), to);
        const fullBar = Math.abs(t - barStart) < EPS && Math.abs(barEnd - barEndOf(t)) < EPS;
        if (fullBar && barEnd - t >= bpb - EPS) {
          out.push({ start: t, dur: bpb, hand, bar: true });
          t = barEnd;
          continue;
        }
        const left = barEnd - t;
        const intoBar = t - barStart;
        const onBeat = Math.abs(intoBar - Math.round(intoBar)) < EPS;
        const onEvenBeat = onBeat && Math.round(intoBar) % 2 === 0;
        const dur = left >= 2 - EPS && onEvenBeat ? 2 : left >= 1 - EPS && onBeat ? 1 : 0.5;
        if (left < 0.5 - EPS) {
          t = barEnd;
          continue;
        }
        out.push({ start: t, dur, hand });
        t += dur;
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
