/**
 * Exercises and public-domain songs. See src/music/song.ts for the note format.
 * Right hand defaults to octave 4 (middle C = C4), left hand to octave 3.
 */
import { buildSong, type Song, type SongDef } from '../music/song';

const RH_C = { hand: 'R', position: 'C4' } as const;
const LH_C = { hand: 'L', position: 'C3' } as const;

export const SONG_DEFS: SongDef[] = [
  // Unit 1
  { id: 'thumb-c', title: 'Thumb on C', bpm: 72, parts: [{ ...RH_C, notes: 'C C C C | C- C- | C C C C | C---' }] },
  {
    id: 'c-d-e',
    title: 'C, D, E',
    bpm: 72,
    parts: [{ ...RH_C, notes: 'C D E- | E D C- | C D E D | C---' }],
  },

  // Unit 2: right hand C position
  {
    id: 'hot-cross-buns',
    title: 'Hot Cross Buns',
    bpm: 80,
    parts: [{ ...RH_C, notes: 'E D C- | E D C- | C/ C/ C/ C/ D/ D/ D/ D/ | E D C-' }],
  },
  {
    id: 'mary',
    title: 'Mary Had a Little Lamb',
    bpm: 88,
    parts: [{ ...RH_C, notes: 'E D C D | E E E- | D D D- | E G G- | E D C D | E E E E | D D E D | C---' }],
  },
  {
    id: 'five-finger-walk',
    title: 'Five-Finger Walk',
    bpm: 76,
    parts: [{ ...RH_C, notes: 'C D E F | G--- | G F E D | C--- | C D E F | G F E D | C E G E | C---' }],
  },
  {
    id: 'au-clair',
    title: 'Au Clair de la Lune',
    bpm: 84,
    parts: [{ ...RH_C, notes: 'C C C D | E- D- | C E D D | C--- | C C C D | E- D- | C E D D | C---' }],
  },
  {
    id: 'ode-to-joy',
    title: 'Ode to Joy',
    bpm: 88,
    parts: [{ ...RH_C, notes: 'E E F G | G F E D | C C D E | E. D/ D- | E E F G | G F E D | C C D E | D. C/ C-' }],
  },
  {
    id: 'lightly-row',
    title: 'Lightly Row',
    bpm: 92,
    parts: [{ ...RH_C, notes: 'G E E- | F D D- | C D E F | G G G- | G E E E | F D D D | C E G G | C---' }],
  },
  {
    id: 'jingle-bells',
    title: 'Jingle Bells',
    bpm: 100,
    parts: [
      {
        ...RH_C,
        notes:
          'E E E- | E E E- | E G C. D/ | E--- | F F F. F/ | F E E E/ E/ | E D D E | D- G- | ' +
          'E E E- | E E E- | E G C. D/ | E--- | F F F F | F E E E/ E/ | G G F D | C---',
      },
    ],
  },
  {
    id: 'saints',
    title: 'When the Saints Go Marching In',
    bpm: 104,
    parts: [
      {
        ...RH_C,
        notes:
          'r C E F | G--- | r C E F | G--- | r C E F | G- E- | C- E- | D--- | ' +
          'r E E D | C-- C | E- G- | G F-- | r E F G | E- C- | D- D- | C---',
      },
    ],
  },

  // Unit 3: left hand
  {
    id: 'lh-walk',
    title: 'Left-Hand Walk',
    bpm: 72,
    parts: [{ ...LH_C, notes: 'G F E D | C--- | C D E F | G--- | G F E D | C D E F | G E C E | G---' }],
  },
  {
    id: 'lh-hot-cross-buns',
    title: 'Hot Cross Buns (left hand)',
    bpm: 80,
    parts: [{ ...LH_C, notes: 'E D C- | E D C- | C/ C/ C/ C/ D/ D/ D/ D/ | E D C-' }],
  },
  {
    id: 'echo',
    title: 'Echo Game',
    bpm: 76,
    parts: [
      { ...RH_C, notes: 'C D E- | r--- | E D C- | r--- | C E G- | r--- | G E C- | r---' },
      { ...LH_C, notes: 'r--- | C D E- | r--- | E D C- | r--- | C E G- | r--- | G E C-' },
    ],
  },

  // Unit 4: both hands
  {
    id: 'mary-both',
    title: 'Mary Had a Little Lamb (both hands)',
    bpm: 80,
    parts: [
      { ...RH_C, notes: 'E D C D | E E E- | D D D- | E G G- | E D C D | E E E E | D D E D | C---' },
      { ...LH_C, notes: 'C--- | C--- | G--- | C--- | C--- | C--- | G--- | C---' },
    ],
  },
  {
    id: 'ode-both',
    title: 'Ode to Joy (both hands)',
    bpm: 80,
    parts: [
      { ...RH_C, notes: 'E E F G | G F E D | C C D E | E. D/ D- | E E F G | G F E D | C C D E | D. C/ C-' },
      { ...LH_C, notes: 'C--- | G--- | C--- | G--- | C--- | G--- | C--- | G- C-' },
    ],
  },
  {
    id: 'twinkle',
    title: 'Twinkle Twinkle Little Star',
    bpm: 88,
    parts: [
      {
        ...RH_C,
        notes:
          'C C G G | A@5 A@5 G- | F F E E | D D C- | G G F F | E E D- | ' +
          'G G F F | E E D- | C C G G | A@5 A@5 G- | F F E E | D D C-',
      },
      { ...LH_C, notes: 'C--- | C--- | G--- | G- C- | C--- | G--- | C--- | G--- | C--- | C--- | G--- | G- C-' },
    ],
  },
  {
    id: 'saints-both',
    title: 'When the Saints (both hands)',
    bpm: 96,
    parts: [
      {
        ...RH_C,
        notes:
          'r C E F | G--- | r C E F | G--- | r C E F | G- E- | C- E- | D--- | ' +
          'r E E D | C-- C | E- G- | G F-- | r E F G | E- C- | D- D- | C---',
      },
      {
        ...LH_C,
        notes:
          'r--- | C--- | r--- | C--- | r--- | C--- | C--- | G--- | r--- | C--- | C--- | G--- | r--- | C--- | G--- | C---',
      },
    ],
  },

  // Bonus songs: they move beyond one hand position, so no finger numbers.
  {
    id: 'happy-birthday',
    title: 'Happy Birthday',
    bpm: 96,
    beatsPerBar: 3,
    pickup: 1,
    parts: [
      {
        hand: 'R',
        notes: 'G/. G// | A G C5 | B- G/. G// | A G D5 | C5- G/. G// | G5 E5 C5 | B A F5/. F5// | E5 C5 D5 | C5--',
      },
    ],
  },
  {
    id: 'frere-jacques',
    title: 'Frère Jacques',
    bpm: 96,
    parts: [
      {
        hand: 'R',
        notes: 'C D E C | C D E C | E F G- | E F G- | G/ A/ G/ F/ E C | G/ A/ G/ F/ E C | C G3 C- | C G3 C-',
      },
    ],
  },
  {
    id: 'london-bridge',
    title: 'London Bridge',
    bpm: 100,
    parts: [{ hand: 'R', notes: 'G. A/ G F | E F G- | D E F- | E F G- | G. A/ G F | E F G- | D- G- | E C--' }],
  },
  {
    id: 'old-macdonald',
    title: 'Old MacDonald',
    bpm: 104,
    parts: [
      {
        hand: 'R',
        notes: 'G G G D | E E D- | B B A A | G-- D | G G G D | E E D- | B B A A | G---',
      },
    ],
  },
  {
    id: 'row-your-boat',
    title: 'Row, Row, Row Your Boat',
    // Counted in quavers: six to a bar.
    bpm: 190,
    beatsPerBar: 6,
    parts: [
      {
        ...RH_C,
        notes: 'C-- C-- | C- D E-- | E- D E- F | G----- | C5 C5 C5 G G G | E E E C C C | G- F E- D | C-----',
      },
    ],
  },
  {
    id: 'yankee-doodle',
    title: 'Yankee Doodle',
    bpm: 112,
    parts: [{ hand: 'R', notes: 'C C D E | C E D G3 | C C D E | C- B3- | C C D E | F E D C | B3 G3 A3 B3 | C- C-' }],
  },
  {
    id: 'this-old-man',
    title: 'This Old Man',
    bpm: 100,
    parts: [
      {
        ...RH_C,
        notes: 'G E G- | G E G- | A@5 G F E | D E F- | E/ F/ G C C/ C/ | C/ D/ E/ F/ G- | G D D F | E D C-',
      },
    ],
  },

  // Fresh Tracks: original songs written for PianoPath, made for a modern beat.
  {
    id: 'pizza-party',
    title: 'Pizza Party',
    bpm: 104,
    parts: [{ ...RH_C, notes: 'C E G E | C E G- | F E D C | D--- | C E G E | C E G- | F E D E | C---' }],
  },
  {
    id: 'slime-time',
    title: 'Slime Time',
    bpm: 100,
    parts: [
      {
        ...RH_C,
        notes:
          'C/ D/ E C/ D/ E | E/ F/ G E- | G/ F/ E D/ E/ C | D--- | ' +
          'C/ D/ E C/ D/ E | E/ F/ G E- | G/ F/ E D/ D/ E | C---',
      },
    ],
  },
  {
    id: 'rocket-launch',
    title: 'Rocket Launch',
    bpm: 100,
    key: 'C major',
    parts: [{ ...RH_C, notes: 'C D E F | G--- | G F E D | C--- | C C D D | E E F F | G G G G | G---' }],
  },
  {
    id: 'boss-level',
    title: 'Boss Level',
    bpm: 112,
    key: 'D minor',
    parts: [
      {
        ...RH_C,
        notes: 'D/ D/ F D C | D/ D/ F G- | F/ F/ E D C | D--- | ' + 'D/ D/ F D C | D/ D/ F G- | F/ E/ D C E | D---',
      },
    ],
  },
  {
    id: 'dino-stomp',
    title: 'Dino Stomp',
    bpm: 92,
    parts: [{ ...LH_C, notes: 'C C C r | E D C- | C C C r | G F E- | C C C r | E D C- | G F E D | C---' }],
  },
  {
    id: 'victory-dance',
    title: 'Victory Dance',
    bpm: 108,
    parts: [
      { ...RH_C, notes: 'G E G E | F D F D | E C E G | G--- | G E G E | F D F D | E G F D | C---' },
      { ...LH_C, notes: 'C--- | G--- | C--- | G--- | C--- | G--- | C- G- | C---' },
    ],
  },

  // Scales. Fingers are written out because the thumb tucks under (and 3 crosses over).
  {
    id: 'thumb-tuck',
    title: 'Thumb Tuck',
    bpm: 72,
    parts: [
      {
        hand: 'R',
        notes:
          'C@1 D@2 E@3 F@1 | G@2--- | G@2 F@1 E@3 D@2 | C@1--- | ' +
          'C@1 D@2 E@3 F@1 | G@2 A@3 G@2 F@1 | E@3 D@2 C@1 D@2 | C@1---',
      },
    ],
  },
  {
    id: 'c-scale',
    title: 'C Major Scale',
    bpm: 76,
    parts: [
      {
        hand: 'R',
        notes:
          'C@1 D@2 E@3 F@1 | G@2 A@3 B@4 C5@5 | C5@5 B@4 A@3 G@2 | F@1 E@3 D@2 C@1 | ' +
          'C@1 D@2 E@3 F@1 | G@2 A@3 B@4 C5@5 | B@4 A@3 G@2 F@1 | E@3 D@2 C@1-',
      },
    ],
  },
  {
    id: 'c-scale-lh',
    title: 'C Major Scale, Left Hand',
    bpm: 72,
    parts: [
      {
        hand: 'L',
        notes:
          'C@5 D@4 E@3 F@2 | G@1 A@3 B@2 C4@1 | C4@1 B@2 A@3 G@1 | F@2 E@3 D@4 C@5 | ' +
          'C@5 D@4 E@3 F@2 | G@1 A@3 B@2 C4@1 | B@2 A@3 G@1 F@2 | E@3 D@4 C@5-',
      },
    ],
  },
  {
    id: 'joy-world',
    title: 'Joy to the World',
    bpm: 66,
    beatsPerBar: 2,
    key: 'C major',
    parts: [
      {
        hand: 'R',
        notes:
          'C5@5 B@4/. A@3// | G@2. F@1/ | E@3 D@2 | C@1. G@1/ | A@2. A@2/ | B@3. B@3/ | C5@4- | ' +
          'C5@5 B@4/. A@3// | G@2. F@1/ | E@3 D@2 | C@1. G@1/ | A@2. A@2/ | B@3. B@3/ | C5@4-',
      },
    ],
  },
  {
    id: 'g-scale',
    title: 'G Major Scale',
    bpm: 76,
    parts: [
      {
        hand: 'R',
        notes:
          'G@1 A@2 B@3 C5@1 | D5@2 E5@3 F#5@4 G5@5 | G5@5 F#5@4 E5@3 D5@2 | C5@1 B@3 A@2 G@1 | ' +
          'G@1 A@2 B@3 C5@1 | D5@2 E5@3 F#5@4 G5@5 | F#5@4 E5@3 D5@2 C5@1 | B@3 A@2 G@1-',
      },
    ],
  },
  {
    id: 'a-minor-scale',
    title: 'A Minor Scale',
    bpm: 72,
    key: 'A minor',
    parts: [
      {
        hand: 'R',
        notes:
          'A3@1 B3@2 C@3 D@1 | E@2 F@3 G@4 A@5 | A@5 G@4 F@3 E@2 | D@1 C@3 B3@2 A3@1 | ' +
          'A3@1 B3@2 C@3 D@1 | E@2 F@3 G@4 A@5 | G@4 F@3 E@2 D@1 | C@3 B3@2 A3@1-',
      },
    ],
  },
  {
    // Original for PianoPath.
    id: 'spooky-stairs',
    title: 'Spooky Stairs',
    bpm: 96,
    key: 'A minor',
    parts: [
      {
        hand: 'R',
        notes:
          'A3@1 B3@2 C@3 D@1 | E@2- E@2- | F@3 E@2 D@1 C@3 | B3@2 C@3 A3@1- | ' +
          'A3@1 B3@2 C@3 D@1 | E@2 F@3 G@4 A@5 | G@4 F@3 E@2 D@1 | C@3 B3@2 A3@1-',
      },
      {
        hand: 'L',
        notes: 'A2@5--- | A2@5--- | D3@2--- | E3@1- A2@5- | A2@5--- | E3@1--- | D3@2--- | E3@1- A2@5-',
      },
    ],
  },
  {
    // Both thumbs start on Middle C, and the hands move apart like a mirror.
    id: 'contrary-scale',
    title: 'Mirror Scale',
    bpm: 66,
    parts: [
      {
        hand: 'R',
        notes:
          'C@1 D@2 E@3 F@1 | G@2 A@3 B@4 C5@5 | B@4 A@3 G@2 F@1 | E@3 D@2 C@1- | ' +
          'C@1 D@2 E@3 F@1 | G@2 A@3 B@4 C5@5 | B@4 A@3 G@2 F@1 | E@3 D@2 C@1-',
      },
      {
        hand: 'L',
        notes:
          'C4@1 B@2 A@3 G@1 | F@2 E@3 D@4 C@5 | D@4 E@3 F@2 G@1 | A@3 B@2 C4@1- | ' +
          'C4@1 B@2 A@3 G@1 | F@2 E@3 D@4 C@5 | D@4 E@3 F@2 G@1 | A@3 B@2 C4@1-',
      },
    ],
  },
  {
    id: 'scale-both',
    title: 'C Scale, Hands Together',
    bpm: 60,
    parts: [
      {
        hand: 'R',
        notes:
          'C@1 D@2 E@3 F@1 | G@2 A@3 B@4 C5@5 | B@4 A@3 G@2 F@1 | E@3 D@2 C@1- | ' +
          'C@1 D@2 E@3 F@1 | G@2 A@3 B@4 C5@5 | B@4 A@3 G@2 F@1 | E@3 D@2 C@1-',
      },
      {
        hand: 'L',
        notes:
          'C@5 D@4 E@3 F@2 | G@1 A@3 B@2 C4@1 | B@2 A@3 G@1 F@2 | E@3 D@4 C@5- | ' +
          'C@5 D@4 E@3 F@2 | G@1 A@3 B@2 C4@1 | B@2 A@3 G@1 F@2 | E@3 D@4 C@5-',
      },
    ],
  },

  // Chords: notes joined with + sound together.
  {
    id: 'c-chord',
    title: 'C Chord',
    bpm: 80,
    parts: [
      {
        ...RH_C,
        notes: 'C+E+G- C+E+G- | C+E+G--- | C+E+G C+E+G C+E+G r | C+E+G--- | ' + 'C E G- | C+E+G--- | G E C- | C+E+G---',
      },
    ],
  },
  {
    id: 'three-chords',
    title: 'C, F and G Chords',
    bpm: 72,
    parts: [
      {
        hand: 'R',
        notes:
          'C@1+E@3+G@5--- | F@1+A@3+C5@5--- | C@1+E@3+G@5--- | G@1+B@3+D5@5--- | ' +
          'C@1+E@3+G@5- F@1+A@3+C5@5- | C@1+E@3+G@5- G@1+B@3+D5@5- | F@1+A@3+C5@5- G@1+B@3+D5@5- | C@1+E@3+G@5---',
      },
    ],
  },
  {
    id: 'happy-sad',
    title: 'Happy and Sad',
    bpm: 66,
    parts: [
      {
        ...RH_C,
        notes:
          'C+E+G--- | C+Eb@3+G--- | C+E+G--- | C+Eb@3+G--- | ' +
          'A3@1+C@3+E@5--- | D@1+F@3+A@5--- | G3@1+B3@3+D@5--- | C@1+E@3+G@5---',
      },
    ],
  },
  {
    id: 'lazy-chords',
    title: 'Lazy Chords',
    bpm: 76,
    parts: [
      {
        hand: 'R',
        notes:
          'C@1+E@3+G@5--- | C@1+F@3+A@5--- | C@1+E@3+G@5--- | B3@1+D@2+G@5--- | ' +
          'C@1+E@3+G@5- C@1+F@3+A@5- | C@1+E@3+G@5- B3@1+D@2+G@5- | C@1+F@3+A@5- B3@1+D@2+G@5- | C@1+E@3+G@5---',
      },
      { ...LH_C, notes: 'C--- | F--- | C--- | G--- | C- F- | C- G- | F- G- | C---' },
    ],
  },
  {
    id: 'chord-ode',
    title: 'Ode to Joy with Chords',
    bpm: 80,
    parts: [
      { ...RH_C, notes: 'E E F G | G F E D | C C D E | E. D/ D- | E E F G | G F E D | C C D E | D. C/ C-' },
      {
        ...LH_C,
        notes:
          'C+E+G--- | B2@5+D@3+G@1--- | C+E+G--- | B2@5+D@3+G@1--- | ' +
          'C+E+G--- | B2@5+D@3+G@1--- | C+E+G--- | B2@5+D@3+G@1- C+E+G-',
      },
    ],
  },
  {
    // Original for PianoPath.
    id: 'rolling-waves',
    title: 'Rolling Waves',
    bpm: 84,
    parts: [
      { ...RH_C, notes: 'E--- | D--- | E--- | D--- | G--- | F--- | E- D- | C---' },
      {
        ...LH_C,
        notes:
          'C E G E | B2@5 D@3 G@1 D@3 | C E G E | B2@5 D@3 G@1 D@3 | ' +
          'C E G E | B2@5 D@3 G@1 D@3 | C E G E | C+E+G---',
      },
    ],
  },
  {
    // Original for PianoPath, on the famous four chords: C, G, A minor, F.
    id: 'four-chord-jam',
    title: 'Four-Chord Jam',
    bpm: 92,
    parts: [
      {
        hand: 'R',
        notes:
          'C@1+E@3+G@5- C@1+E@3+G@5 C@1+E@3+G@5 | B3@1+D@2+G@5- B3@1+D@2+G@5 B3@1+D@2+G@5 | ' +
          'C@1+E@2+A@5- C@1+E@2+A@5 C@1+E@2+A@5 | C@1+F@3+A@5- C@1+F@3+A@5 C@1+F@3+A@5 | ' +
          'C@1+E@3+G@5- C@1+E@3+G@5 C@1+E@3+G@5 | B3@1+D@2+G@5- B3@1+D@2+G@5 B3@1+D@2+G@5 | ' +
          'C@1+E@2+A@5- C@1+F@3+A@5- | C@1+E@3+G@5---',
      },
      { hand: 'L', notes: 'C3@5--- | G3@1--- | A3@1--- | F3@2--- | C3@5--- | G3@1--- | A3@1- F3@2- | C3@5---' },
    ],
  },

  // New rhythms: waltz time, dotted notes and rests. Originals for PianoPath.
  {
    id: 'merry-go-round',
    title: 'Merry-Go-Round',
    bpm: 116,
    beatsPerBar: 3,
    parts: [
      {
        ...RH_C,
        notes:
          'C E G | G-- | F E D | E-- | C E G | G-- | F E D | C-- | ' +
          'E F G | E-- | D E F | D-- | C E G | G F E | D E D | C--',
      },
      {
        ...LH_C,
        notes: 'C-- | C-- | G-- | C-- | C-- | C-- | G-- | C-- | C-- | C-- | G-- | G-- | C-- | C-- | G-- | C--',
      },
    ],
  },
  {
    id: 'marching-band',
    title: 'Marching Band',
    bpm: 96,
    parts: [{ ...RH_C, notes: 'C. D/ E C | E. F/ G- | G. F/ E C | D--- | C. D/ E C | E. F/ G- | F. E/ D E | C---' }],
  },
  {
    id: 'hide-and-seek',
    title: 'Hide and Seek',
    bpm: 92,
    parts: [{ ...RH_C, notes: 'C D E r | E D C r | E F G r | G F E r | C E G- | G r G r | F E D r | C- r-' }],
  },

  // New hand places.
  {
    id: 'ode-in-g',
    title: 'Ode to Joy in G',
    bpm: 88,
    parts: [
      {
        hand: 'R',
        position: 'G4',
        notes: 'B B C5 D5 | D5 C5 B A | G G A B | B. A/ A- | B B C5 D5 | D5 C5 B A | G G A B | A. G/ G-',
      },
    ],
  },
  {
    id: 'mary-in-g',
    title: 'Mary in G (both hands)',
    bpm: 80,
    parts: [
      { hand: 'R', position: 'G4', notes: 'B A G A | B B B- | A A A- | B D5 D5- | B A G A | B B B B | A A B A | G---' },
      // Left hand G position: little finger on the G below Middle C, thumb on the D above it.
      { hand: 'L', position: 'G3', notes: 'G--- | G--- | D4--- | G--- | G--- | G--- | D4--- | G---' },
    ],
  },
  {
    id: 'mary-in-d',
    title: 'Mary in D',
    bpm: 84,
    parts: [
      {
        hand: 'R',
        position: 'D4',
        notes:
          'F#@3 E D E | F#@3 F#@3 F#@3- | E E E- | F#@3 A A- | ' +
          'F#@3 E D E | F#@3 F#@3 F#@3 F#@3 | E E F#@3 E | D---',
      },
    ],
  },
  {
    // Original for PianoPath. Both thumbs share Middle C, and the tune goes from hand to hand.
    id: 'seesaw',
    title: 'Seesaw',
    bpm: 88,
    parts: [
      { hand: 'R', position: 'C4', notes: 'C D E F | G- E- | r--- | r--- | E F G E | D- C- | r--- | C---' },
      { hand: 'L', position: 'F3', notes: 'r--- | r--- | C4 B3 A3 G3 | F3- A3- | r--- | r--- | B3 A3 G3 B3 | r---' },
    ],
  },
  {
    // Original for PianoPath: up from C position to G position, and back down.
    id: 'elevator',
    title: 'Elevator',
    bpm: 88,
    parts: [
      {
        hand: 'R',
        notes:
          'C@1 D@2 E@3 F@4 | G@5- r- | G@1 A@2 B@3 C5@4 | D5@5--- | ' +
          'D5@5 C5@4 B@3 A@2 | G@1- r- | G@5 F@4 E@3 D@2 | C@1---',
      },
    ],
  },
  {
    // Minuet in G (Christian Petzold, once thought to be by Bach), with a simple left hand.
    id: 'minuet-g',
    title: 'Minuet in G',
    bpm: 96,
    beatsPerBar: 3,
    key: 'G major',
    parts: [
      {
        hand: 'R',
        notes:
          'D5 G/ A/ B/ C5/ | D5 G G | E5 C5/ D5/ E5/ F#5/ | G5 G G | ' +
          'C5 D5/ C5/ B/ A/ | B C5/ B/ A/ G/ | F# G/ A/ B/ G/ | A-- | ' +
          'D5 G/ A/ B/ C5/ | D5 G G | E5 C5/ D5/ E5/ F#5/ | G5 G G | ' +
          'C5 D5/ C5/ B/ A/ | B C5/ B/ A/ G/ | A B/ A/ G/ F#/ | G--',
      },
      {
        hand: 'L',
        notes:
          'G3-- | B3-- | C4-- | B3-- | A3-- | G3-- | D3-- | D3-- | ' +
          'G3-- | B3-- | C4-- | B3-- | A3-- | G3-- | D3-- | G2--',
      },
    ],
  },
  {
    id: 'greensleeves',
    title: 'Greensleeves',
    bpm: 100,
    beatsPerBar: 3,
    pickup: 1,
    key: 'A minor',
    parts: [
      {
        hand: 'R',
        notes:
          'A | C5- D5 | E5. F5/ E5 | D5- B | G. A/ B | C5- A | A. G#/ A | B- G# | E- A | ' +
          'C5- D5 | E5. F5/ E5 | D5- B | G. A/ B | C5. B/ A | G#. F#/ G# | A--',
      },
    ],
  },

  // Famous tunes: black keys and quicker notes.
  {
    id: 'mountain-king',
    title: 'In the Hall of the Mountain King',
    bpm: 84,
    key: 'A minor',
    parts: [
      {
        hand: 'R',
        notes:
          'A3/ B3/ C/ D/ E/ C/ E | D#/ B3/ D# D/ Bb3/ D | A3/ B3/ C/ D/ E/ C/ E/ A/ | G/ E/ C/ E/ G- | ' +
          'A3/ B3/ C/ D/ E/ C/ E | D#/ B3/ D# D/ Bb3/ D | A3/ B3/ C/ D/ E/ C/ E/ A/ | G/ E/ C/ E/ G-',
      },
    ],
  },
  {
    id: 'fur-elise',
    title: 'Für Elise',
    key: 'A minor',
    // Counted in quavers: three to a bar, with an upbeat.
    bpm: 150,
    beatsPerBar: 3,
    pickup: 1,
    parts: [
      {
        hand: 'R',
        notes:
          'E5/ D#5/ | E5/ D#5/ E5/ B/ D5/ C5/ | A r/ C/ E/ A/ | B r/ E/ G#/ B/ | C5 r/ E/ E5/ D#5/ | ' +
          'E5/ D#5/ E5/ B/ D5/ C5/ | A r/ C/ E/ A/ | B r/ E/ C5/ B/ | A--',
      },
    ],
  },
  // More famous tunes (added Dec 2026). Melodies written from memory: check by ear.
  {
    id: 'brahms-lullaby',
    title: "Brahms' Lullaby",
    bpm: 80,
    beatsPerBar: 3,
    pickup: 1,
    key: 'F major',
    parts: [
      {
        hand: 'R',
        notes:
          'A/ A/ | C5- A/ A/ | C5- A/ C5/ | F5 E5. D5/ | D5 C5 G/ A/ | Bb G G/ A/ | Bb- G/ Bb/ | E5 D5 C5/ E5/ | F5- F/ F/ | ' +
          'F5- D5/ Bb/ | C5- A/ F/ | Bb C5 D5 | C5- F/ F/ | F5- D5/ Bb/ | C5- Bb/ G/ | F--',
      },
    ],
  },
  {
    id: 'morning-mood',
    title: 'Morning Mood',
    // Counted in quavers: six to a bar, long-short, long-short.
    bpm: 120,
    beatsPerBar: 6,
    key: 'D major',
    parts: [
      {
        hand: 'R',
        notes:
          'A@4- F#@3 E@2- D@1 | E@2- F#@3 A@4- F#@3 | E@2- D@1 E@2 F#@3 E@2 | F#@3- A@4 F#@3- A@4 | B@5- F#@3 B@5- A@4 | F#@3- E@2 D@1-- | ' +
          'A@4- F#@3 E@2- D@1 | E@2- F#@3 A@4- F#@3 | E@2- D@1 E@2 F#@3 E@2 | F#@3- A@4 F#@3- A@4 | B@5- F#@3 B@5- A@4 | F#@3- E@2 D@1--',
      },
    ],
  },
  {
    id: 'can-can',
    title: 'Can-Can',
    bpm: 92,
    parts: [
      {
        hand: 'R',
        notes:
          'C@1- D@2/ F@4/ E@3/ D@2/ | G@4 G@4 G@4/ A@5/ E@2/ F@3/ | D@1 D@1 D@1/ F@3/ E@2/ D@1/ | C@1/ C5@5/ B@4/ A@3/ G@2/ F@1/ E@3/ D@2/ | ' +
          'C@1- D@2/ F@4/ E@3/ D@2/ | G@4 G@4 G@4/ A@5/ E@2/ F@3/ | D@1 D@1 D@1/ F@3/ E@2/ D@1/ | C@1/ G@5/ D@2/ E@3/ C@1-',
      },
    ],
  },
];

export const SONGS: Record<string, Song> = Object.fromEntries(SONG_DEFS.map((d) => [d.id, buildSong(d)]));

export function getSong(id: string): Song {
  const s = SONGS[id];
  if (!s) throw new Error(`Unknown song "${id}"`);
  return s;
}
