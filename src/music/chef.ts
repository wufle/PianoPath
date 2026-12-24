/**
 * Chord Chef: customers order chords, and you cook them by playing the right
 * notes together. Every note is an ingredient: the root, the middle note (the
 * flavour: happy or sad), the top note, and sometimes a seventh.
 *
 * Any octave counts, and so does doubling a note. Notes held down (MIDI,
 * touch, computer keys) have to sound together. Notes that can only come one
 * at a time (the microphone, a mouse) are `sticky`: they stay in the pan until
 * the dish is done, so every way of playing can cook every order.
 *
 * Pure logic: the screen calls `update(dt)` every frame and `press`/`release`
 * for each key, draws `customers` and `pan`, and reacts to the events.
 */
import { seeded } from './band/arranger';
import type { Outcome, Visit } from './chefTalk';
import { pitchClass } from './notes';

// ---------------------------------------------------------------- chords

export type Quality = 'major' | 'minor' | 'dom7' | 'min7' | 'maj7';
export type Mood = 'happy' | 'sad';
export type Role = 'root' | 'third' | 'fifth' | 'seventh';

export interface Ingredient {
  pc: number;
  /** Spelled for this chord: the middle of C minor is E♭, not D♯. */
  name: string;
  role: Role;
}

export interface ChefChord {
  /** e.g. "C:major". */
  id: string;
  root: string;
  quality: Quality;
  /** How a customer says it: "C major", "B♭ minor", "G seven". */
  name: string;
  /** How a chord chart writes it: "C", "B♭m", "G7". */
  short: string;
  /** Root first, then up in skips. */
  notes: readonly Ingredient[];
}

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const ROLES: readonly Role[] = ['root', 'third', 'fifth', 'seventh'];

const SHAPES: Record<Quality, { steps: readonly number[]; say: string; short: string }> = {
  major: { steps: [0, 4, 7], say: 'major', short: '' },
  minor: { steps: [0, 3, 7], say: 'minor', short: 'm' },
  dom7: { steps: [0, 4, 7, 10], say: 'seven', short: '7' },
  min7: { steps: [0, 3, 7, 10], say: 'minor seven', short: 'm7' },
  maj7: { steps: [0, 4, 7, 11], say: 'major seven', short: 'maj7' },
};

/** Build a chord on a root like "C", "B♭" or "F♯", with every note spelled a skip apart. */
export function chefChord(root: string, quality: Quality = 'major'): ChefChord {
  const letter = LETTERS.indexOf(root[0]!);
  const rootPc = pitchClass(LETTER_PC[letter]! + (root[1] === '♯' ? 1 : root[1] === '♭' ? -1 : 0));
  const shape = SHAPES[quality];
  return {
    id: `${root}:${quality}`,
    root,
    quality,
    name: `${root} ${shape.say}`,
    short: root + shape.short,
    notes: shape.steps.map((step, i) => {
      const pc = pitchClass(rootPc + step);
      const l = (letter + i * 2) % 7;
      // How far the wanted key is from the plain letter: −1 = flat, 1 = sharp.
      const off = ((pc - LETTER_PC[l]! + 18) % 12) - 6;
      const sign = off < 0 ? '♭'.repeat(-off) : '♯'.repeat(off);
      return { pc, name: LETTERS[l]! + sign, role: ROLES[i]! };
    }),
  };
}

export const moodOf = (c: ChefChord): Mood => (c.quality === 'minor' || c.quality === 'min7' ? 'sad' : 'happy');

const HAPPY = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'].map((r) => chefChord(r));
const SAD = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'].map((r) => chefChord(r, 'minor'));

// ---------------------------------------------------------------- orders

export type OrderKind = 'named' | 'mood' | 'bottom' | 'ear';

export interface Order {
  kind: OrderKind;
  /** The chord wanted. For a mood order it's only a suggestion: any chord with that mood will do. */
  chord: ChefChord;
  /** Bottom orders: the note that must be the lowest. */
  bass?: Ingredient;
}

export const named = (root: string, quality: Quality = 'major'): Order => ({
  kind: 'named',
  chord: chefChord(root, quality),
});
const mood = (root: string, quality: Quality = 'major'): Order => ({ kind: 'mood', chord: chefChord(root, quality) });
const ear = (root: string, quality: Quality = 'major'): Order => ({ kind: 'ear', chord: chefChord(root, quality) });
const bottom = (root: string, quality: Quality, role: Role): Order => {
  const chord = chefChord(root, quality);
  return { kind: 'bottom', chord, bass: chord.notes.find((n) => n.role === role)! };
};

