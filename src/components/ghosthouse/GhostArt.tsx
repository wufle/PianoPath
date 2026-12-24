/** The Home tile's picture: the house at night, looking back, and something in front of it. */
export function GhostArt() {
  return (
    <svg viewBox="0 0 120 64" className="art" aria-hidden preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="gh-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0B1220" />
          <stop offset="1" stopColor="#2C4A46" />
        </linearGradient>
        <linearGradient id="gh-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D6F5EA" />
          <stop offset="0.6" stopColor="#5FBFA3" />
          <stop offset="1" stopColor="#1E4A44" />
        </linearGradient>
      </defs>
      <rect width="120" height="64" fill="url(#gh-sky)" />
      <circle cx="40" cy="19" r="14" fill="#E9F0D2" />
      <path d="M4 64V34L10 30L8 20L12 24L15 34L20 38V64zM8 32L2 27M11 28L17 22" fill="#070A12" stroke="#070A12" />
      <path d="M24 58V34L20 35L33 16L37 21V9H43V24L48 20L60 35L56 34V58z" fill="#0A0D18" />
      <path d="M29 38Q34 32 39 38Q34 42 29 38z" fill="#FF4B3A" />
      <path d="M43 38Q48 32 53 38Q48 42 43 38z" fill="#FF4B3A" />
      <path d="M34 34.500V41M48 34.500V41" stroke="#0A0D18" strokeWidth="1.6" />
      <path d="M31 48L35 45L38 48L41 45L44 48L47 45L51 48L47 54L44 51L41 55L38 51L35 54z" fill="#FFB547" />
      <path d="M0 57Q30 52 62 56T120 52V64H0z" fill="#070A12" />
      <path
        d="M72 52C70 40 73 34 73 27C73 16 80 11 88 11C96 11 103 16 103 27C103 34 106 40 104 52L101 62L97 54L93 63L88 55L83 63L79 54L75 61z"
        fill="url(#gh-body)"
      />
      <ellipse cx="82" cy="27" rx="4.200" ry="5" fill="#0A0714" />
      <ellipse cx="94" cy="27" rx="4.200" ry="5" fill="#0A0714" />
      <circle cx="81.500" cy="27.500" r="1.500" fill="#C8FF6B" />
      <circle cx="93.500" cy="27.500" r="1.500" fill="#C8FF6B" />
      <path d="M77 35Q88 40 99 35Q97 47 88 47Q79 47 77 35z" fill="#0A0714" />
      <path
        d="M78 35.500L80.500 40L83 37L86 41.500L88.500 37.700L91 41.500L94 37L96 40L98 35.500Q88 40 78 35.500z"
        fill="#F1F6E4"
      />
    </svg>
  );
}
