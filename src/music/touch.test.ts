import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TOUCH,
  DIAL_TOUCH,
  dialStrength,
  isTouchProfiles,
  micStrength,
  readTouch,
  strengthAt,
  touchLevel,
} from './touch';

describe('touch', () => {
  it('puts a player’s own soft at 0 and their own loud at 1', () => {
    const p = { soft: 50, loud: 80 };
    expect(touchLevel(50, p)).toBe(0);
    expect(touchLevel(65, p)).toBe(0.5);
    expect(touchLevel(80, p)).toBe(1);
    expect(touchLevel(20, p)).toBe(0);
    expect(touchLevel(127, p)).toBe(1);
  });

  it('learns a range from soft and loud notes, ignoring one odd note', () => {
    expect(readTouch([40, 42, 90, 38], [100, 104, 98, 30])).toEqual({ type: 'ok', profile: { soft: 41, loud: 99 } });
  });

  it('spots a keyboard that always sends the same strength', () => {
    expect(readTouch([64, 64, 64, 64], [64, 64, 64, 64])).toEqual({ type: 'flat' });
  });

  it('asks again when soft and loud are too alike, or the wrong way round', () => {
    expect(readTouch([60, 62, 61, 60], [66, 65, 70, 68]).type).toBe('close');
    expect(readTouch([100, 98, 99, 102], [40, 42, 41, 39]).type).toBe('close');
  });

  it('plays the whole range on the slider and down an on-screen key', () => {
    expect(touchLevel(dialStrength(0), DIAL_TOUCH)).toBe(0);
    expect(touchLevel(dialStrength(1), DIAL_TOUCH)).toBe(1);
    expect(touchLevel(strengthAt(0.2), DIAL_TOUCH)).toBe(0);
    expect(touchLevel(strengthAt(0.62), DIAL_TOUCH)).toBeCloseTo(0.5, 1);
    expect(touchLevel(strengthAt(0.95), DIAL_TOUCH)).toBe(1);
  });

  it('hears louder playing through the microphone as stronger', () => {
    const levels = [0.0005, 0.01, 0.03, 0.1, 0.3, 1].map(micStrength);
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
    expect(new Set(levels).size).toBe(6);
    expect(Math.min(...levels)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...levels)).toBeLessThanOrEqual(127);
  });

  it('checks saved ranges', () => {
    expect(isTouchProfiles({})).toBe(true);
    expect(isTouchProfiles({ midi: DEFAULT_TOUCH })).toBe(true);
    expect(isTouchProfiles({ midi: { soft: 90, loud: 40 } })).toBe(false);
    expect(isTouchProfiles([])).toBe(false);
  });
});