/** Every chord that would satisfy the order. */
export function accepted(order: Order): readonly ChefChord[] {
  if (order.kind !== 'mood') return [order.chord];
  return moodOf(order.chord) === 'happy' ? HAPPY : SAD;
}

const sameOrder = (a: Order, b: Order) =>
  a.kind === b.kind &&
  (a.kind === 'mood' ? moodOf(a.chord) === moodOf(b.chord) : a.chord.id === b.chord.id && a.bass?.pc === b.bass?.pc);

const isPartOf = (a: ChefChord, b: ChefChord) =>
  a.notes.length < b.notes.length && a.notes.every((n) => b.notes.some((m) => m.pc === n.pc));

/** Two orders that can't wait side by side: the same one twice, or one hiding inside the other (C inside C7). */
export function clash(a: Order, b: Order): boolean {
  if (sameOrder(a, b)) return true;
  // The same chord with and without a rule about the bottom note would be a muddle.
  if (a.chord.id === b.chord.id) return true;
  return accepted(a).some((x) => accepted(b).some((y) => isPartOf(x, y) || isPartOf(y, x)));
}

/** What to play for an order: its notes from the bottom up, starting from the lowest that fits on the keys. */
export function recipeKeys(order: Order, low: number): number[] {
  const notes = order.chord.notes;
  const start = order.bass ? notes.findIndex((n) => n.pc === order.bass!.pc) : 0;
  const keys: number[] = [];
  let at = low;
  for (let i = 0; i < notes.length; i++) {
    const pc = notes[(start + i) % notes.length]!.pc;
    at += (pc - pitchClass(at) + 12) % 12;
    keys.push(at);
  }
  return keys;
}

/** Do these keys together make exactly what was ordered? */
export function cooks(order: Order, keys: readonly number[]): boolean {
  if (keys.length === 0) return false;
  const pcs = new Set(keys.map(pitchClass));
  if (order.bass && pitchClass(Math.min(...keys)) !== order.bass.pc) return false;
  return accepted(order).some((c) => c.notes.length === pcs.size && c.notes.every((n) => pcs.has(n.pc)));
}

// ---------------------------------------------------------------- levels

export type Dish = 'sundae' | 'burger' | 'fruit' | 'cake';

export interface ChefLevel {
  id: string;
  title: string;
  blurb: string;
  /** One idea, shown and read out before the kitchen opens. */
  lesson: string;
  /** The chord on the lesson's little keyboard. */
  example: Order;
  /** What customers can order. */
  orders: readonly Order[];
  /** Customers before the food critic. */
  customers: number;
  /** The critic's menu: a few chords in a row that make a tune together. */
  menu: readonly Order[];
  /** Most customers waiting at once. */
  seats: number;
  /** Seconds a customer waits at the start (it gets shorter). */
  patience: number;
  /** Seconds between customers. */
  gap: number;
  /** Light up the keys the first time each chord is ordered. */
  showNew: boolean;
  /** Always print the notes on the ticket. */
  showNotes: boolean;
  dishes: readonly Dish[];
  keys: { low: number; high: number };
}

const WHITE_SIX = [
  named('C'),
  named('F'),
  named('G'),
  named('A', 'minor'),
  named('D', 'minor'),
  named('E', 'minor'),
] as const;

const LAZY = [
  bottom('C', 'major', 'third'),
  bottom('C', 'major', 'fifth'),
  bottom('F', 'major', 'fifth'),
  bottom('F', 'major', 'third'),
  bottom('G', 'major', 'third'),
  bottom('G', 'major', 'fifth'),
  bottom('A', 'minor', 'third'),
];

const SEVENTHS = [
  named('G', 'dom7'),
  named('C', 'dom7'),
  named('D', 'dom7'),
  named('F', 'dom7'),
  named('A', 'min7'),
  named('D', 'min7'),
];

