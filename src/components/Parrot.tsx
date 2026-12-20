/** Echo, the parrot from the Echo Parrot game. Drawn in SVG; its mood comes from CSS classes. */

export type ParrotMood = 'idle' | 'sing' | 'happy' | 'sad';

export function Parrot({ mood = 'idle', size = 160 }: { mood?: ParrotMood; size?: number }) {
  return (
    <svg viewBox="0 0 120 130" width={size} height={size * (130 / 120)} className={`parrot ${mood}`} aria-hidden>
      {/* Branch */}
      <path d="M8 112c30-6 70-6 104-2" stroke="#8B5A2B" strokeWidth="7" strokeLinecap="round" fill="none" />
      <g className="parrot-bird">
        {/* Tail */}
        <path d="M52 92l-8 34 10-4 6-28z" fill="#3E8EF7" />
        <path d="M60 92l-2 36 9-6 1-30z" fill="#FFC23D" />
        {/* Body */}
        <ellipse cx="62" cy="72" rx="26" ry="32" fill="#F2545B" />
        {/* Wing */}
        <path className="parrot-wing" d="M44 62c-6 14-4 30 8 40 10-4 16-14 14-28-2-10-12-16-22-12z" fill="#2FC59E" />
        <path d="M48 86c4 8 8 12 10 14 4-2 6-6 6-10-6 0-12-2-16-4z" fill="#3E8EF7" />
        {/* Head */}
        <circle cx="66" cy="38" r="22" fill="#F2545B" />
        {/* Face patch and eye */}
        <ellipse cx="74" cy="36" rx="10" ry="9" fill="#fff" />
        <circle className="parrot-eye" cx="75" cy="35" r="4" fill="#1B1F3B" />
        <circle cx="76.4" cy="33.6" r="1.3" fill="#fff" />
        {/* Crest */}
        <path d="M54 20c-2-8 2-14 8-16-1 5 0 9 3 12zM62 17c2-7 8-10 14-9-3 3-5 7-5 11z" fill="#FFC23D" />
        {/* Beak: the lower half opens to sing */}
        <path className="parrot-beak-low" d="M80 44c6 0 10 2 11 6-4 2-9 1-12-2z" fill="#3A3F5C" />
        <path d="M78 30c10-2 18 4 17 16-1 3-3 5-5 6 0-5-4-9-12-10z" fill="#FFE08A" />
        {/* Feet */}
        <path d="M56 104v8M66 104v8" stroke="#3A3F5C" strokeWidth="4" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** One feather, for the lives counter. */
export function Feather({ on, size = 30 }: { on: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`feather${on ? ' on' : ''}`} aria-hidden>
      <path d="M19 3C11 4 5 10 5 18l2 1C9 12 13 7 19 3z" />
      <path d="M19 3c-1 7-5 13-12 16 1-6 5-12 12-16z" opacity="0.7" />
      <path d="M4 21l4-4" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
