/**
 * The course: units of short lessons, starting from "what is a piano key".
 * Each lesson is a few steps: picture cards, a key-finding game, or a play-along.
 */
import type { Practice } from '../music/engine';

export interface Card {
  title: string;
  text: string;
  /** Keyboard picture: keys to highlight (MIDI) and the range to draw. */
  keys?: { low: number; high: number; highlight: number[]; labels?: boolean };
  /** Show the finger-number hands picture. */
  hands?: boolean;
  /** Notes drawn on a staff (MIDI), with optional lengths in beats. */
  staff?: { notes: number[]; durs?: number[] };
}

export interface FindPrompt {
  text: string;
  /** Pitch classes that count (0 = C … 11 = B), or exact MIDI notes with `exact`. */
  accept: number[];
  exact?: boolean;
  /**
   * Build a chord: every pitch class in `accept` must be played, together or one
   * at a time (so it works with one finger and with the microphone).
   */
  chord?: boolean;
  /** How many times to find it. With `distinct`, each must be in a different place. */
  count?: number;
  distinct?: boolean;
  /** Shown after a wrong key. */
  hint: string;
}

export type Step =
  | { kind: 'cards'; cards: Card[] }
  | { kind: 'find'; prompts: FindPrompt[] }
  | { kind: 'play'; song: string; practice?: Practice; intro?: string; names?: boolean }
  | { kind: 'rhythm'; game: 'beat' | 'copy'; patterns: string[]; bpm: number }
  | { kind: 'ear'; game: 'higher' | 'copy'; rounds: number; pool: number[]; length?: number; minGap?: number };

export interface Lesson {
  id: string;
  title: string;
  emoji: string;
  steps: Step[];
}

export interface Unit {
  id: string;
  title: string;
  blurb: string;
  lessons: Lesson[];
}

const C = [0];
const TWO_BLACK = [1, 3];
const THREE_BLACK = [6, 8, 10];