export const CHEF_LEVELS: readonly ChefLevel[] = [
  {
    id: 'three',
    title: 'First night',
    blurb: 'C, F and G. Three chords, eight monsters, no pressure.',
    lesson: 'A chord is three notes at once. Play one, skip one, play one, skip one, play one.',
    example: named('C'),
    orders: [named('C'), named('F'), named('G')],
    customers: 8,
    menu: [named('C'), named('F'), named('G'), named('C')],
    seats: 1,
    patience: 40,
    gap: 1.5,
    showNew: true,
    showNotes: true,
    dishes: ['sundae'],
    keys: { low: 60, high: 76 },
  },
  {
    id: 'mood',
    title: 'Mood swings',
    blurb: 'Major tastes happy. Minor tastes like a breakup.',
    lesson: 'The middle note sets the mood. Slide it down one key, and happy turns to heartbreak.',
    example: named('C', 'minor'),
    orders: WHITE_SIX,
    customers: 10,
    menu: [named('C'), named('A', 'minor'), named('F'), named('G')],
    seats: 2,
    patience: 38,
    gap: 6,
    showNew: true,
    showNotes: false,
    dishes: ['burger'],
    keys: { low: 60, high: 76 },
  },
  {
    id: 'choice',
    title: 'Surprise me',
    blurb: 'They won’t say what they want. Only how they feel.',
    lesson: 'Some monsters only tell you their mood. Any happy chord, or any sad one, will do.',
    example: mood('A', 'minor'),
    orders: [mood('C'), mood('A', 'minor'), ...WHITE_SIX],
    customers: 10,
    menu: [mood('A', 'minor'), mood('F'), mood('C'), mood('G')],
    seats: 2,
    patience: 36,
    gap: 5.5,
    showNew: false,
    showNotes: false,
    dishes: ['fruit'],
    keys: { low: 60, high: 76 },
  },
  {
    id: 'lazy',
    title: 'Upside down',
    blurb: 'Same notes, wrong way up. They like it like that.',
    lesson: 'Same notes, new order. Check which one they want at the bottom.',
    example: LAZY[0]!,
    orders: [named('C'), named('F'), named('G'), ...LAZY],
    customers: 10,
    menu: [named('C'), LAZY[2]!, LAZY[4]!, named('C')],
    seats: 2,
    patience: 38,
    gap: 6,
    showNew: true,
    showNotes: false,
    dishes: ['cake'],
    keys: { low: 60, high: 79 },
  },
  {
    id: 'spice',
    title: 'The dark keys',
    blurb: 'Chords with black keys in. Extra hot.',
    lesson: 'Count every key, black ones too. Happy goes up four, then three. Sad goes up three, then four.',
    example: named('D'),
    orders: [
      named('D'),
      named('A'),
      named('E'),
      named('C', 'minor'),
      named('F', 'minor'),
      named('G', 'minor'),
      named('E♭'),
      named('A♭'),
      named('B♭'),
    ],
    customers: 10,
    menu: [named('C', 'minor'), named('A♭'), named('E♭'), named('B♭')],
    seats: 2,
    patience: 40,
    gap: 6,
    showNew: true,
    showNotes: false,
    dishes: ['burger'],
    keys: { low: 60, high: 77 },
  },
  {
    id: 'seventh',
    title: 'Four on the fork',
    blurb: 'Sevenths: add a fourth note and it goes full jazz bar.',
    lesson: 'Build the chord, skip one more, and stack a fourth note on top. Instant jazz.',
    example: named('G', 'dom7'),
    orders: SEVENTHS,
    customers: 10,
    menu: [named('C', 'dom7'), named('F', 'dom7'), named('G', 'dom7'), named('C', 'dom7')],
    seats: 2,
    patience: 42,
    gap: 6.5,
    showNew: true,
    showNotes: false,
    dishes: ['sundae'],
    keys: { low: 60, high: 79 },
  },
  {
    id: 'ear',
    title: 'Off the menu',
    blurb: 'They hum it once. You work out what it is.',
    lesson: 'You only get the bottom note. Listen to the hum. Is it happy, or sad?',
    example: ear('C'),
    orders: ['C', 'D', 'F', 'G', 'A'].flatMap((r) => [ear(r), ear(r, 'minor')]),
    customers: 10,
    menu: [ear('C'), ear('C', 'minor'), ear('G', 'minor'), ear('C')],
    seats: 1,
    patience: 40,
    gap: 1.5,
    showNew: false,
    showNotes: false,
    dishes: ['fruit', 'cake'],
    keys: { low: 60, high: 76 },
  },
  {
    id: 'rush',
    title: 'Full moon',
    blurb: 'Everything on the menu. Everyone is hungry. Good luck.',
    lesson: 'Three monsters at once. Cook in any order, but watch who is about to lose it.',
    example: named('A', 'minor'),
    orders: [
      ...WHITE_SIX,
      ...WHITE_SIX,
      mood('C'),
      mood('A', 'minor'),
      ...LAZY.slice(0, 5),
      named('D'),
      named('A'),
      named('C', 'minor'),
      named('G', 'minor'),
      named('G', 'dom7'),
      named('C', 'dom7'),
    ],
    customers: 16,
    menu: [named('A', 'minor'), named('F'), named('C'), named('G')],
    seats: 3,
    patience: 34,
    gap: 4,
    showNew: false,
    showNotes: false,
    dishes: ['burger', 'sundae', 'cake', 'fruit'],
    keys: { low: 60, high: 79 },
  },
];

