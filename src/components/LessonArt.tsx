/**
 * The picture on a lesson tile, drawn from the lesson itself: a tiny piano
 * roll of the song's opening, or a mini keyboard for key-finding lessons.
 */
import type { Lesson } from '../content/course';
import { getSong } from '../content/songs';
import { pitchClass } from '../music/notes';
import { parseRhythm } from '../music/rhythm';
import type { Song } from '../music/song';

const W = 120;
const H = 64;

export function SongArt({ song, colour }: { song: Song; colour: string }) {
  const beats = Math.min(song.length, 12);
  const notes = song.notes.filter((n) => n.start < beats);
  const lo = Math.min(...notes.map((n) => n.midi));
  const hi = Math.max(...notes.map((n) => n.midi));
  const span = Math.max(7, hi - lo);
  const pad = 8;
  const rowH = (H - pad * 2) / (span + 1);
  const x = (b: number) => pad + (b / beats) * (W - pad * 2);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="art" aria-hidden>
      {notes.map((n) => (
        <rect
          key={n.id}
          x={x(n.start) + 1}
          y={pad + (span - (n.midi - lo) - (span - (hi - lo)) / 2) * rowH}
          width={Math.max(3, x(n.start + n.dur) - x(n.start) - 2.5)}
          height={Math.max(4, rowH * 1.4)}
          rx={Math.min(3.5, rowH)}
          fill={n.hand === 'L' ? 'currentColor' : colour}
          opacity={n.hand === 'L' ? 0.35 : 1}
        />
      ))}
    </svg>
  );
}

function KeysArt({ pcs, colour }: { pcs: number[]; colour: string }) {
  const whites = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23];
  const ww = (W - 8) / whites.length;
  const blacks = [1, 3, 6, 8, 10, 13, 15, 18, 20, 22];
  const whiteX = (m: number) => 4 + whites.indexOf(m) * ww;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="art" aria-hidden>
      {whites.map((m) => (
        <rect
          key={m}
          x={whiteX(m) + 0.75}
          y={8}
          width={ww - 1.5}
          height={H - 16}
          rx={2.5}
          fill={pcs.includes(pitchClass(m)) ? colour : '#fff'}
          stroke="#1B1F3B"
          strokeOpacity={0.18}
        />
      ))}
      {blacks.map((m) => (
        <rect
          key={m}
          x={whiteX(m - 1) + ww * 0.68}
          y={8}
          width={ww * 0.64}
          height={(H - 16) * 0.6}
          rx={2}
          fill={pcs.includes(pitchClass(m)) ? colour : '#1B1F3B'}
        />
      ))}
    </svg>
  );
}

function RhythmArt({ pattern, colour }: { pattern: string; colour: string }) {
  const p = parseRhythm(pattern);
  const pad = 8;
  const unit = (W - pad * 2) / p.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="art" aria-hidden>
      {p.notes.map((n, i) => (
        <rect
          key={i}
          x={pad + n.start * unit + 1.5}
          y={H / 2 - 9}
          width={Math.max(4, n.dur * unit - 3)}
          height={18}
          rx={7}
          fill={n.rest ? 'none' : colour}
          stroke={n.rest ? 'currentColor' : 'none'}
          strokeOpacity={0.3}
          strokeDasharray="3 3"
        />
      ))}
    </svg>
  );
}

function EarArt({ colour }: { colour: string }) {
  // Two notes, one higher than the other, joined by a dotted arc.
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="art" aria-hidden>
      <path
        d="M38 44 Q60 4 82 24"
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.3}
        strokeWidth={2.5}
        strokeDasharray="2 5"
        strokeLinecap="round"
      />
      <ellipse cx={34} cy={46} rx={10} ry={7.5} fill={colour} transform="rotate(-20 34 46)" />
      <ellipse cx={86} cy={24} rx={10} ry={7.5} fill={colour} transform="rotate(-20 86 24)" />
    </svg>
  );
}

export function LessonArt({ lesson, colour }: { lesson: Lesson; colour: string }) {
  const rhythm = lesson.steps.find((s) => s.kind === 'rhythm');
  if (rhythm && rhythm.kind === 'rhythm') return <RhythmArt pattern={rhythm.patterns[0]!} colour={colour} />;
  const ear = lesson.steps.find((s) => s.kind === 'ear');
  if (ear && ear.kind === 'ear') {
    return ear.game === 'copy' ? (
      <KeysArt pcs={ear.pool.map(pitchClass)} colour={colour} />
    ) : (
      <EarArt colour={colour} />
    );
  }
  const find = lesson.steps.find((s) => s.kind === 'find');
  if (find && find.kind === 'find') {
    const pcs = [...new Set(find.prompts.flatMap((p) => (p.exact ? p.accept.map(pitchClass) : p.accept)))];
    return <KeysArt pcs={pcs} colour={colour} />;
  }
  const play = lesson.steps.find((s) => s.kind === 'play');
  if (play && play.kind === 'play') return <SongArt song={getSong(play.song)} colour={colour} />;
  const card = lesson.steps.find((s) => s.kind === 'cards');
  const highlight = card && card.kind === 'cards' ? card.cards.flatMap((c) => c.keys?.highlight ?? []) : [];
  return <KeysArt pcs={[...new Set(highlight.map(pitchClass))]} colour={colour} />;
}