export const COURSE: Unit[] = [
  {
    id: 'meet',
    title: 'Meet the Piano',
    blurb: 'Find your way around the keys.',
    lessons: [
      {
        id: 'black-keys',
        title: 'Black Key Groups',
        emoji: '🔍',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Hello, piano!',
                text: 'A piano has white keys and black keys. Keys on the left sound low, like a bear. Keys on the right sound high, like a bird.',
                keys: { low: 48, high: 72, highlight: [] },
              },
              {
                title: 'Groups of two',
                text: 'Look at the black keys. Some sit together in groups of TWO.',
                keys: { low: 48, high: 72, highlight: [49, 51, 61, 63] },
              },
              {
                title: 'Groups of three',
                text: 'The others sit together in groups of THREE. Two, three, two, three… all the way along!',
                keys: { low: 48, high: 72, highlight: [54, 56, 58, 66, 68, 70] },
              },
            ],
          },
          {
            kind: 'find',
            prompts: [
              {
                text: 'Press a black key in a group of TWO',
                accept: TWO_BLACK,
                count: 3,
                hint: 'Look for two black keys sitting side by side.',
              },
              {
                text: 'Now press a black key in a group of THREE',
                accept: THREE_BLACK,
                count: 3,
                hint: 'Look for three black keys sitting side by side.',
              },
            ],
          },
        ],
      },
      {
        id: 'find-c',
        title: 'Finding C',
        emoji: '🏠',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Meet C',
                text: 'C is the white key just to the LEFT of the two black keys. It’s like the two black keys are its roof.',
                keys: { low: 48, high: 72, highlight: [48, 60, 72], labels: true },
              },
              {
                title: 'Middle C',
                text: 'There are lots of Cs. The one nearest the middle of the piano is called Middle C. It’s home base!',
                keys: { low: 48, high: 72, highlight: [60], labels: true },
              },
            ],
          },
          {
            kind: 'find',
            prompts: [
              { text: 'Press a C', accept: C, count: 3, distinct: true, hint: 'C is just left of the TWO black keys.' },
              {
                text: 'Now find Middle C',
                accept: [60],
                exact: true,
                hint: 'It’s the C closest to the middle. Look for the little dot.',
              },
            ],
          },
        ],
      },
      {
        id: 'fingers',
        title: 'Finger Numbers',
        emoji: '✋',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Every finger has a number',
                text: 'Thumbs are 1. Pointer fingers are 2. Middle fingers are 3, then 4, and little fingers are 5. Wiggle each one as you count!',
                hands: true,
              },
              {
                title: 'Curve your fingers',
                text: 'Make your hand round, like you’re holding a bubble. Play with the tips of your fingers, not flat.',
                hands: true,
              },
            ],
          },
          {
            kind: 'play',
            song: 'thumb-c',
            intro: 'Put your right thumb (1) on Middle C. Press it when the note reaches the keys.',
          },
        ],
      },
      {
        id: 'high-low',
        title: 'High or Low?',
        emoji: '',
        steps: [{ kind: 'ear', game: 'higher', rounds: 6, pool: [48, 52, 55, 60, 64, 67, 72, 76, 79], minGap: 7 }],
      },
      {
        id: 'keep-beat',
        title: 'Keep the Beat',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Music has a beat',
                text: 'A beat is like a heartbeat: steady, and it never stops. Clap or tap along with the clicks.',
              },
            ],
          },
          { kind: 'rhythm', game: 'beat', patterns: ['q q q q | q q q q', 'q q q q | q q q q'], bpm: 84 },
        ],
      },
      {
        id: 'd-and-e',
        title: 'D and E',
        emoji: '🎈',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'The musical alphabet',
                text: 'Piano notes use just seven letters: A B C D E F G. After G it starts again at A.',
                keys: { low: 60, high: 71, highlight: [60, 62, 64, 65, 67, 69, 71], labels: true },
              },
              {
                title: 'D lives in the middle',
                text: 'D is the white key in between the two black keys. E is just to the right of them.',
                keys: { low: 60, high: 71, highlight: [62, 64], labels: true },
              },
            ],
          },
          {
            kind: 'find',
            prompts: [
              { text: 'Press a D', accept: [2], count: 3, distinct: true, hint: 'D is in between the TWO black keys.' },
              {
                text: 'Press an E',
                accept: [4],
                count: 3,
                distinct: true,
                hint: 'E is to the right of the TWO black keys.',
              },
            ],
          },
          {
            kind: 'play',
            song: 'c-d-e',
            intro: 'Thumb (1) on Middle C, finger 2 on D, finger 3 on E. Watch the numbers on the notes!',
          },
        ],
      },
    ],
  },
  {
    id: 'right-hand',
    title: 'Right Hand Songs',
    blurb: 'Your first real songs with five fingers on C D E F G.',
    lessons: [
      {
        id: 'hot-cross-buns',
        title: 'Hot Cross Buns',
        emoji: '🥯',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Long and short notes',
                text: 'Short bars mean quick notes. Long bars mean hold the key down longer. Count along: 1, 2!',
                keys: { low: 60, high: 76, highlight: [60, 62, 64], labels: true },
              },
            ],
          },
          { kind: 'play', song: 'hot-cross-buns', intro: 'Fingers 3, 2, 1 on E, D, C.' },
        ],
      },
      {
        id: 'long-short',
        title: 'Long and Short',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Ta and too',
                text: 'A short note lasts one beat. Say “ta”. A long note lasts two beats. Say a long “too-oo” and hold it.',
                staff: { notes: [64, 64, 64], durs: [1, 1, 2] },
              },
            ],
          },
          { kind: 'rhythm', game: 'copy', patterns: ['q q h', 'h q q', 'q q q q', 'q h q', 'h h'], bpm: 84 },
        ],
      },
      {
        id: 'mary',
        title: 'Mary Had a Little Lamb',
        emoji: '🐑',
        steps: [{ kind: 'play', song: 'mary', intro: 'This song uses G too. That’s your little finger, 5!' }],
      },
      {
        id: 'copy-me',
        title: 'Copy Me',
        emoji: '',
        steps: [{ kind: 'ear', game: 'copy', rounds: 5, pool: [60, 62, 64], length: 3 }],
      },
      {
        id: 'f-and-g',
        title: 'F and G',
        emoji: '🌳',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'C position',
                text: 'Put one finger on each key: thumb on C, then D, E, F, and little finger on G. This is called C position.',
                keys: { low: 60, high: 76, highlight: [60, 62, 64, 65, 67], labels: true },
              },
              {
                title: 'F and G',
                text: 'F is just left of the THREE black keys. G is right next to it.',
                keys: { low: 60, high: 76, highlight: [65, 67], labels: true },
              },
            ],
          },
          {
            kind: 'find',
            prompts: [
              {
                text: 'Press an F',
                accept: [5],
                count: 2,
                distinct: true,
                hint: 'F is just left of the THREE black keys.',
              },
              { text: 'Press a G', accept: [7], count: 2, distinct: true, hint: 'G is right after F.' },
              { text: 'Press C', accept: C, hint: 'Left of the TWO black keys.' },
              { text: 'Press E', accept: [4], hint: 'Right of the TWO black keys.' },
              { text: 'Press G', accept: [7], hint: 'Inside the THREE black keys, second white key.' },
              { text: 'Press D', accept: [2], hint: 'In between the TWO black keys.' },
              { text: 'Press F', accept: [5], hint: 'Left of the THREE black keys.' },
            ],
          },
          { kind: 'play', song: 'five-finger-walk' },
        ],
      },
      {
        id: 'au-clair',
        title: 'Au Clair de la Lune',
        emoji: '🌙',
        steps: [{ kind: 'play', song: 'au-clair', intro: 'A gentle French song about the moon.' }],
      },
      {
        id: 'reading',
        title: 'Reading Music',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Notes live on a staff',
                text: 'Music is written on five lines called a staff. The higher a note sits, the higher it sounds.',
                staff: { notes: [60, 62, 64, 65, 67, 69, 71, 72] },
              },
              {
                title: 'Middle C has its own little line',
                text: 'Middle C sits on a short line under the staff. D hangs just below the bottom line. E sits on the bottom line.',
                staff: { notes: [60, 62, 64] },
              },
              {
                title: 'Line, space, line, space',
                text: 'Each step up the piano is one step up the staff: from a line to a space, then a space to a line.',
                staff: { notes: [60, 62, 64, 65, 67] },
              },
              {
                title: 'Long notes look different',
                text: 'A filled-in note is one beat. A hollow note with a stick is two beats. A hollow note on its own is four beats.',
                staff: { notes: [64, 64, 64], durs: [1, 2, 4] },
              },
            ],
          },
          {
            kind: 'play',
            song: 'five-finger-walk',
            names: false,
            intro: 'No letters this time! Read the notes on the staff at the top.',
          },
        ],
      },
      { id: 'ode-to-joy', title: 'Ode to Joy', emoji: '🎻', steps: [{ kind: 'play', song: 'ode-to-joy' }] },
      { id: 'lightly-row', title: 'Lightly Row', emoji: '🚣', steps: [{ kind: 'play', song: 'lightly-row' }] },
      { id: 'jingle-bells', title: 'Jingle Bells', emoji: '🔔', steps: [{ kind: 'play', song: 'jingle-bells' }] },
      {
        id: 'saints',
        title: 'When the Saints',
        emoji: '🎺',
        steps: [{ kind: 'play', song: 'saints', intro: 'This song starts with a rest. Wait for it!' }],
      },
    ],
  },
  {
    id: 'fresh',
    title: 'Fresh Tracks',
    blurb: 'Brand-new songs made for PianoPath. Pick a beat and turn it up!',
    lessons: [
      {
        id: 'pizza-party',
        title: 'Pizza Party',
        emoji: '',
        steps: [
          {
            kind: 'play',
            song: 'pizza-party',
            intro: 'Extra cheese, extra beat! Try the Pop or Dance beat with this one.',
          },
        ],
      },
      {
        id: 'slime-time',
        title: 'Slime Time',
        emoji: '',
        steps: [{ kind: 'play', song: 'slime-time', intro: 'Squishy quick notes! Say ti-ti for the fast ones.' }],
      },
      {
        id: 'rocket-launch',
        title: 'Rocket Launch',
        emoji: '',
        steps: [{ kind: 'play', song: 'rocket-launch', intro: 'Climb up to G, then count down for blast off!' }],
      },
      {
        id: 'boss-level',
        title: 'Boss Level',
        emoji: '',
        steps: [
          {
            kind: 'play',
            song: 'boss-level',
            intro: 'Final boss music! Try the Hip-hop beat and play it like a video game.',
          },
        ],
      },
    ],
  },
  {
    id: 'left-hand',
    title: 'Left Hand',
    blurb: 'Your other hand joins in, lower down the piano.',
    lessons: [
      {
        id: 'lh-position',
        title: 'Left Hand C Position',
        emoji: '🫲',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Left hand numbers',
                text: 'Your left hand has numbers too. The thumb is still 1 and the little finger is still 5.',
                hands: true,
              },
              {
                title: 'Left hand C position',
                text: 'Find the C below Middle C. Put your left LITTLE finger (5) on it. Then 4 on D, 3 on E, 2 on F and thumb on G.',
                keys: { low: 48, high: 64, highlight: [48, 50, 52, 53, 55], labels: true },
              },
            ],
          },
          { kind: 'play', song: 'lh-walk', intro: 'Left hand only. Start with your thumb on G.' },
        ],
      },
      {
        id: 'quick-notes',
        title: 'Quick Notes',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Ti-ti',
                text: 'Two quick notes can share one beat. Say “ti-ti”. Ta, ta, ti-ti, ta!',
                staff: { notes: [67, 67, 67, 67, 67], durs: [1, 1, 0.5, 0.5, 1] },
              },
            ],
          },
          { kind: 'rhythm', game: 'copy', patterns: ['q q e e q', 'e e q e e q', 'q e e h', 'e e e e h'], bpm: 76 },
        ],
      },
      {
        id: 'lh-buns',
        title: 'Buns for the Left Hand',
        emoji: '🧁',
        steps: [{ kind: 'play', song: 'lh-hot-cross-buns', intro: 'You know this one! Now with your left hand.' }],
      },
      {
        id: 'echo',
        title: 'Echo Game',
        emoji: '🗣️',
        steps: [
          {
            kind: 'play',
            song: 'echo',
            intro: 'Right hand plays, then left hand copies it. Keep both hands in C position.',
          },
        ],
      },
      {
        id: 'copy-me-2',
        title: 'Copy Me: Five Notes',
        emoji: '',
        steps: [{ kind: 'ear', game: 'copy', rounds: 5, pool: [60, 62, 64, 65, 67], length: 4 }],
      },
      {
        id: 'dino-stomp',
        title: 'Dino Stomp',
        emoji: '',
        steps: [
          {
            kind: 'play',
            song: 'dino-stomp',
            intro: 'Left hand only. Stomp, stomp, stomp, rest! Play it big and heavy.',
          },
        ],
      },
    ],
  },
  {
    id: 'both-hands',
    title: 'Both Hands',
    blurb: 'Melody in the right hand, long notes in the left.',
    lessons: [
      {
        id: 'mary-both',
        title: 'Mary, Both Hands',
        emoji: '🐑',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Two hands together',
                text: 'Your left hand plays long, low notes while your right hand plays the tune. Try one hand at a time first using the Hands button!',
                keys: { low: 48, high: 67, highlight: [48, 55, 60, 62, 64], labels: true },
              },
            ],
          },
          { kind: 'play', song: 'mary-both', practice: 'both' },
        ],
      },
      { id: 'ode-both', title: 'Ode to Joy, Both Hands', emoji: '🎻', steps: [{ kind: 'play', song: 'ode-both' }] },
      {
        id: 'twinkle',
        title: 'Twinkle Twinkle',
        emoji: '⭐',
        steps: [
          {
            kind: 'play',
            song: 'twinkle',
            intro: 'The A is one step past G. Stretch your little finger (5) over to reach it!',
          },
        ],
      },
      {
        id: 'saints-both',
        title: 'The Saints, Both Hands',
        emoji: '🎺',
        steps: [{ kind: 'play', song: 'saints-both' }],
      },
      {
        id: 'victory-dance',
        title: 'Victory Dance',
        emoji: '',
        steps: [
          {
            kind: 'play',
            song: 'victory-dance',
            intro: 'You made it this far, so celebrate! Both hands, Dance beat on.',
          },
        ],
      },
    ],
  },
  {
    id: 'scales',
    title: 'Scales',
    blurb: 'Climb up and down the piano like stairs, with a clever thumb trick.',
    lessons: [
      {
        id: 'half-whole',
        title: 'Half Steps and Whole Steps',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'A half step',
                text: 'A half step is the very next key, black or white. C to C sharp is a half step. E to F is a half step too, because there’s no black key in between.',
                keys: { low: 60, high: 67, highlight: [60, 61, 64, 65], labels: true },
              },
              {
                title: 'A whole step',
                text: 'A whole step is two half steps. You skip one key and land on the next one. C to D is a whole step. So is E to F sharp.',
                keys: { low: 60, high: 67, highlight: [60, 62, 64, 66], labels: true },
              },
            ],
          },
          {
            kind: 'find',
            prompts: [
              {
                text: 'Press the key a half step up from C',
                accept: [1],
                hint: 'Go to the very next key on the right of C. It’s a black key!',
              },
              {
                text: 'Press the key a half step up from E',
                accept: [5],
                hint: 'There’s no black key after E, so the very next key is F.',
              },
              {
                text: 'Press the key a whole step up from C',
                accept: [2],
                hint: 'Skip the black key next to C, and land on D.',
              },
              {
                text: 'Press the key a whole step up from E',
                accept: [6],
                hint: 'Skip F, then land on the black key just after it.',
              },
              {
                text: 'Press the key a whole step down from A',
                accept: [7],
                hint: 'Go left this time. Skip the black key and land on G.',
              },
            ],
          },
        ],
      },
      {
        id: 'thumb-tuck',
        title: 'The Thumb Tuck',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'More notes than fingers',
                text: 'A scale has eight notes, but you only have five fingers. The trick is to tuck your thumb under your hand!',
                hands: true,
              },
              {
                title: 'Tuck it under',
                text: 'Play C, D, E with fingers 1, 2, 3. Then slide your thumb under your fingers to play F. Your hand moves along with it.',
                keys: { low: 60, high: 72, highlight: [60, 62, 64, 65], labels: true },
              },
              {
                title: 'Coming back down',
                text: 'On the way down, play F with your thumb. Then cross finger 3 over the top to play E. Keep your wrist still and smooth.',
                keys: { low: 60, high: 72, highlight: [65, 64], labels: true },
              },
            ],
          },
          {
            kind: 'play',
            song: 'thumb-tuck',
            intro: 'Watch the finger numbers. When you see thumb (1) on F, tuck it under!',
          },
        ],
      },
      {
        id: 'c-scale',
        title: 'C Major Scale',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'A scale is like stairs',
                text: 'A scale walks up the keys one step at a time. The C major scale starts on C and uses only white keys: C D E F G A B C.',
                keys: { low: 60, high: 72, highlight: [60, 62, 64, 65, 67, 69, 71, 72], labels: true },
              },
              {
                title: 'The secret pattern',
                text: 'Every major scale uses the same steps: whole, whole, half, whole, whole, whole, half. In C, the half steps are E to F and B to C.',
                keys: { low: 60, high: 72, highlight: [64, 65, 71, 72], labels: true },
              },
              {
                title: 'Scales on the staff',
                text: 'On the staff, a scale climbs like stairs: line, space, line, space, all the way up.',
                staff: { notes: [60, 62, 64, 65, 67, 69, 71, 72] },
              },
              {
                title: 'Fingers for the scale',
                text: 'Right hand: 1 2 3, tuck your thumb, then 1 2 3 4 5. Coming down: 5 4 3 2 1, cross 3 over, then 3 2 1.',
                keys: { low: 60, high: 72, highlight: [60, 65], labels: true },
              },
            ],
          },
          { kind: 'play', song: 'c-scale', intro: 'Up the stairs and back down again. Smooth and even!' },
        ],
      },
      {
        id: 'c-scale-lh',
        title: 'Left Hand Scale',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'The left hand goes the other way',
                text: 'Start with your little finger (5) on the C below Middle C. Play 5 4 3 2 1 up to G. Then cross finger 3 over your thumb to play A, and finish with 2 and 1.',
                keys: { low: 48, high: 60, highlight: [48, 55, 57, 60], labels: true },
              },
              {
                title: 'Coming down',
                text: 'On the way down, play 1 2 3. Then tuck your thumb under to play G, and finish with 2 3 4 5.',
                keys: { low: 48, high: 60, highlight: [55, 57], labels: true },
              },
            ],
          },
          { kind: 'play', song: 'c-scale-lh', intro: 'Left hand only. Cross finger 3 over on the way up!' },
        ],
      },
      {
        id: 'scale-copy',
        title: 'Copy Me: Scale Notes',
        emoji: '',
        steps: [{ kind: 'ear', game: 'copy', rounds: 5, pool: [60, 62, 64, 65, 67, 69, 71, 72], length: 3 }],
      },
      {
        id: 'joy-world',
        title: 'Joy to the World',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'A song made of a scale',
                text: 'This famous carol starts with a whole C major scale going down! Start with finger 5 on the high C.',
                staff: { notes: [72, 71, 69, 67, 65, 64, 62, 60] },
              },
            ],
          },
          {
            kind: 'play',
            song: 'joy-world',
            intro: 'Down the scale from high C. Cross finger 3 over your thumb after F.',
          },
        ],
      },
      {
        id: 'g-scale',
        title: 'G Major Scale',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'A scale can start anywhere',
                text: 'You can start a major scale on any key. Just follow the secret pattern: whole, whole, half, whole, whole, whole, half.',
                keys: { low: 67, high: 79, highlight: [67, 69, 71, 72, 74, 76, 78, 79], labels: true },
              },
              {
                title: 'G major needs F sharp',
                text: 'Starting on G, the pattern lands on F sharp instead of F. That’s the black key just right of F. Every other note is white.',
                keys: { low: 67, high: 79, highlight: [78], labels: true },
              },
            ],
          },
          {
            kind: 'find',
            prompts: [
              {
                text: 'Press an F sharp',
                accept: [6],
                count: 2,
                distinct: true,
                hint: 'F sharp is the black key just right of F. It’s the first one in the group of three.',
              },
              { text: 'Now press G', accept: [7], hint: 'G is just right of F sharp.' },
            ],
          },
          {
            kind: 'play',
            song: 'g-scale',
            intro: 'Same fingers as C major. Use finger 4 for F sharp.',
          },
        ],
      },
      {
        id: 'minor-scale',
        title: 'A Minor Scale',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Major sounds happy, minor sounds sad',
                text: 'The A minor scale uses the same white keys as C major, but it starts on A. Listen: it sounds a bit sad, or spooky!',
                keys: { low: 57, high: 69, highlight: [57, 59, 60, 62, 64, 65, 67, 69], labels: true },
              },
              {
                title: 'A different pattern',
                text: 'Minor scales use a different pattern: whole, half, whole, whole, half, whole, whole. The half steps come sooner.',
                keys: { low: 57, high: 69, highlight: [59, 60, 64, 65], labels: true },
              },
            ],
          },
          {
            kind: 'play',
            song: 'a-minor-scale',
            intro: 'Thumb on the A below Middle C. Same fingers as C major!',
          },
        ],
      },
      {
        id: 'spooky-stairs',
        title: 'Spooky Stairs',
        emoji: '',
        steps: [
          {
            kind: 'play',
            song: 'spooky-stairs',
            intro: 'Creep up and down the A minor scale. Something is waiting at the top of the stairs!',
          },
        ],
      },
      {
        id: 'mirror-scale',
        title: 'Mirror Scale',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Both hands, like a mirror',
                text: 'Put both thumbs on Middle C. Your right hand walks up and your left hand walks down. Both hands use the same finger numbers at the same time!',
                keys: { low: 48, high: 72, highlight: [48, 60, 72], labels: true },
              },
            ],
          },
          {
            kind: 'play',
            song: 'contrary-scale',
            practice: 'both',
            intro: 'Both thumbs start on Middle C. Tuck at the same time!',
          },
        ],
      },
      {
        id: 'scale-both',
        title: 'Scales, Hands Together',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'The big challenge',
                text: 'Now both hands go the same way, one C apart. The tricky part: the hands tuck and cross at different times. Go slowly, and try each hand alone first.',
                keys: { low: 48, high: 72, highlight: [48, 60, 72], labels: true },
              },
            ],
          },
          {
            kind: 'play',
            song: 'scale-both',
            practice: 'both',
            intro: 'Slow and steady. You can turn the speed down!',
          },
        ],
      },
    ],
  },
  {
    id: 'chords',
    title: 'Chords',
    blurb: 'Play three notes at once and make big, full sounds.',
    lessons: [
      {
        id: 'first-chord',
        title: 'Your First Chord',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'What is a chord?',
                text: 'A chord is three or more notes played together. Chords make music sound big and full.',
                keys: { low: 60, high: 72, highlight: [60, 64, 67], labels: true },
              },
              {
                title: 'Play one, skip one',
                text: 'To build a chord, play a key, skip a key, play a key, skip a key, play a key. Starting on C, that gives C, E and G. This is the C chord.',
                keys: { low: 60, high: 72, highlight: [60, 64, 67], labels: true },
              },
              {
                title: 'Fingers 1, 3 and 5',
                text: 'In C position, your thumb (1) plays C, finger 3 plays E and finger 5 plays G. Press them all at the same time, like one big key.',
                hands: true,
              },
              {
                title: 'Chords on the staff',
                text: 'On the staff, the notes of a chord sit one skip apart: line, line, line, or space, space, space. Stacked up, they look like a snowman!',
                staff: { notes: [60, 64, 67] },
              },
            ],
          },
          {
            kind: 'find',
            prompts: [
              {
                text: 'Build a C chord. Press C, E and G.',
                accept: [0, 4, 7],
                chord: true,
                hint: 'The C chord only uses C, E and G. Play one, skip one, play one, skip one, play one.',
              },
            ],
          },
          { kind: 'play', song: 'c-chord', intro: 'Press all three notes together, then try them one at a time.' },
        ],
      },
      {
        id: 'f-g-chords',
        title: 'F and G Chords',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Move the shape',
                text: 'Keep your hand in the same chord shape and slide it up. Starting on F, play one, skip one: F, A and C. That’s the F chord.',
                keys: { low: 60, high: 76, highlight: [65, 69, 72], labels: true },
              },
              {
                title: 'The G chord',
                text: 'Slide up one more white key. G, B and D make the G chord.',
                keys: { low: 60, high: 76, highlight: [67, 71, 74], labels: true },
              },
              {
                title: 'Three magic chords',
                text: 'C, F and G are best friends. With just these three chords you can play along with hundreds of songs!',
                keys: { low: 60, high: 76, highlight: [60, 65, 67], labels: true },
              },
            ],
          },
          {
            kind: 'find',
            prompts: [
              {
                text: 'Build an F chord. Press F, A and C.',
                accept: [5, 9, 0],
                chord: true,
                hint: 'Start on F, then skip a key each time: F, A, C.',
              },
              {
                text: 'Build a G chord. Press G, B and D.',
                accept: [7, 11, 2],
                chord: true,
                hint: 'Start on G, then skip a key each time: G, B, D.',
              },
              {
                text: 'Build a C chord again.',
                accept: [0, 4, 7],
                chord: true,
                hint: 'C, E and G.',
              },
            ],
          },
          { kind: 'play', song: 'three-chords', intro: 'Keep your hand in the chord shape and slide it along.' },
        ],
      },
      {
        id: 'happy-sad',
        title: 'Happy and Sad Chords',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Major chords sound happy',
                text: 'C, F and G are major chords. They sound bright and happy, like sunshine.',
                keys: { low: 60, high: 72, highlight: [60, 64, 67], labels: true },
              },
              {
                title: 'Minor chords sound sad',
                text: 'Now move your middle finger down one half step, from E to E flat. Hear that? It sounds sad. That’s C minor.',
                keys: { low: 60, high: 72, highlight: [60, 63, 67], labels: true },
              },
              {
                title: 'Some minor chords are all white keys',
                text: 'Play one, skip one starting on A: A, C and E. Or on D: D, F and A. These are A minor and D minor.',
                keys: { low: 57, high: 72, highlight: [57, 60, 64], labels: true },
              },
            ],
          },
          {
            kind: 'find',
            prompts: [
              {
                text: 'Build C minor. Press C, E flat and G.',
                accept: [0, 3, 7],
                chord: true,
                hint: 'E flat is the black key just left of E.',
              },
              {
                text: 'Build A minor. Press A, C and E.',
                accept: [9, 0, 4],
                chord: true,
                hint: 'All white keys: A, skip, C, skip, E.',
              },
              {
                text: 'Build D minor. Press D, F and A.',
                accept: [2, 5, 9],
                chord: true,
                hint: 'All white keys: D, skip, F, skip, A.',
              },
            ],
          },
          {
            kind: 'play',
            song: 'happy-sad',
            intro: 'Happy, sad, happy, sad. Listen to how your middle finger changes the mood!',
          },
        ],
      },
      {
        id: 'lazy-chords',
        title: 'Lazy Chords',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Move as little as you can',
                text: 'Jumping your whole hand is hard work. Lazy chords use the same notes in a different order, so your hand hardly moves.',
                keys: { low: 59, high: 72, highlight: [60, 64, 67], labels: true },
              },
              {
                title: 'Lazy F',
                text: 'From the C chord, keep your thumb on C. Move finger 3 up to F and finger 5 up to A. C, F and A is still an F chord!',
                keys: { low: 59, high: 72, highlight: [60, 65, 69], labels: true },
              },
              {
                title: 'Lazy G',
                text: 'From the C chord, slide your thumb down to B and finger 2 to D. Keep finger 5 on G. B, D and G is still a G chord!',
                keys: { low: 59, high: 72, highlight: [59, 62, 67], labels: true },
              },
            ],
          },
          {
            kind: 'find',
            prompts: [
              {
                text: 'Make a lazy F chord. Press C, F and A.',
                accept: [0, 5, 9],
                chord: true,
                hint: 'Keep your thumb on C. Then F and A.',
              },
              {
                text: 'Make a lazy G chord. Press B, D and G.',
                accept: [11, 2, 7],
                chord: true,
                hint: 'Thumb on the B just below Middle C, then D and G.',
              },
            ],
          },
          {
            kind: 'play',
            song: 'lazy-chords',
            practice: 'R',
            intro:
              'Your right hand plays lazy chords and the app plays the low notes. Try both hands when you’re ready!',
          },
        ],
      },
      {
        id: 'lh-chords',
        title: 'Left Hand Chords',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Chords in the left hand',
                text: 'Your left hand can play chords while your right hand plays the tune. For C, put finger 5 on C, 3 on E and thumb on G.',
                keys: { low: 47, high: 60, highlight: [48, 52, 55], labels: true },
              },
              {
                title: 'Lazy G for the left hand',
                text: 'For G, move finger 5 down to B and finger 3 down to D. Keep your thumb on G.',
                keys: { low: 47, high: 60, highlight: [47, 50, 55], labels: true },
              },
            ],
          },
          {
            kind: 'play',
            song: 'chord-ode',
            intro:
              'You know this tune! Now the left hand plays C and G chords underneath. Try one hand at a time first.',
          },
        ],
      },
      {
        id: 'broken-chords',
        title: 'Broken Chords',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Break it up',
                text: 'You don’t have to play a chord all at once. Play its notes one after another and it’s called a broken chord. It sounds like rolling waves!',
                keys: { low: 47, high: 60, highlight: [48, 52, 55], labels: true },
              },
            ],
          },
          {
            kind: 'play',
            song: 'rolling-waves',
            intro: 'Left hand rolls through the chord notes. Right hand plays long, calm notes on top.',
          },
        ],
      },
      {
        id: 'four-chord-jam',
        title: 'Four-Chord Jam',
        emoji: '',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'The four famous chords',
                text: 'C, G, A minor and F. Lots of pop songs use just these four chords, over and over!',
                keys: { low: 59, high: 72, highlight: [60, 64, 67], labels: true },
              },
              {
                title: 'Lazy A minor',
                text: 'From the C chord, keep C and E, and move finger 5 up from G to A. C, E and A make A minor. Use fingers 1, 2 and 5.',
                keys: { low: 59, high: 72, highlight: [60, 64, 69], labels: true },
              },
            ],
          },
          {
            kind: 'find',
            prompts: [
              {
                text: 'Make a lazy A minor chord. Press C, E and A.',
                accept: [0, 4, 9],
                chord: true,
                hint: 'Keep C and E, then stretch finger 5 to A.',
              },
            ],
          },
          {
            kind: 'play',
            song: 'four-chord-jam',
            practice: 'R',
            intro: 'C, G, A minor, F. Turn on the Pop beat and jam!',
          },
        ],
      },
    ],
  },
  {
    id: 'bonus',
    title: 'Bonus Songs',
    blurb: 'These move your hand around. No finger numbers, so try your own!',
    lessons: [
      { id: 'happy-birthday', title: 'Happy Birthday', emoji: '🎂', steps: [{ kind: 'play', song: 'happy-birthday' }] },
      { id: 'frere-jacques', title: 'Frère Jacques', emoji: '🛎️', steps: [{ kind: 'play', song: 'frere-jacques' }] },
      { id: 'london-bridge', title: 'London Bridge', emoji: '🌉', steps: [{ kind: 'play', song: 'london-bridge' }] },
      { id: 'old-macdonald', title: 'Old MacDonald', emoji: '🐮', steps: [{ kind: 'play', song: 'old-macdonald' }] },
      { id: 'row-your-boat', title: 'Row Your Boat', emoji: '🛶', steps: [{ kind: 'play', song: 'row-your-boat' }] },
      { id: 'yankee-doodle', title: 'Yankee Doodle', emoji: '🎩', steps: [{ kind: 'play', song: 'yankee-doodle' }] },
      { id: 'this-old-man', title: 'This Old Man', emoji: '🦴', steps: [{ kind: 'play', song: 'this-old-man' }] },
    ],
  },
  {
    id: 'famous',
    title: 'Famous Tunes',
    blurb: 'Music you might hear in films and cartoons. These use black keys too!',
    lessons: [
      {
        id: 'mountain-king',
        title: 'Hall of the Mountain King',
        emoji: '👹',
        steps: [
          {
            kind: 'cards',
            cards: [
              {
                title: 'Black keys have names too',
                text: 'A black key is named after the white key next to it. Just right of D is D sharp (D♯). Just right of A is A sharp (A♯), which is also called B flat.',
                keys: { low: 57, high: 72, highlight: [63, 58], labels: true },
              },
            ],
          },
          {
            kind: 'play',
            song: 'mountain-king',
            intro: 'A sneaky tune about trolls! Start slow, then speed it up.',
          },
        ],
      },
      {
        id: 'fur-elise',
        title: 'Für Elise',
        emoji: '🎼',
        steps: [
          { kind: 'play', song: 'fur-elise', intro: 'Beethoven wrote this! Rock between E and D♯ at the start.' },
        ],
      },
    ],
  },
];

export const ALL_LESSONS: Lesson[] = COURSE.flatMap((u) => u.lessons);

export function findLesson(id: string): { lesson: Lesson; index: number } | null {
  const index = ALL_LESSONS.findIndex((l) => l.id === id);
  return index < 0 ? null : { lesson: ALL_LESSONS[index]!, index };
}