// ---------------------------------------------------------------- the game

/** Customers who come to the counter, and the critic at the end. */
export const GUESTS = ['vampire', 'zombie', 'alien', 'cyclops', 'werewolf', 'slime', 'skeleton', 'witch'] as const;
export type Guest = (typeof GUESTS)[number] | 'critic';

export type CustomerState = 'waiting' | 'served' | 'left';

/** 0 = just the order, 1 = the notes are on the ticket, 2 = the keys light up too. */
export type Help = 0 | 1 | 2;

export interface Customer {
  id: number;
  guest: Guest;
  /** Which seat at the counter (the critic sits in the middle). */
  seat: number;
  /** One order, or the critic's whole menu. */
  courses: readonly Order[];
  /** The course being cooked now. */
  course: number;
  state: CustomerState;
  /** Game time of arriving, being served or walking out. */
  since: number;
  arrived: number;
  /** 1 = just sat down, 0 = walks out. */
  patience: number;
  help: Help;
  /** Wrong notes while cooking for this customer. */
  mistakes: number;
  /** The last chord they got, for the picture. */
  got: ChefChord | null;
}

export const orderOf = (c: Customer): Order => c.courses[Math.min(c.course, c.courses.length - 1)]!;

export interface PanNote {
  midi: number;
  pc: number;
  /** Clock time it was played. */
  at: number;
  /** Stays until the dish is done (microphone, mouse). */
  sticky: boolean;
  /** Still held from the last dish: counts if the next one needs it, ignored if not. */
  stale: boolean;
  /** Doesn't belong: let go of it before the dish can be served. */
  bad: boolean;
}

/** Why a note was wrong, so the message can teach something. */
export type WrongReason = 'too-happy' | 'too-sad' | 'not-in-chord';

export type ChefEvent =
  | { type: 'arrive'; customer: Customer }
  | { type: 'add'; midi: number; pc: number }
  | { type: 'takeout'; midi: number }
  | { type: 'wrong'; midi: number; customer: Customer; reason: WrongReason }
  /** All the right notes, but a different one has to be at the bottom. */
  | { type: 'flip'; customer: Customer; bass: Ingredient }
  | {
      type: 'serve';
      customer: Customer;
      order: Order;
      chord: ChefChord;
      /** The keys it was cooked with, low to high. */
      keys: number[];
      together: boolean;
      coins: number;
      /** The last course: the customer is happy and leaves. */
      finished: boolean;
      /** The dish that set the kitchen on fire. */
      ignited: boolean;
      /** How the whole visit went, once it's over. */
      outcome: Outcome | null;
    }
  | { type: 'lost'; customer: Customer }
  | { type: 'end'; won: boolean };

/** This many dishes in a row without a slip and the kitchen is on fire: tips count double. */
export const FIRE = 5;
/** Customers who can walk out before the kitchen closes. */
export const HEARTS = 3;
/** Notes this close (seconds) count as played together. */
export const TOGETHER = 0.13;
/** How long someone who was served or walked out stays in the picture. */
export const LEAVE_TIME = 2.6;
/** The critic stays for the whole tune their menu makes. */
const CRITIC_STAYS = 5.4;
export const leaveTime = (c: Customer) => (c.guest === 'critic' && c.state === 'served' ? CRITIC_STAYS : LEAVE_TIME);
/** Right after serving, extra notes of the same chord (the other hand, a late finger) don't count as wrong. */
const AFTER_SERVE = 0.4;
/** Right after serving, nothing counts as wrong. */
const AFTER_SERVE_ANY = 0.15;
/** The microphone mishears notes played on top of each other, so quick strays are ignored. */
const MIC_STRAY = 0.4;
/** A real piano rings on: the microphone may hear the last chord again for a moment. */
const MIC_RING = 0.9;
const MISTAKE_COST = 0.06;

