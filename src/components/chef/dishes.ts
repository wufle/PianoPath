/**
 * The dishes of Chord Chef. Every dish is a stack with one layer per note, in
 * the chord-tone colours. Units: (0, 0) is where the dish stands on the plate,
 * layers go up from there and are about 90 wide.
 */
import type { Dish, Mood, Role } from '../../music/chef';
import { FONT, INK, ROLE_COLOURS, box, darker, lighter, oval, shape, stroke } from './paint';

type Ctx = CanvasRenderingContext2D;

/** Height of one layer, and where the first one sits above the plate. */
export const DISH_SIZES: Record<Dish, { layer: number; base: number }> = {
  sundae: { layer: 27, base: 30 },
  burger: { layer: 21, base: 22 },
  fruit: { layer: 27, base: 16 },
  cake: { layer: 25, base: 16 },
};

/** The plate, bowl or bun a dish starts with. */
export function drawBase(c: Ctx, dish: Dish): void {
  // Plate and its shadow.
  oval(c, 0, 5, 66, 11, 'rgba(27, 31, 59, 0.2)');
  oval(c, 0, 0, 62, 11, '#E4E8F2');
  oval(c, 0, -2, 62, 10.5, '#FFFFFF');
  oval(c, 0, -2, 44, 6.5, '#EEF1F8');
  if (dish === 'sundae') {
    // A glass bowl on a foot.
    oval(c, 0, -3, 22, 4.5, '#BFE3F5');
    shape(c, 'M-4-4L-5-14L5-14L4-4z', '#A9D6EE');
    c.fillStyle = 'rgba(176, 222, 244, 0.9)';
    c.beginPath();
    c.moveTo(-46, -36);
    c.quadraticCurveTo(-38, -10, 0, -10);
    c.quadraticCurveTo(38, -10, 46, -36);
    c.closePath();
    c.fill();
    oval(c, 0, -36, 46, 7, '#D6F0FB');
  } else if (dish === 'burger') {
    box(c, -46, -21, 92, 19, [6, 6, 14, 14], '#E8A44C');
    box(c, -46, -21, 92, 7, 5, '#F6CE8C');
  } else if (dish === 'fruit') {
    box(c, -26, -10, 52, 9, 4, '#C98B52');
    box(c, -26, -10, 52, 3.5, 2, '#E0AB77');
  } else {
    shape(c, 'M-12-2L-8-10L8-10L12-2z', '#F7B7CB');
    oval(c, 0, -11, 54, 6, '#FFD3DF');
    oval(c, 0, -13, 54, 5.5, '#FFE6ED');
  }
}

/** The front of the glass goes over the first scoop; the stick runs through the fruit. */
export function drawFront(c: Ctx, dish: Dish): void {
  if (dish !== 'sundae') return;
  c.fillStyle = 'rgba(200, 234, 250, 0.42)';
  c.beginPath();
  c.moveTo(-46, -36);
  c.quadraticCurveTo(-38, -10, 0, -10);
  c.quadraticCurveTo(38, -10, 46, -36);
  c.quadraticCurveTo(0, -25, -46, -36);
  c.fill();
  stroke(c, 'M-36-30C-32-20-24-15-16-13', 'rgba(255,255,255,0.85)', 3);
}

