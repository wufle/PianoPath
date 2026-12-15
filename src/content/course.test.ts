import { describe, expect, it } from 'vitest';
import { ALL_LESSONS } from './course';
import { SONGS } from './songs';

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
});