export interface PressOptions {
  /** The note stays in the pan after the key is let go. */
  sticky?: boolean;
  /** Pressing a sticky note again takes it out (mouse). */
  toggle?: boolean;
  /** From the microphone: strays are forgiven, and a ringing chord for longer. */
  mic?: boolean;
  /** Exact time of the press in seconds, on any steady clock (default: game time). */
  clock?: number;
}

export class ChefGame {
  readonly level: ChefLevel;
  customers: Customer[] = [];
  pan: PanNote[] = [];
  time = 0;
  hearts = HEARTS;
  coins = 0;
  /** Dishes served; every course of the critic's menu is one. */
  served = 0;
  wrong = 0;
  streak = 0;
  bestStreak = 0;
  togethers = 0;
  /** Everyone who came, in the order they left. */
  readonly visits: Visit[] = [];
  over = false;
  won = false;
  private arrived = 0;
  private criticSent = false;
  private nextArrival = 0.5;
  private nextId = 1;
  private seen = new Set<string>();
  private lastOrder: Order | null = null;
  private guests: Guest[] = [];
  private lastServe: { at: number; pcs: ReadonlySet<number> } = { at: -10, pcs: new Set() };
  private lastPress = -10;
  private random: () => number;

  constructor(level: ChefLevel, seed = Date.now()) {
    this.level = level;
    this.random = seeded(seed);
  }

  /** Every dish in the shift, the critic's menu included. */
  get total(): number {
    return this.level.customers + this.level.menu.length;
  }

  get onFire(): boolean {
    return this.streak >= FIRE;
  }

  /** How hot the kitchen is, 0 to 1: builds up to the fire, then keeps growing a little. */
  get heat(): number {
    return this.onFire ? Math.min(1, 0.7 + (this.streak - FIRE) * 0.06) : (this.streak / FIRE) * 0.35;
  }

  /** 0 when the kitchen opens, 1 when the last dish goes out (the sky outside follows it). */
  get progress(): number {
    return Math.min(1, (this.served + (HEARTS - this.hearts)) / this.total);
  }

  get waiting(): Customer[] {
    return this.customers.filter((c) => c.state === 'waiting');
  }

  /** The dish on the worktop: it changes from order to order. */
  get dish(): Dish {
    return this.level.dishes[this.served % this.level.dishes.length]!;
  }

  /** Notes that are part of the dish now. */
  private get active(): PanNote[] {
    return this.pan.filter((n) => !n.stale && !n.bad);
  }

  /** Who the player is cooking for: whoever the pan fits, and of those whoever has waited longest. */
  get focus(): Customer | null {
    const waiting = this.waiting;
    const pcs = this.active.map((n) => n.pc);
    const fitting = waiting.filter((c) => fitsOrder(orderOf(c), pcs));
    const from = fitting.length > 0 ? fitting : waiting;
    return from.reduce<Customer | null>((best, c) => (!best || c.patience < best.patience ? c : best), null);
  }

  /** What each note in the pan is in the dish being cooked (for its colour), low to high. */
  get layers(): { note: PanNote; ingredient: Ingredient }[] {
    const focus = this.focus;
    if (!focus) return [];
    const order = orderOf(focus);
    const pcs = this.active.map((n) => n.pc);
    if (pcs.length === 0) return [];
    // For "something happy", the chord that fits with the fewest surprises: lowest note as the root if it can be.
    const lowest = this.active.reduce((a, b) => (b.midi < a.midi ? b : a)).pc;
    const options = accepted(order).filter((c) => pcs.every((pc) => c.notes.some((n) => n.pc === pc)));
    const chord = options.find((c) => c.notes[0]!.pc === lowest) ?? options[0];
    if (!chord) return [];
    const seen = new Set<number>();
    return this.pan
      .filter((n) => !n.bad)
      .sort((a, b) => a.midi - b.midi)
      .flatMap((note) => {
        const ingredient = chord.notes.find((n) => n.pc === note.pc);
        if (!ingredient || seen.has(note.pc)) return [];
        seen.add(note.pc);
        return [{ note, ingredient }];
      });
  }

  // ---------------------------------------------------------- time

