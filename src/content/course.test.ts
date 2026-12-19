import { describe, expect, it } from 'vitest';
import { parsePart } from '../music/song';
import { ALL_LESSONS } from './course';
import { SONGS, SONG_DEFS } from './songs';

const songs = Object.values(SONGS).map((s) => [s.id, s] as const);

describe('course', () => {
  it('has unique lesson ids', () => {
    const ids = ALL_LESSONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only uses songs that exist', () => {
    for (const lesson of ALL_LESSONS)
      for (const step of lesson.steps) if (step.kind === 'play') expect(SONGS[step.song], step.song).toBeDefined();
  });
});

describe('songs', () => {
  it.each(songs)('%s ends on a bar line', (_, song) => {
    expect((song.length - song.pickup) % song.beatsPerBar).toBe(0);
  });

  it.each(songs)('%s fits a small keyboard', (_, song) => {
    expect(song.low).toBeGreaterThanOrEqual(43);
    expect(song.high).toBeLessThanOrEqual(84);
  });

  it.each(SONG_DEFS.map((d) => [d.id, d] as const))('%s has full bars between the bar lines', (_, def) => {
    const bpb = def.beatsPerBar ?? 4;
    for (const part of def.parts) {
      const bars = part.notes.split('|').map((text) => parsePart({ ...part, notes: text }).beats);
      bars.forEach((beats, i) => {
        const want = i === 0 && def.pickup ? def.pickup : bpb;
        expect(beats, `${part.hand} hand, bar ${i + 1}`).toBe(want);
      });
    }
  });
});
