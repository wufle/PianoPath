import { describe, expect, it } from 'vitest';
import { getInstrument, KIT_KINDS, PERC_KINDS } from '../audio/jam/instruments';
import { isBlack } from './notes';
import { TRAIN_LEVELS } from './train';
import { TRAIN_TUNES, bandStep, ringNote, melodyOf, soundsOf } from './trainTunes';

const tunes = Object.values(TRAIN_TUNES);

describe('train tunes', () => {
  it('has one for every journey, in the same time', () => {
    for (const l of TRAIN_LEVELS) expect(TRAIN_TUNES[l.id]?.beatsPerBar).toBe(l.beatsPerBar);
  });

  it.each(tunes.map((t) => [t.id, t] as const))('%s: every bar adds up and matches the chords', (_id, tune) => {
    const bars = tune.melody.notes.split('|');
    expect(bars).toHaveLength(tune.chords.length);
    const { melody, length } = melodyOf(tune);
    expect(length).toBe(tune.chords.length * tune.beatsPerBar);
    // Nothing is held over a bar line.
    for (const n of melody)
      expect(Math.floor(n.start / tune.beatsPerBar)).toBe(Math.floor((n.start + n.dur - 0.01) / tune.beatsPerBar));
    const steps = tune.beatsPerBar * 4;
    for (const p of [tune.bass.pattern, tune.chord.pattern, ...tune.drums.map((d) => d.pattern)])
      expect(p.replace(/\s/g, '')).toHaveLength(steps);
  });

  it('only uses white keys, inside what each instrument can play', () => {
    for (const tune of tunes) {
      const [low, high] = getInstrument(tune.melody.sound).range;
      for (const n of melodyOf(tune).melody) {
        expect(isBlack(n.midi)).toBe(false);
        expect(n.midi).toBeGreaterThanOrEqual(low);
        expect(n.midi).toBeLessThanOrEqual(high);
      }
      soundsOf(tune).forEach((id) => expect(getInstrument(id).id).toBe(id));
      for (const d of tune.drums) expect(d.kit === 'perc' ? PERC_KINDS : KIT_KINDS).toContain(d.kind);
    }
  });

  it('is silent in tunnels, and only marks beat 1 in the mist', () => {
    for (const tune of tunes) {
      const perBar = tune.beatsPerBar * 4;
      for (let s = 0; s < perBar * 2; s++) {
        expect(bandStep(tune, s, { kind: 'tunnel', until: 99 })).toEqual([]);
        expect(bandStep(tune, s, { kind: 'mist', until: 99 }).length > 0).toBe(s % perBar === 0);
      }
    }
  });

  it('never rings on into a tunnel', () => {
    for (const tune of tunes)
      for (let s = 0; s < 64; s++)
        for (const e of bandStep(tune, s, { kind: 'open', until: 16 }))
          if (e.type !== 'drum') expect(e.at + e.dur).toBeLessThanOrEqual(16.001);
  });

  it('leaves out every pitched sound when a microphone is listening', () => {
    for (const tune of tunes)
      for (const kind of ['open', 'mist'] as const)
        for (let s = 0; s < 32; s++)
          expect(bandStep(tune, s, { kind, until: 99, drumsOnly: true }).every((e) => e.type === 'drum')).toBe(true);
  });

  it('lights rings with notes that fit the chord', () => {
    expect([1, 2, 3, 4].map((run) => ringNote(TRAIN_TUNES.meadow!, 0, run) % 12)).toEqual([9, 0, 4, 9]);
  });
});