  update(dt: number): ChefEvent[] {
    if (this.over) return [];
    const events: ChefEvent[] = [];
    dt = Math.min(dt, 0.1);
    this.time += dt;

    for (const c of this.hearts > 0 ? this.waiting : []) {
      // Time to walk in and say the order comes free.
      if (this.time - c.arrived < 1.2) continue;
      const hurry = 1 + 0.25 * this.progress;
      c.patience = Math.max(0, c.patience - (dt / this.level.patience) * hurry);
      if (c.patience < 0.5 && c.help < 1) c.help = 1;
      if (c.patience < 0.28 && c.help < 2) c.help = 2;
      if (c.patience <= 0) {
        c.state = 'left';
        c.since = this.time;
        this.hearts--;
        this.streak = 0;
        this.visits.push({ guest: c.guest, outcome: 'left' });
        events.push({ type: 'lost', customer: c });
        this.tidyPan();
      }
    }

    const leaving = this.customers.some((c) => c.state !== 'waiting');
    this.customers = this.customers.filter((c) => c.state === 'waiting' || this.time - c.since < leaveTime(c));

    if (this.hearts <= 0) {
      // Let the last one reach the door first.
      if (!leaving) this.finish(false, events);
      return events;
    }

    const waiting = this.waiting;
    if (this.arrived < this.level.customers) {
      const seat = this.freeSeat();
      if (waiting.length === 0) this.nextArrival = Math.min(this.nextArrival, this.time + 1);
      if (this.time >= this.nextArrival && seat !== null) {
        const c = this.seatCustomer(seat);
        if (c) events.push({ type: 'arrive', customer: c });
        this.nextArrival = this.time + (c ? this.level.gap : 0.5);
      }
    } else if (this.customers.length === 0) {
      if (!this.criticSent) {
        this.criticSent = true;
        events.push({ type: 'arrive', customer: this.add('critic', (this.level.seats - 1) / 2, this.level.menu) });
      } else this.finish(true, events);
    }
    return events;
  }

  private finish(won: boolean, events: ChefEvent[]): void {
    this.over = true;
    this.won = won;
    events.push({ type: 'end', won });
  }

  private freeSeat(): number | null {
    if (this.waiting.length >= this.level.seats) return null;
    const free: number[] = [];
    for (let s = 0; s < this.level.seats; s++) if (!this.customers.some((c) => c.seat === s)) free.push(s);
    return free.length === 0 ? null : free[Math.floor(this.random() * free.length)]!;
  }

  private add(guest: Guest, seat: number, courses: readonly Order[]): Customer {
    const c: Customer = {
      id: this.nextId++,
      guest,
      seat,
      courses,
      course: 0,
      state: 'waiting',
      since: this.time,
      arrived: this.time,
      patience: 1,
      help: 0,
      mistakes: 0,
      got: null,
    };
    c.help = this.firstHelp(courses[0]!, guest === 'critic');
    this.customers.push(c);
    return c;
  }

  private firstHelp(order: Order, critic = false): Help {
    const key = `${order.chord.id}/${order.bass?.pc ?? ''}`;
    const isNew = !this.seen.has(key);
    this.seen.add(key);
    if (this.level.showNew && isNew && !critic && order.kind !== 'ear') return 2;
    return this.level.showNotes ? 1 : 0;
  }

