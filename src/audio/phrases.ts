/**
 * Everything the app says out loud, in one place. Keeping the wording here
 * lets a script list every phrase so each one can be recorded with a natural
 * voice ahead of time (see scripts/make_voice.py). Phrases that weren't
 * recorded, like titles of imported songs, fall back to the device's voice.
 *
 * Fun mode swaps praise and feedback for kid-friendly slang. Lesson
 * instructions stay plain in both modes, so learning is never confusing.
 */
import { ALL_LESSONS } from '../content/course';
import { SONGS } from '../content/songs';
import { FROG_LEVELS, hopRule, hopWords } from '../music/frog';
import { CHEF_LEVELS, moodOf, type Order } from '../music/chef';
import { noteName } from '../music/notes';
import { bars } from '../music/practice';

/** Turn symbols into words a voice can say. */
export function spoken(text: string): string {
  return (
    text
      .replace(/([A-G])♯/g, '$1 sharp')
      .replace(/([A-G])♭/g, '$1 flat')
      // "D sharp (D sharp)" would be read twice.
      .replace(/\b([A-G] (?:sharp|flat)) \(\1\)/g, '$1')
      // "A sharp sign (♯)": the sign is there to look at, not to read out.
      .replace(/\s*\((?:♯|♭)\)/g, '')
      .replace(/–/g, ' to ')
      .replace(/…/g, '...')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/** Short, stable id for a phrase (FNV-1a hash of the spoken text). */
export function phraseKey(text: string): string {
  let h = 0x811c9dc5;
  const s = spoken(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Bar numbers as players count them: the upbeat (bar 0) counts as part of bar 1. */
export function barNumbers(from: number, to: number): [number, number] {
  const a = Math.max(1, from);
  return [a, Math.max(a, to)];
}

let fun = true;

/** Fun mode: slang, jokes and streak shout-outs. */
export function setFunMode(v: boolean): void {
  fun = v;
}

export function isFunMode(): boolean {
  return fun;
}

const FINGER_WORDS = ['thumb', 'finger 2', 'finger 3', 'finger 4', 'finger 5'];

const PRAISE: Record<number, string[]> = {
  0: ['Keep practising!', 'Nice try!'],
  1: ['You did it!', 'Good start!'],
  2: ['Great playing!', 'Super job!'],
  3: ['Amazing!', 'Perfect playing!', 'Superstar!'],
};

const FUN_PRAISE: Record<number, string[]> = {
  0: ['Oof! Run it back!', 'Nice try, bestie! Again?', 'Warm-up round! Go again.', 'Every pro starts here. One more?'],
  1: ['You did it! Lowkey awesome.', 'Respect! That counts!', 'Done and dusted!', 'Look at you go!'],
  2: ["Let's gooo!", 'That slapped!', 'Big W!', 'Smooth moves!', 'Those fingers are fast!'],
  3: [
    'You ate that!',
    'No cap, that was perfect!',
    'Absolute legend!',
    'GOAT behavior!',
    'Flawless. Totally flawless.',
    'Is this a concert? Because wow!',
  ],
};

/** Random pick, so fun mode doesn't say the same thing every time. Every option is recorded. */
let random = Math.random;
function oneOf(list: readonly string[]): string {
  return list[Math.floor(random() * list.length)]!;
}

/** A pick that's always the same for the same text, for phrases with too many combinations to record each way. */
function fixedOf(list: readonly string[], seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(h, 31) + seed.charCodeAt(i)) | 0;
  return list[(h >>> 0) % list.length]!;
}

/** Fun-mode openers for hints. Empty means no opener at all. */
const FUN_NUDGE = ['Psst!', 'Quick tip!', 'Hint!', 'Pro tip!', 'Little secret:', ''];
const nudge = (seed: string) => {
  const n = fixedOf(FUN_NUDGE, seed);
  return n ? `${n} ` : '';
};

/** Every fun-mode line that has more than one version. Plain mode always uses the first plain wording. */
const FUN = {
  practise: (which: string) => {
    const Which = which[0]!.toUpperCase() + which.slice(1);
    return [
      `Let's practise ${which}. Slow mode first!`,
      `Zoom in on ${which}. Nice and slow!`,
      `${Which} time! Slow and steady.`,
    ];
  },
  gotIt: [
    "You've got it! Now run the whole song!",
    'Sorted! Time for the whole song.',
    'That bit is yours now. Whole song, go!',
  ],
  findMore: (n: number) => ['Yesss!', 'Got one!', 'Boom!', 'Nice!'].map((w) => `${w} ${n} more…`),
  findAgain: [
    'Already found that one! Find a new one!',
    'Seen that one! Try a different one.',
    'Been there! Find another one.',
  ],
  findPraise: ['Yesss!', 'Nailed it!', 'Big brain!', "Let's go!", 'Found it!', 'Sharp eyes!', 'Bullseye!'],
  rhythmPass: ['That rhythm was a vibe!', 'Right on the beat!', 'Tick tock, you rock!', 'Steady as a drummer!'],
  rhythmFail: ['So close! Run it back.', 'Almost! Listen once more.', 'The beat ran away! Catch it again.'],
  higherRight: ['Big brain!', 'Super ears!', 'Spot on!', 'Yep!'],
  higherWrong: ['Plot twist!', 'Sneaky one!', 'Ooh, tricky!'],
  copyIntro: [
    'Copycat time! Listen, then play it back.',
    'Echo game! Listen, then play it back.',
    'Be my echo! Listen, then play it back.',
  ],
  copyWrong: ['Oops! Listen again.', 'Not that one! Listen again.', 'Hmm, close! Listen again.'],
  copyRight: ['Copy-paste perfect!', 'Your ears are elite!', 'Big W!', 'Perfect echo!', 'Exactly right!'],
  parrotRight: [
    'Squawk! Perfect echo!',
    'Pretty bird! One more note.',
    'Feather-tastic!',
    'Big W! One more note.',
    'Your ears are elite!',
  ],
  parrotWrong: ['Squawk! Lost a feather. Watch the keys!', 'Oops! One feather gone. Watch the keys this time.'],
  parrotOver: ['Out of feathers! That was epic.', 'All out of feathers! What a run.'],
  trainOut: ['Out of steam! Shovel in some coal and go again!', 'Choo choo, uh oh! Out of steam. One more go!'],
  frogRun: ['Golden pads! Read ahead and go, go, go!', 'Golden run! Look ahead and keep hopping!'],
};

/** Praise for a finished song. */
export function praiseFor(stars: number): string[] {
  return (fun ? FUN_PRAISE : PRAISE)[stars] ?? PRAISE[1]!;
}

/** Shout-outs for hitting notes in a row (fun mode only, shown not spoken). */
export const STREAKS: Record<number, string> = {
  5: '5 in a row!',
  10: '10 in a row! On fire!',
  15: '15! Unstoppable!',
  20: '20! Legendary!',
  30: '30! Are you even human?',
};

/** Kid-friendly jokes, mostly about music. */
export const JOKES: { setup: string; punchline: string }[] = [
  { setup: 'Why did the piano get locked out of its house?', punchline: 'It lost its keys!' },
  { setup: "What's a cat's favourite instrument?", punchline: 'The purr-cussion!' },
  { setup: 'Why did the music teacher need a ladder?', punchline: 'To reach the high notes!' },
  { setup: 'What do you call a cow that plays the piano?', punchline: 'A moo-sician!' },
  { setup: "What's a skeleton's favourite instrument?", punchline: 'The trom-bone!' },
  { setup: "What's a dinosaur's favourite kind of music?", punchline: 'Rock and roar!' },
  { setup: 'What part of a turkey is the most musical?', punchline: 'The drumstick!' },
  { setup: 'What kind of music are balloons scared of?', punchline: 'Pop music!' },
  { setup: "What's a ghost's favourite note?", punchline: 'Boo flat!' },
  { setup: 'How does a mermaid practise the piano?', punchline: 'She plays her scales!' },
  { setup: 'Why did the musician get sent to his room?', punchline: 'He was in treble!' },
  { setup: 'What do elves learn at school?', punchline: 'The elf-abet!' },
  { setup: "What's a frog's favourite instrument?", punchline: 'The hop-sichord!' },
  { setup: 'What kind of key opens a banana?', punchline: 'A mon-key!' },
];

export const say = {
  card: (c: { title: string; text: string }) => `${c.title}${/[.!?]$/.test(c.title) ? '' : '.'} ${c.text}`,
  songIntro: (title: string, intro: string | undefined, namesHidden: boolean) =>
    `${title}. ${intro ?? ''}${
      namesHidden
        ? fun
          ? ' You know this one, so the note names are hidden. Read the notes, you got this!'
          : ' You know this one, so the note names are hidden. Read the notes on the lines!'
        : ''
    }`,
  practise: (from: number, to: number) => {
    const [a, b] = barNumbers(from, to);
    const which = a === b ? `bar ${a}` : `bars ${a} and ${b}`;
    return fun ? oneOf(FUN.practise(which)) : `Let's practise ${which}. Slowly first.`;
  },
  get gotIt() {
    return fun ? oneOf(FUN.gotIt) : "You've got it! Now try the whole song.";
  },
  fingerHint: (finger: number, note: string) => {
    const text = `Try ${FINGER_WORDS[finger - 1]} on ${note}`;
    return fun ? nudge(text) + text : text;
  },
  lookFor: (notes: string[]) => {
    const text = `Look for ${notes.join(' and ')}. ${notes.length > 1 ? 'Press them together.' : ''}`;
    return fun ? nudge(text) + text : text;
  },

  findMore: (n: number) => (fun ? oneOf(FUN.findMore(n)) : `Yes! ${n} more…`),
  get findAgain() {
    return fun ? oneOf(FUN.findAgain) : 'You found that one already. Find a different one!';
  },
  get findPraise() {
    return fun ? FUN.findPraise : ['Great!', 'You got it!', 'Brilliant!', 'Yes!'];
  },

  rhythmIntro: {
    beat: 'Tap any key on every click. Keep it steady, like a heartbeat.',
    copy: 'Listen to the rhythm, then tap it back. Any key works.',
  },
  get rhythmPass() {
    return fun ? oneOf(FUN.rhythmPass) : 'Great rhythm!';
  },
  get rhythmFail() {
    return fun ? oneOf(FUN.rhythmFail) : 'Nearly! Listen again and have another go.';
  },
  higherIntro: 'Listen to two notes. Is the second note higher, or lower?',
  higherAnswer: (correct: boolean, higher: boolean) => {
    const dir = higher ? 'higher' : 'lower';
    if (fun) return `${oneOf(correct ? FUN.higherRight : FUN.higherWrong)} It went ${dir}.`;
    return `${correct ? 'Yes!' : 'Not quite.'} The second note was ${dir}.`;
  },
  get copyIntro() {
    return fun ? oneOf(FUN.copyIntro) : 'Listen to the notes, then play them back.';
  },
  get copyWrong() {
    return fun ? oneOf(FUN.copyWrong) : 'Not quite. Listen again!';
  },
  get copyRight() {
    return fun ? FUN.copyRight : ['Yes!', 'Perfect copy!', 'Well done!'];
  },
  parrotIntro: "Hi, I'm Echo the parrot! I sing a tune, then you copy it. Each time, my tune gets one note longer.",
  get parrotRight() {
    return fun ? FUN.parrotRight : ['Yes! One more note.', 'Well done! One more note.', 'Perfect! One more note.'];
  },
  get parrotWrong() {
    return fun ? oneOf(FUN.parrotWrong) : 'Oops! You lost a feather. Listen again, and watch the keys.';
  },
  get parrotOver() {
    return fun ? oneOf(FUN.parrotOver) : 'Out of feathers! Great game.';
  },
  get parrotRecord() {
    return fun ? 'New high score! Legendary!' : 'That is a new record!';
  },
  trainIntro:
    "All aboard! You're the train driver. Each time the chimney comes to a bell, press any key. Puff, puff, puff, nice and steady!",
  /** What's new on each Train Driver journey, by level id. */
  trainTips: {
    meadow: 'Press any key each time the chimney reaches a bell. Listen to the click, and keep it steady.',
    hills: 'Tunnels ahead! It goes dark and the click stops. Keep your beat going, just the same.',
    snow: 'This train is slow. Wait for each bell. Going slowly is harder than it looks!',
    harbour: 'Some bells are far apart here. Press once, then wait for two whole beats.',
    waltz: 'This tune counts in threes. One, two, three. One, two, three.',
    mist: "It's misty! You only see and hear the first beat of each bar. Count the others yourself.",
    canyon: 'Watch for the little bells. They mean two quick puffs in every beat.',
    night: 'The night mail! Long, dark tunnels, and no click to help. Trust the beat inside you.',
  } as Record<string, string>,
  get trainOut() {
    return fun ? oneOf(FUN.trainOut) : 'Out of steam! Have another go, nice and steady.';
  },
  frogIntro:
    'This is Pip the frog! Pip crosses the pond by hopping from note to note. You play the note where Pip should land.',
  frogTeach: (teach: string) => teach,
  /** The hop to play, called out as the frog lands: "Skip up!" */
  frogCue: (words: string) => `${words}!`,
  frogRule: (rule: string) => rule,
  get frogRun() {
    return fun ? oneOf(FUN.frogRun) : 'Golden pads! Look ahead and keep hopping.';
  },
  frogSunk: 'Splash! That pad sank. Hop a little sooner.',
  chefIntro: 'Welcome to your kitchen, chef! Customers order a chord, and you cook it by playing its notes together.',
  /** What a customer says at the counter. */
  chefOrder: (o: Order) => {
    if (o.kind === 'mood') return `Something ${moodOf(o.chord)}, please!`;
    if (o.kind === 'ear') return 'Guess what I’m humming!';
    return o.bass ? `${o.chord.name}, with ${o.bass.name} at the bottom, please!` : `${o.chord.name}, please!`;
  },
  chefCritic: 'The food critic is here! Cook the whole menu, one chord at a time.',
  chefClosed: 'The kitchen is closing early today. Every chef burns a few. Have another go!',
  ghost: {
    intro: "Two rules. Don't wake them. And if something gets in your way, hit a key like you mean it.",
    checkSoft: 'First, show me quiet. Four notes, as soft as you can.',
    checkLoud: 'Now four loud ones. Properly loud.',
    checkDone: 'Got it. Now I know what quiet and loud mean for you.',
    checkClose: 'Those were basically the same. Softer on the soft ones, and much bigger on the loud ones.',
    lost: 'And that was your last battery. You live here now.',
    /** Getting out, by stars. */
    won: {
      1: 'You got out. Barely.',
      2: 'Not bad. The house is annoyed with you.',
      3: "Flawless. Now they're telling scary stories about you.",
    } as Record<number, string>,
    level: {
      hall: "They're all asleep, so play softly to get past. When something blocks the way, play loud and it's gone.",
      library:
        "The house is listening in here. When it opens its eye, don't play a thing. Not one note. Wait for it to close.",
      kitchen: 'These doors want a proper knock. Too soft and they ignore you. Too loud, and they take it personally.',
      gallery:
        'They hate the light. Start really soft, then hit each note harder than the last, and the lamps come on.',
      nursery: "That's Dolly. She won't stop screaming. Start loud, then make each note softer, until she does.",
      surprise:
        'In seventeen ninety-two, Haydn hid a jump scare in a concert. Play the whole tune softly. Then hit the last note as hard as you can.',
      attic: "Everything is awake up here, and it's all mixed up. Read the sign before you touch a key.",
      king: "This is the King's hall. Sneak in as softly as you can. Then get louder, and louder, and bring the roof down.",
    } as Record<string, string>,
  },
  get done() {
    return fun
      ? {
          rhythm: { title: 'Rhythm unlocked!', text: 'You kept the beat like a pro.' },
          higher: { title: 'Super ears!', text: 'You can hear high and low notes.' },
          copy: { title: 'Copy champion!', text: 'Your ears are elite.' },
          find: { title: 'You found them all!', text: 'Big brain energy.' },
        }
      : {
          rhythm: { title: 'Brilliant rhythm!', text: 'You kept a steady beat.' },
          higher: { title: 'Great listening!', text: 'You can hear high and low notes.' },
          copy: { title: 'Great copying!', text: 'Your ears are getting really good.' },
          find: { title: 'Well done!', text: 'You found them all.' },
        };
  },
  doneLine: (d: { title: string; text: string }) => `${d.title} ${d.text}`,
  jokeIntro: 'Joke time!',

  setup: {
    sound: 'Welcome! First, let’s check the sound. Press the big button.',
    input: 'How will you play?',
    posture: 'Last thing. Here’s how to sit like a pianist.',
    itWorks: 'It works!',
    pressAny: 'Press any key on your keyboard.',
    playC: 'Play middle C on your piano.',
    tapAny: 'Tap any key.',
  },
  voiceTest: 'Hi! This is how loud my voice will be.',
  jamIntro: 'Pick a style, then just start playing. The band will listen and join in!',
};

/** Every version a randomly-picked phrase can come out as (runs it once per option). */
function everyVersion(f: () => string): string[] {
  const out: string[] = [];
  try {
    // No list has more than 16 options; step through each slot in turn.
    for (let i = 0; i < 16; i++) {
      random = () => (i + 0.5) / 16;
      out.push(f());
    }
  } finally {
    random = Math.random;
  }
  return [...new Set(out)];
}

/** Every phrase the built-in lessons can say, in both modes, for recording. */
export function allPhrases(): string[] {
  const out = new Set<string>();
  const add = (t: string) => out.add(spoken(t));
  const wasFun = fun;

  for (const mode of [false, true]) {
    fun = mode;
    for (const lesson of ALL_LESSONS) {
      for (const step of lesson.steps) {
        if (step.kind === 'cards') step.cards.forEach((c) => add(say.card(c)));
        if (step.kind === 'find')
          step.prompts.forEach((p) => {
            add(p.text);
            add(p.hint);
          });
        if (step.kind === 'play') {
          const song = SONGS[step.song];
          if (!song) continue;
          add(say.songIntro(song.title, step.intro, false));
          add(say.songIntro(song.title, step.intro, true));
        }
      }
    }

    // Hints for every note in every song, and every chord that's played together.
    const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
    for (const n of names) {
      add(say.lookFor([n]));
      for (let f = 1; f <= 5; f++) add(say.fingerHint(f, n));
    }
    for (const song of Object.values(SONGS)) {
      const byStart = new Map<number, number[]>();
      song.notes.forEach((n) => byStart.set(n.start, [...(byStart.get(n.start) ?? []), n.midi]));
      for (const group of byStart.values()) if (group.length > 1) add(say.lookFor(group.map(noteName)));
      const count = bars(song).length;
      for (let b = 0; b <= count; b++) {
        everyVersion(() => say.practise(b, b)).forEach(add);
        everyVersion(() => say.practise(b, b + 1)).forEach(add);
      }
    }

    const all = (f: () => string) => everyVersion(f).forEach(add);
    all(() => say.gotIt);
    for (let s = 0; s <= 3; s++) praiseFor(s).forEach(add);
    for (let n = 1; n <= 5; n++) all(() => say.findMore(n));
    all(() => say.findAgain);
    say.findPraise.forEach(add);
    add(say.rhythmIntro.beat);
    add(say.rhythmIntro.copy);
    all(() => say.rhythmPass);
    all(() => say.rhythmFail);
    add(say.higherIntro);
    for (const c of [true, false]) for (const h of [true, false]) all(() => say.higherAnswer(c, h));
    all(() => say.copyIntro);
    all(() => say.copyWrong);
    say.copyRight.forEach(add);
    add(say.parrotIntro);
    say.parrotRight.forEach(add);
    all(() => say.parrotWrong);
    all(() => say.parrotOver);
    add(say.parrotRecord);
    add(say.trainIntro);
    Object.values(say.trainTips).forEach(add);
    all(() => say.trainOut);
    all(() => say.frogRun);
    Object.values(say.done).forEach((d) => add(say.doneLine(d)));
  }
  fun = wasFun;

  add(say.jokeIntro);
  JOKES.forEach((j) => {
    add(j.setup);
    add(j.punchline);
  });
  Object.values(say.setup).forEach(add);
  add(say.voiceTest);
  add(say.jamIntro);
  add(say.frogIntro);
  add(say.frogSunk);
  for (const level of FROG_LEVELS) {
    add(say.frogTeach(level.teach));
    for (const size of level.sizes) {
      add(say.frogRule(hopRule(size, level.unit)));
      for (const up of [true, false]) add(say.frogCue(hopWords({ size, up }, level.unit)));
    }
  }
  add(say.chefIntro);
  add(say.chefCritic);
  add(say.chefClosed);
  for (const level of CHEF_LEVELS) {
    add(level.lesson);
    level.orders.forEach((o) => add(say.chefOrder(o)));
  }
  const { level: ghostLevels, won: ghostWon, ...ghostLines } = say.ghost;
  [ghostLines, ghostWon, ghostLevels].flatMap((l) => Object.values(l)).forEach(add);
  return [...out];
}
