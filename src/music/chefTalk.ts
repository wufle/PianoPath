/**
 * What the monsters of the Midnight Diner say: one-liners on screen as they
 * leave, and the reviews they post when the shift is over. Jokes are about the
 * food and the monsters, never about the player.
 */
import type { Guest } from './chef';

/** On screen only: nothing in this game is spoken, the monsters just hum. */
export const CHEF_INTRO =
  'Welcome to the Midnight Diner. The customers are monsters. They order chords. Play the notes together, before they get hungry enough to eat you.';
export const CHEF_CRITIC = 'Uh oh. It’s the Critic. Cook the whole menu, one chord at a time.';

/** How a visit went: quick and clean, got there in the end, or walked out. */
export type Outcome = 'great' | 'fine' | 'left';

export interface Visit {
  guest: Guest;
  outcome: Outcome;
}

export const GUEST_NAMES: Record<Guest, string> = {
  vampire: 'Vlad',
  zombie: 'Mort',
  alien: 'Zyx',
  cyclops: 'Iris',
  werewolf: 'Biscuit',
  slime: 'Gloop',
  skeleton: 'Tony',
  witch: 'Hexie',
  critic: 'The Critic',
};

/** Said on the way out. Short enough for a speech bubble. */
export const QUIPS: Record<Guest, Record<Outcome, readonly string[]>> = {
  vampire: {
    great: ['I felt something. Weird.', 'Best in 400 years.'],
    fine: ['It didn’t suck.', 'I’ve had worse. In 1623.'],
    left: ['I’ll be dead by then. Again.', 'I’m going back to my coffin.'],
  },
  zombie: {
    great: ['Better than brains.', 'I’d come back from the dead for that.'],
    fine: ['Needs more brain.', 'Mmmf. Edible.'],
    left: ['I’m literally rotting here.', 'My arm fell off waiting.'],
  },
  alien: {
    great: ['We will spare your planet.', 'Posting this on nine moons.'],
    fine: ['Adequate, human.', 'My other stomach liked it.'],
    left: ['Your planet is off the list.', 'Beam me up. I’m starving.'],
  },
  cyclops: {
    great: ['Eye approve.', 'I’m not crying. Something’s in my eye.'],
    fine: ['Eye’ve seen better.', 'I’ll keep an eye on you.'],
    left: ['I saw that coming.', 'Eye’m out.'],
  },
  werewolf: {
    great: ['Do NOT call me a good boy.', 'I’d howl, but I’m cool.'],
    fine: ['Grr. Fine.', 'It’s a phase. So am I.'],
    left: ['I’m eating the bin.', 'The moon’s up. Run.'],
  },
  slime: {
    great: ['I ate the plate too.', 'I’m going to digest this for years.'],
    fine: ['Tastes like floor. I like floor.', 'It’s in there now.'],
    left: ['I ate your doormat.', 'Fine. I’ll eat the chair.'],
  },
  skeleton: {
    great: ['Went right through me. 10/10.', 'That slapped my ribs.'],
    fine: ['I have no stomach. Still good.', 'Bone-dry. My favourite.'],
    left: ['I’m skin and bones here!', 'I waited so long I died.'],
  },
  witch: {
    great: ['OK, who taught you magic?', 'Group chat’s going to lose it.'],
    fine: ['Could use some newt.', 'I won’t curse you. Today.'],
    left: ['Enjoy being a toad.', 'Screenshotting this.'],
  },
  critic: {
    great: ['…I have no notes. Ugh.', 'I hate that I loved it.'],
    fine: ['It was… legal.', 'I shall finish it. Angrily.'],
    left: ['My pen is out.', 'I shall write a poem about this. A cruel one.'],
  },
};

