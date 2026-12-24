import { describe, expect, it } from 'vitest';
import { CHEF_LEVELS, GUESTS } from './chef';
import { QUIPS, RANKS, REVIEWS, rankOf, reviewsOf, type Outcome, type Visit } from './chefTalk';

const OUTCOMES: Outcome[] = ['great', 'fine', 'left'];

describe('what the monsters say', () => {
  it('has a line and a review for everyone, however it went', () => {
    for (const g of [...GUESTS, 'critic'] as const)
      for (const o of OUTCOMES) {
        expect(QUIPS[g][o].length).toBeGreaterThan(0);
        expect(REVIEWS[g][o].length).toBeGreaterThan(0);
        // Speech bubbles are small.
        for (const q of QUIPS[g][o]) expect(q.length).toBeLessThanOrEqual(46);
      }
  });

  it('starts with the critic, and nobody reviews twice', () => {
    const visits: Visit[] = [
      { guest: 'zombie', outcome: 'left' },
      { guest: 'witch', outcome: 'great' },
      { guest: 'zombie', outcome: 'great' },
      { guest: 'slime', outcome: 'fine' },
      { guest: 'critic', outcome: 'great' },
    ];
    for (let i = 0; i < 20; i++) {
      const r = reviewsOf(visits);
      expect(r).toHaveLength(3);
      expect(r[0]!.guest).toBe('critic');
      expect(new Set(r.map((x) => x.guest)).size).toBe(3);
      // The latest visit is the one that counts.
      expect(r.find((x) => x.guest === 'zombie')?.stars ?? 5).toBe(5);
    }
  });

  it('copes with a quiet night', () => {
    expect(reviewsOf([])).toEqual([]);
    expect(reviewsOf([{ guest: 'alien', outcome: 'left' }])[0]!.stars).toBe(1);
  });
});

describe('ranks', () => {
  it('climb with stars, and the top one needs every star there is', () => {
    expect(rankOf(0)).toEqual({ name: 'Dishwasher', next: { name: 'Potato peeler', need: 2 } });
    expect(rankOf(6).name).toBe('Fry cook');
    expect(RANKS[RANKS.length - 1]!.stars).toBe(CHEF_LEVELS.length * 3);
    expect(rankOf(24).next).toBeNull();
  });
});