  private seatCustomer(seat: number): Customer | null {
    const waiting = this.waiting.map(orderOf);
    const options = this.level.orders.filter((o) => !waiting.some((w) => clash(o, w)));
    if (options.length === 0) return null;
    const fresh = options.filter((o) => !this.lastOrder || !sameOrder(o, this.lastOrder));
    // New chords come up soon, so every shift visits the whole menu.
    const unseen = fresh.filter((o) => !this.seen.has(`${o.chord.id}/${o.bass?.pc ?? ''}`));
    const from = unseen.length > 0 && this.random() < 0.6 ? unseen : fresh.length > 0 ? fresh : options;
    const order = from[Math.floor(this.random() * from.length)]!;
    this.lastOrder = order;
    this.arrived++;
    if (this.guests.length === 0) {
      // Everyone gets a turn before anyone comes back.
      this.guests = [...GUESTS];
      for (let i = this.guests.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.guests[i], this.guests[j]] = [this.guests[j]!, this.guests[i]!];
      }
    }
    const here = this.customers.map((c) => c.guest);
    const pick = Math.max(
      0,
      this.guests.findIndex((g) => !here.includes(g)),
    );
    const [guest] = this.guests.splice(pick, 1);
    return this.add(guest!, seat, [order]);
  }

  // ---------------------------------------------------------- playing

  private fits(notes: readonly PanNote[]): boolean {
    const pcs = notes.map((n) => n.pc);
    return this.waiting.some((c) => fitsOrder(orderOf(c), pcs));
  }

  press(
    midi: number,
    { sticky = false, toggle = false, mic = false, clock = this.time }: PressOptions = {},
  ): ChefEvent[] {
    if (this.over || this.hearts <= 0) return [];
    const pc = pitchClass(midi);
    const sincePress = clock - this.lastPress;
    this.lastPress = clock;
    const before = this.pan.find((n) => n.midi === midi);
    if (before?.sticky && sticky) {
      if (!toggle) return [];
      this.pan = this.pan.filter((n) => n !== before);
      return [{ type: 'takeout', midi }];
    }
    this.pan = this.pan.filter((n) => n !== before);
    const note: PanNote = { midi, pc, at: clock, sticky, stale: false, bad: false };

    const sinceServe = clock - this.lastServe.at;
    const late =
      sinceServe < AFTER_SERVE_ANY || (sinceServe < (mic ? MIC_RING : AFTER_SERVE) && this.lastServe.pcs.has(pc));
    if (late || this.waiting.length === 0) {
      // Nobody to cook for, or the tail of the last dish: no harm done.
      if (!sticky) this.pan.push({ ...note, stale: true });
      return [];
    }

    const events: ChefEvent[] = [];
    const active = this.active;
    if (this.fits([...active, note])) {
      this.pan.push(note);
      events.push({ type: 'add', midi, pc });
    } else if (sticky && active.length > 0 && this.fits([note])) {
      // Changed their mind: start the other customer's dish.
      this.pan = [...this.pan.filter((n) => !n.sticky), note];
      events.push({ type: 'add', midi, pc });
    } else {
      if (mic && sincePress < MIC_STRAY) return [];
      const customer = this.focus!;
      this.wrong++;
      this.streak = 0;
      customer.mistakes++;
      // Never the last straw: a slip shouldn't send anyone away on its own.
      customer.patience = Math.max(Math.min(customer.patience, 0.05), customer.patience - MISTAKE_COST);
      customer.help = Math.min(2, customer.help + 1) as Help;
      if (!sticky) this.pan.push({ ...note, bad: true });
      events.push({ type: 'wrong', midi, customer, reason: wrongReason(orderOf(customer), pc) });
      return events;
    }
    return [...events, ...this.tryServe(clock, true)];
  }

  release(midi: number, clock = this.time): ChefEvent[] {
    const note = this.pan.find((n) => n.midi === midi && !n.sticky);
    if (!note || this.over) return [];
    this.pan = this.pan.filter((n) => n !== note);
    // Letting go of a wrong key can leave a perfect chord behind.
    if (note.bad) return this.tryServe(clock, false);
    return note.stale ? [] : [{ type: 'takeout', midi }];
  }

  /** Show the recipe: first the notes on the ticket, then the keys. */
  showRecipe(id?: number): Customer | null {
    const c = id === undefined ? this.focus : (this.waiting.find((x) => x.id === id) ?? null);
    if (c) c.help = 2;
    return c;
  }

  /** The chord in the pan, if it's exactly what this order wants. */
  private cooked(order: Order): { chord: ChefChord; notes: PanNote[] } | null {
    const active = this.active;
    if (active.length === 0) return null;
    for (const chord of accepted(order)) {
      const has = (n: PanNote) => chord.notes.some((i) => i.pc === n.pc);
      if (!active.every(has)) continue;
      const notes = this.pan.filter((n) => !n.bad && has(n));
      if (chord.notes.every((i) => notes.some((n) => n.pc === i.pc))) return { chord, notes };
    }
    return null;
  }

  private tryServe(clock: number, fresh: boolean): ChefEvent[] {
    if (this.pan.some((n) => n.bad)) return [];
    // Picky customers first ("C major" before "something happy"), then whoever has waited longest.
    const waiting = this.waiting.sort(
      (a, b) => Number(orderOf(a).kind === 'mood') - Number(orderOf(b).kind === 'mood') || a.patience - b.patience,
    );
    let flipped: ChefEvent | null = null;
    for (const customer of waiting) {
      const order = orderOf(customer);
      const dish = this.cooked(order);
      if (!dish) continue;
      const notes = [...dish.notes].sort((a, b) => a.midi - b.midi);
      if (order.bass && notes[0]!.pc !== order.bass.pc) {
        flipped ??= { type: 'flip', customer, bass: order.bass };
        continue;
      }
      return [this.serve(customer, order, dish.chord, notes, clock)];
    }
    if (flipped && fresh && flipped.type === 'flip') {
      flipped.customer.help = 2;
      // One note at a time, there's no moving a note: start the dish again.
      this.pan = this.pan.filter((n) => !n.sticky);
      return [flipped];
    }
    return [];
  }

  private serve(customer: Customer, order: Order, chord: ChefChord, notes: PanNote[], clock: number): ChefEvent {
    const fresh = notes.filter((n) => !n.stale);
    const times = fresh.map((n) => n.at);
    const together =
      fresh.every((n) => !n.sticky) && fresh.length >= 3 && Math.max(...times) - Math.min(...times) <= TOGETHER;
    this.served++;
    // The dish that lights the fire is paid as usual; the ones after it count double.
    const double = this.onFire;
    this.streak++;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    if (together) this.togethers++;
    // Quick, tidy and from memory all earn a bigger tip.
    const coins =
      (5 +
        Math.round(5 * customer.patience) +
        (together ? 3 : 0) +
        (customer.help === 0 ? 3 : 0) +
        Math.min(5, Math.floor(this.streak / 3))) *
      (double ? 2 : 1);
    this.coins += coins;
    this.lastServe = { at: clock, pcs: new Set(chord.notes.map((n) => n.pc)) };
    customer.got = chord;
    customer.course++;
    const finished = customer.course >= customer.courses.length;
    let outcome: Outcome | null = null;
    if (finished) {
      outcome = customer.mistakes === 0 && customer.patience > 0.4 ? 'great' : 'fine';
      this.visits.push({ guest: customer.guest, outcome });
      customer.state = 'served';
      customer.since = this.time;
      // Bring the next one in without a long wait.
      this.nextArrival = Math.min(this.nextArrival, this.time + 1.4);
    } else {
      customer.patience = Math.min(1, customer.patience + 0.6);
      customer.help = this.firstHelp(orderOf(customer), true);
    }
    this.pan = this.pan.filter((n) => !n.sticky).map((n) => ({ ...n, stale: true, bad: false }));
    return {
      type: 'serve',
      customer,
      order,
      chord,
      keys: notes.map((n) => n.midi),
      together,
      coins,
      finished,
      ignited: this.streak === FIRE,
      outcome,
    };
  }

  /** Someone left: whatever was cooking only for them goes. */
  private tidyPan(): void {
    if (this.waiting.length > 0 && this.fits(this.active)) return;
    this.pan = this.pan.filter((n) => !n.sticky).map((n) => ({ ...n, stale: true, bad: false }));
  }

  /** Dishes served out of dishes served plus wrong notes. */
  get accuracy(): number {
    const tries = this.served + this.wrong;
    return tries === 0 ? 0 : this.served / tries;
  }

  get stars(): number {
    return chefStars(this.won, HEARTS - this.hearts, this.accuracy);
  }
}