/** Posted online afterwards. */
export const REVIEWS: Record<Guest, Record<Outcome, readonly string[]>> = {
  vampire: {
    great: ['No garlic, no mirrors, no small talk. Perfect.', 'I cancelled a biting for this.'],
    fine: ['Decent. The night is young and so was the bread.'],
    left: ['I have been alive for 400 years and that was the longest part.'],
  },
  zombie: {
    great: ['Ate it. Cried a bit. An ear came off. Worth it.'],
    fine: ['Good food. Nobody screamed when I came in, which was nice.'],
    left: ['Slower than me, and I drag one leg.'],
  },
  alien: {
    great: ['Invasion cancelled. You’re welcome, Earth.'],
    fine: ['Three out of my five mouths enjoyed it.'],
    left: ['Travelled 9 light years. Did not get food.'],
  },
  cyclops: {
    great: ['Two thumbs up. One eye wide open.'],
    fine: ['Looked good. I can’t judge distance, but it tasted close to great.'],
    left: ['I watched the clock the whole time. It’s all I can look at.'],
  },
  werewolf: {
    great: ['Ate outside, by choice, under a table. Superb.'],
    fine: ['Nice. Took a bone home. It was Tony’s.'],
    left: ['No food, so I chewed a stool. The stool was OK.'],
  },
  slime: {
    great: ['Absorbed the meal, the fork and the menu. All delicious.'],
    fine: ['It’s still floating in me if you want to see it.'],
    left: ['Dried out a bit while waiting. Now I’m a puddle with opinions.'],
  },
  skeleton: {
    great: ['Fell straight onto the floor. So tasty I ordered it again.'],
    fine: ['Good portion. Zero calories if you have zero body.'],
    left: ['Came in with skin.'],
  },
  witch: {
    great: ['Suspiciously good. Checked the kitchen for a cauldron. None.'],
    fine: ['Solid. My frog, who used to be a waiter, agrees.'],
    left: ['Hexed the soap. Good luck washing up.'],
  },
  critic: {
    great: ['I came to destroy this place. I have booked a table for Friday.'],
    fine: ['The chords were cooked. I am told that is the idea.'],
    left: ['A brave attempt. Bring a snack.'],
  },
};

const RATING: Record<Outcome, number> = { great: 5, fine: 3, left: 1 };

export interface Review {
  guest: Guest;
  name: string;
  stars: number;
  text: string;
}

const pick = <T>(from: readonly T[], random: () => number): T => from[Math.floor(random() * from.length)]!;

/** Something to say on the way out. */
export const quip = (v: Visit, random: () => number = Math.random): string => pick(QUIPS[v.guest][v.outcome], random);

/**
 * A few reviews of the shift, each from a different monster: the critic if
 * they came, then the most dramatic ones, with no two outcomes in a row if
 * there's a choice.
 */
export function reviewsOf(visits: readonly Visit[], max = 3, random: () => number = Math.random): Review[] {
  const latest = new Map<Guest, Visit>();
  visits.forEach((v) => latest.set(v.guest, v));
  const left = [...latest.values()].sort(() => random() - 0.5);
  const out: Visit[] = [];
  const take = (v: Visit | undefined) => {
    if (!v) return;
    out.push(v);
    left.splice(left.indexOf(v), 1);
  };
  take(left.find((v) => v.guest === 'critic'));
  while (out.length < max && left.length > 0) {
    const last = out[out.length - 1]?.outcome;
    take(left.find((v) => v.outcome !== last) ?? left[0]);
  }
  return out.map((v) => ({
    guest: v.guest,
    name: GUEST_NAMES[v.guest],
    stars: RATING[v.outcome],
    text: pick(REVIEWS[v.guest][v.outcome], random),
  }));
}

/** Kitchen ranks, by stars from all the shifts together. */
export const RANKS: readonly { stars: number; name: string }[] = [
  { stars: 0, name: 'Dishwasher' },
  { stars: 2, name: 'Potato peeler' },
  { stars: 5, name: 'Fry cook' },
  { stars: 9, name: 'Line cook' },
  { stars: 13, name: 'Sous chef' },
  { stars: 18, name: 'Head chef' },
  { stars: 24, name: 'Legend of the Underworld' },
];

export function rankOf(stars: number): { name: string; next: { name: string; need: number } | null } {
  const i = RANKS.reduce((best, r, j) => (stars >= r.stars ? j : best), 0);
  const next = RANKS[i + 1];
  return { name: RANKS[i]!.name, next: next ? { name: next.name, need: next.stars - stars } : null };
}