function label(c: Ctx, name: string, y: number, size = 15): void {
  c.font = `800 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(27, 31, 59, 0.55)';
  c.lineWidth = 3.5;
  c.strokeText(name, 0, y);
  c.fillStyle = '#fff';
  c.fillText(name, 0, y);
}

/** One ingredient, standing on y = 0. `name` is printed on it when given. */
export function drawLayer(c: Ctx, dish: Dish, role: Role, name: string | null): void {
  const colour = ROLE_COLOURS[role];
  const light = lighter(colour, 0.35);
  const dark = darker(colour, 0.2);
  switch (dish) {
    case 'sundae': {
      const g = c.createRadialGradient(-12, -28, 4, 0, -16, 40);
      g.addColorStop(0, light);
      g.addColorStop(0.55, colour);
      g.addColorStop(1, dark);
      c.beginPath();
      c.ellipse(0, -16, 35, 22, 0, 0, Math.PI * 2);
      c.fillStyle = g;
      c.fill();
      // The frilly edge a scoop leaves.
      for (let i = -3; i <= 3; i++)
        oval(c, i * 10.5, -3 - Math.abs(i) * 0.9, 7, 5.5, i % 2 ? colour : darker(colour, 0.07));
      // Bits in the ice cream.
      for (const [x, y] of [
        [-22, -20],
        [20, -26],
        [25, -12],
        [-8, -33],
      ] as const)
        oval(c, x, y, 1.8, 1.8, lighter(colour, 0.6));
      if (name) label(c, name, -10, 15);
      break;
    }
    case 'burger': {
      if (role === 'root') {
        // Cheese, melting over the edge.
        box(c, -45, -19, 90, 17, 8, '#8A4B2A');
        box(c, -45, -19, 90, 6, 4, '#A6623B');
        shape(c, 'M-48-22L48-22L44-13L30-14L20-3L8-14L-18-14L-28-6L-38-14L-46-14z', colour);
        shape(c, 'M-48-22L48-22L47-18.500L-47-18.500z', light);
      } else if (role === 'third') {
        // Lettuce.
        shape(
          c,
          'M-50-9C-46-20-40-19-34-20L34-20C42-19 46-18 50-9C46-1 40-9 34-3C28 3 22-7 14-2C6 3 2-7-6-2C-14 3-18-7-26-2C-34 2-40-8-50-9z',
          colour,
        );
        stroke(c, 'M-40-13C-30-10-20-16-10-13M6-14C16-10 26-16 38-12', light, 2);
      } else if (role === 'fifth') {
        // Red onion rings.
        box(c, -45, -20, 90, 18, 9, colour);
        box(c, -41, -17, 82, 5, 2.5, '#EDE8FF');
        box(c, -41, -9, 82, 4, 2, light);
      } else {
        // Tomato.
        box(c, -46, -20, 92, 18, 9, colour);
        box(c, -42, -17, 84, 11, 5, lighter(colour, 0.22));
        for (const x of [-28, -9, 10, 29]) oval(c, x, -11, 5, 2.6, '#FFE3B0');
      }
      if (name) label(c, name, -11, 15);
      break;
    }
    case 'fruit': {
      c.fillStyle = '#D9A066';
      c.fillRect(-2.5, -29, 5, 32);
      if (role === 'root') {
        // Pineapple.
        box(c, -31, -25, 62, 24, 9, colour);
        box(c, -31, -25, 62, 8, 6, light);
        c.save();
        c.beginPath();
        c.roundRect(-31, -25, 62, 24, 9);
        c.clip();
        stroke(c, 'M-36-4L-14-30M-16 2L10-30M8 2L34-30M-36-20L-14 4M-12-30L14 4M12-30L36 2', dark, 1.6);
        c.restore();
      } else if (role === 'third') {
        // Kiwi.
        oval(c, 0, -13, 34, 13, '#8A6A45');
        oval(c, 0, -13.5, 31, 11.5, colour);
        oval(c, 0, -13.5, 12, 5, '#E9F7D8');
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          oval(c, Math.cos(a) * 18, -13.5 + Math.sin(a) * 7.2, 1.7, 1.3, INK);
        }
      } else if (role === 'fifth') {
        // Grapes.
        for (const [x, y] of [
          [-20, -9],
          [20, -9],
          [-11, -18],
          [11, -18],
          [0, -9],
        ] as const) {
          oval(c, x, y, 12, 10.5, colour);
          oval(c, x - 3.5, y - 4, 3.4, 2.4, light);
        }
      } else {
        // Strawberry.
        shape(c, 'M-28-18C-26-28 26-28 28-18C28-6 10 0 0 0C-10 0-28-6-28-18z', colour);
        for (const [x, y] of [
          [-15, -14],
          [15, -14],
          [-7, -7],
          [8, -7],
          [-4, -19],
          [5, -19],
        ] as const)
          oval(c, x, y, 1.3, 2, '#FFE3B0');
        shape(c, 'M-16-24L-6-20L0-25L6-20L16-24L10-28L-10-28z', '#3C9A52');
      }
      if (name) label(c, name, -13, 16);
      break;
    }
    case 'cake': {
      box(c, -42, -24, 84, 24, 7, colour);
      box(c, -42, -10, 84, 10, 6, dark);
      box(c, -42, -13, 84, 5, 2, '#FFF6E8');
      // Icing dripping over the top.
      shape(
        c,
        'M-42-21C-42-27 42-27 42-21L42-17C40-11 34-11 32-17C29-20 25-9 20-9C15-9 14-19 9-19C4-19 4-12-2-12C-8-12-8-19-14-19C-19-19-18-8-24-8C-30-8-29-18-34-17C-38-12-41-13-42-17z',
        light,
      );
      if (name) label(c, name, -13, 16);
      break;
    }
  }
}

/** The finishing touch when a dish is right. Happy dishes get something sunny, sad ones something blue. */
export function drawTopping(c: Ctx, dish: Dish, mood: Mood): void {
  switch (dish) {
    case 'sundae':
      shape(c, 'M-20 2C-24-6-14-10-12-10C-14-18-4-20-2-20C0-26 6-26 6-20C14-20 14-11 11-10C20-9 24-3 20 2z', '#FFFDF6');
      stroke(c, 'M-12-5C-4-2 6-3 13-6M-7-14C-2-12 3-12 8-14', '#EADFCB', 2);
      // Not a cherry.
      oval(c, 2, -30, 11, 11, '#FFFDF6');
      stroke(c, 'M-8-27C-5-25-4-23-4-21M11-24C9-24 7-22 6-20', '#F2545B', 1.6);
      oval(c, 4, -32, 5.6, 5.6, mood === 'happy' ? '#22B573' : '#3E8EF7');
      oval(c, 4.5, -32, 2.8, 2.8, INK);
      oval(c, 2.5, -35, 1.6, 1.6, '#fff');
      break;
    case 'burger':
      shape(c, 'M-47 1C-50-30 50-30 47 1C47 4-47 4-47 1z', '#E8A44C');
      shape(c, 'M-40-9C-36-25 18-28 30-19C10-22-26-20-40-9z', '#F9D79C');
      for (const [x, y] of [
        [-24, -13],
        [-8, -18],
        [9, -14],
        [24, -12],
        [0, -9],
      ] as const)
        oval(c, x, y, 3, 1.8, '#FFF6DC', 0.3);
      stroke(c, 'M0-22L0-44', '#C98B52', 2.6);
      // A little pirate flag.
      box(c, 0, -52, 28, 19, 2, INK);
      oval(c, 14, -44, 5.4, 4.8, mood === 'happy' ? '#FFC23D' : '#5AB8FF');
      box(c, 11, -42, 6, 5, 1, mood === 'happy' ? '#FFC23D' : '#5AB8FF');
      oval(c, 12, -44, 1.5, 1.6, INK);
      oval(c, 16, -44, 1.5, 1.6, INK);
      break;
    case 'fruit': {
      stroke(c, 'M0 2L0-24', '#D9A066', 4);
      const a = mood === 'happy' ? '#FF7AA2' : '#5AB8FF';
      shape(c, 'M-26-14C-20-34 20-34 26-14C20-19 14-18 9-14C5-19-5-19-9-14C-14-18-20-19-26-14z', a);
      shape(c, 'M-9-14C-8-24-4-29 0-29.500C4-29 8-24 9-14C5-19-5-19-9-14z', lighter(a, 0.55));
      break;
    }
    case 'cake':
      box(c, -3.5, -24, 7, 25, 3, mood === 'happy' ? '#FF7AA2' : '#5AB8FF');
      stroke(c, 'M-3-6L3-9M-3-13L3-16', '#fff', 2);
      shape(c, 'M0-42C7-34 6-26 0-25C-6-26-7-34 0-42z', '#FFC23D');
      shape(c, 'M0-36C3-32 3-28 0-27C-3-28-3-32 0-36z', '#FF8A3D');
      for (const x of [-27, 27]) {
        shape(c, `M${x - 8} 1C${x - 10}-10 ${x + 10}-10 ${x + 8} 1z`, '#F2545B');
        stroke(c, `M${x - 3}-9L${x}-6L${x + 3}-9`, '#3C9A52', 2.4);
      }
      break;
  }
}

/** What flies into the pan with a wrong note. */
export function drawJunk(c: Ctx, kind: number): void {
  switch (kind % 3) {
    case 0: // An old boot.
      shape(c, 'M-14-34L8-34L8-14C20-13 28-9 28 0L-14 0z', '#7B5A44');
      shape(c, 'M-16-37L10-37L10-29L-16-29z', '#9A7355');
      box(c, -16, -2, 46, 6, 2, '#3A2A33');
      stroke(c, 'M8-25L0-24M8-19L0-18M10-13L4-11', '#F1D6B4', 2.4);
      break;
    case 1: // A fish bone.
      stroke(c, 'M-20-14L14-14M-10-23L-7-5M-1-24L2-4M8-22L10-6', '#F4F0E6', 4);
      shape(c, 'M14-24C28-24 32-16 32-14C32-10 26-4 14-4z', '#F4F0E6');
      oval(c, 22, -16, 2.6, 2.6, INK);
      shape(c, 'M-20-14L-32-24L-29-14L-32-4z', '#F4F0E6');
      break;
    default: // A stripy sock.
      shape(c, 'M-12-38L8-38L8-16C18-14 26-10 25-3C24 3 12 3 2 1C-9-1-12-8-12-16z', '#EC7489');
      shape(c, 'M-12-32L8-32L8-27L-12-27zM-12-22L8-22L8-17L-12-17z', '#fff');
      shape(c, 'M25-3C24 3 16 3 12 2.500C13-4 18-8 22-9C24.500-7 25.300-5 25-3z', '#5AB8FF');
      break;
  }
}