function fitsOrder(order: Order, pcs: readonly number[]): boolean {
  return accepted(order).some((c) => pcs.every((pc) => c.notes.some((n) => n.pc === pc)));
}

/** The middle note of the other mood is the most interesting mistake: say which way it went. */
function wrongReason(order: Order, pc: number): WrongReason {
  if (order.kind === 'mood') return 'not-in-chord';
  const third = order.chord.notes[1]!.pc;
  if (moodOf(order.chord) === 'happy' && pc === pitchClass(third - 1)) return 'too-sad';
  if (moodOf(order.chord) === 'sad' && pc === pitchClass(third + 1)) return 'too-happy';
  return 'not-in-chord';
}

export function chefStars(won: boolean, lost: number, accuracy: number): number {
  if (!won) return 0;
  if (lost === 0 && accuracy >= 0.8) return 3;
  if (lost <= 1 && accuracy >= 0.55) return 2;
  return 1;
}

// ---------------------------------------------------------------- records

export interface ChefBest {
  stars: number;
  coins: number;
}
export type ChefRecords = Record<string, ChefBest>;

export function isChefRecords(v: unknown): v is ChefRecords {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Object.values(v).every(
    (r) =>
      !!r &&
      typeof r === 'object' &&
      typeof (r as ChefBest).stars === 'number' &&
      typeof (r as ChefBest).coins === 'number',
  );
}

/** Keep the better stars and the bigger tips (they can come from different shifts). */
export function withChefBest(records: ChefRecords, id: string, stars: number, coins: number): ChefRecords {
  const old = records[id];
  return { ...records, [id]: { stars: Math.max(stars, old?.stars ?? 0), coins: Math.max(coins, old?.coins ?? 0) } };
}
