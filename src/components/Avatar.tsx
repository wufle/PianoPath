/**
 * Little characters for player profiles: a coloured shape with a face.
 * Stored on the profile by id (e.g. "sun-flower").
 */
const COLOURS = {
  sun: '#FFC23D',
  sky: '#5AB8FF',
  mint: '#2FC59E',
  rose: '#FF7AA2',
  grape: '#A98BFF',
  tangerine: '#FF8A3D',
} as const;

export type Shape = 'round' | 'square' | 'flower' | 'drop';

/** The curvy shapes, also drawn on a canvas by Chord Chef. */
export const AVATAR_PATHS = {
  flower:
    'M50 8c8 0 12 7 14 11 5-2 13-3 18 3s2 13 0 17c4 3 9 9 6 16s-10 9-15 9c0 5-3 13-10 15s-11-3-13-6c-3 3-8 8-14 6s-9-10-9-15c-5 0-12-2-15-9s2-13 6-16c-2-4-5-11 0-17s13-5 18-3c2-4 6-11 14-11z',
  drop: 'M50 8c14 16 38 34 38 54a38 38 0 0 1-76 0c0-20 24-38 38-54z',
} as const;

const SHAPES: Record<Shape, React.ReactNode> = {
  round: <circle cx="50" cy="52" r="40" />,
  square: <rect x="12" y="14" width="76" height="76" rx="26" />,
  flower: <path d={AVATAR_PATHS.flower} />,
  drop: <path d={AVATAR_PATHS.drop} />,
};

export const AVATARS: string[] = (
  [
    ['sun', 'round'],
    ['sky', 'square'],
    ['mint', 'flower'],
    ['rose', 'drop'],
    ['grape', 'round'],
    ['tangerine', 'square'],
    ['sky', 'flower'],
    ['sun', 'drop'],
    ['rose', 'square'],
    ['mint', 'round'],
    ['tangerine', 'flower'],
    ['grape', 'drop'],
  ] as const
).map(([c, s]) => `${c}-${s}`);

/** What a character looks like, from its id. */
export function parseAvatar(id: string): { colour: string; shape: Shape; face: number } {
  // Profiles made before characters existed stored an emoji; give them a character.
  const known = AVATARS.includes(id)
    ? id
    : AVATARS[[...id].reduce((a, ch) => a + ch.codePointAt(0)!, 0) % AVATARS.length]!;
  const [c, s] = known.split('-') as [keyof typeof COLOURS, Shape];
  return { colour: COLOURS[c], shape: s, face: AVATARS.indexOf(known) % 3 };
}

export function Avatar({ id, size = 40 }: { id: string; size?: number }) {
  const { colour, shape, face } = parseAvatar(id);
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="avatar" aria-hidden>
      <g fill={colour}>{SHAPES[shape]}</g>
      {/* Eyes */}
      {face === 2 ? (
        <path d="M33 50q5-6 10 0M57 50q5-6 10 0" stroke="#1B1F3B" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      ) : (
        <>
          <circle cx="38" cy="50" r="6" fill="#1B1F3B" />
          <circle cx="62" cy="50" r="6" fill="#1B1F3B" />
          <circle cx="40" cy="48" r="2" fill="#fff" />
          <circle cx="64" cy="48" r="2" fill="#fff" />
        </>
      )}
      {/* Cheeks */}
      <circle cx="28" cy="62" r="5" fill="#fff" opacity="0.35" />
      <circle cx="72" cy="62" r="5" fill="#fff" opacity="0.35" />
      {/* Mouth */}
      {face === 1 ? (
        <ellipse cx="50" cy="66" rx="6" ry="5" fill="#1B1F3B" />
      ) : (
        <path d="M42 63q8 8 16 0" stroke="#1B1F3B" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}
