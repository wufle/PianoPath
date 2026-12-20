/** A small hand-drawn icon set: 24×24, round 2px strokes. */
const PATHS = {
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  play: <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" />,
  pause: (
    <>
      <rect x="6.5" y="5" width="3.5" height="14" rx="1.2" fill="currentColor" stroke="none" />
      <rect x="14" y="5" width="3.5" height="14" rx="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  restart: (
    <>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
      <path d="M4 4.5v4h4" />
    </>
  ),
  ear: (
    <>
      <path d="M7 10a5 5 0 0 1 10 0c0 3-3 3.6-3 6.5a3 3 0 0 1-5.5 1.6" />
      <path d="M10 10.5a2 2 0 0 1 4 0" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2L5.5 5.5" />
    </>
  ),
  note: (
    <>
      <path d="M9 18V6l10-2v12" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="16.5" cy="16" r="2.5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  /** Three notes stacked into a chord. */
  chord: (
    <>
      <path d="M15 5v12.5" />
      <ellipse cx="12.2" cy="18" rx="3" ry="2.2" fill="currentColor" stroke="none" />
      <ellipse cx="12.2" cy="13" rx="3" ry="2.2" fill="currentColor" stroke="none" />
      <ellipse cx="12.2" cy="8" rx="3" ry="2.2" fill="currentColor" stroke="none" />
    </>
  ),
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  chevron: <path d="M6 9l6 6 6-6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  drum: (
    <>
      <ellipse cx="12" cy="8" rx="8" ry="3.5" />
      <path d="M4 8v7c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5V8" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="3" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  star: (
    <path
      d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"
      fill="currentColor"
      strokeLinejoin="round"
    />
  ),
  flame: (
    <path
      d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.5 3-5.4 3.6-9.4 2.4 1.4 3.4 3.6 3.4 5.4.8-.6 1.4-1.6 1.6-2.8C16.4 10 18 12.6 18 15.4 18 18.6 15.6 21 12 21z"
      fill="currentColor"
    />
  ),
  keyboard: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
      <path d="M8 6v7M12 6v7M16 6v7M6.5 18v-5h3v5M14.5 18v-5h3v5" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </>
  ),
  turtle: (
    <>
      <path d="M4 15c0-4 3.6-7 8-7s8 3 8 7H4z" />
      <path d="M20 15h1.5a1.5 1.5 0 0 0 0-3H20M7 15v2.5M17 15v2.5" />
    </>
  ),
  metronome: (
    <>
      <path d="M9 3h6l4 18H5L9 3z" />
      <path d="M12 16l5-9M8 16h8" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  trash: (
    <>
      <path d="M4.5 7h15M10 7V4.5h4V7M6.5 7l1 13h9l1-13" />
    </>
  ),
  record: <circle cx="12" cy="12" r="6.5" fill="currentColor" stroke="none" />,
  save: (
    <>
      <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" />
      <path d="M4.5 14.5V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3.5" />
    </>
  ),
  install: (
    <>
      <rect x="3" y="4" width="18" height="12.5" rx="2" />
      <path d="M8.5 20h7M12 7.5v5.5M9.5 10.5L12 13l2.5-2.5" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" />
      <path d="M4.5 14.5V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3.5" />
    </>
  ),
  sound: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.5" r="4" />
      <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  guitar: (
    <>
      <path d="M13.2 10.8l6.3-6.3M18 3l3 3" />
      <path d="M12.6 11.4a3.2 3.2 0 0 0-4.3-.3 2.6 2.6 0 0 1-2 .8 3.8 3.8 0 0 0-2.7 6.5 3.8 3.8 0 0 0 6.5-2.7 2.6 2.6 0 0 1 .8-2 3.2 3.2 0 0 0 1.7-2.3z" />
      <circle cx="8.6" cy="15.4" r="1.2" />
    </>
  ),
  bass: (
    <>
      <path d="M11.5 12.5L20 4M18.5 2.5l3 3" />
      <path d="M11 13a2.8 2.8 0 0 0-3.7-.2 2.2 2.2 0 0 1-1.7.7 3.3 3.3 0 0 0-2.3 5.6 3.3 3.3 0 0 0 5.6-2.3 2.2 2.2 0 0 1 .7-1.7A2.8 2.8 0 0 0 11 13z" />
      <path d="M6.5 16.5l1 1" />
    </>
  ),
  violin: (
    <>
      <path d="M12 2.5V8" />
      <path d="M10 8h4c0 1.6-1.2 2-1.2 3.4 0 1.5 2.7 1.7 2.7 4.8a3.5 3.5 0 0 1-3.5 3.5h0a3.5 3.5 0 0 1-3.5-3.5c0-3.1 2.7-3.3 2.7-4.8C11.2 10 10 9.6 10 8z" />
      <path d="M12 19.7v1.8" />
    </>
  ),
  rotate: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2.5" transform="rotate(-90 12 12)" />
      <path d="M8.5 5.5A8 8 0 0 1 19 9" />
      <path d="M19 5v4h-4" />
    </>
  ),
  trumpet: (
    <>
      <path d="M3 10.5v3M3 12h11" />
      <path d="M14 9.5l6.5-3v11l-6.5-3z" />
      <path d="M6.5 12v-2.5M9 12v-2.5M11.5 12v-2.5" />
      <path d="M5 12v2.5a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2V12" />
    </>
  ),
  shaker: (
    <>
      <ellipse cx="9" cy="9" rx="5" ry="5.5" transform="rotate(-40 9 9)" />
      <path d="M12.6 12.6l6.9 6.9" />
      <path d="M7.5 7.5h.01M10 9.5h.01M8 10.5h.01" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
  shield: <path d="M12 3.5l7 2.6v5.4c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6.1z" />,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`icon ${className ?? ''}`}
      aria-hidden
    >
      {PATHS[name]}
    </svg>
  );
}
