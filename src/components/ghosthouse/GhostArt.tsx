/** The Home tile's picture: a crooked house at night with a ghost peeking round it. */
export function GhostArt() {
  return (
    <svg viewBox="0 0 120 64" className="art" aria-hidden preserveAspectRatio="xMidYMid slice">
      <rect width="120" height="64" fill="#2B2060" />
      <circle cx="97" cy="15" r="9" fill="#FFF4C8" />
      <circle cx="101" cy="13" r="1.6" fill="#E6D69A" />
      <circle cx="95" cy="18" r="1.1" fill="#E6D69A" />
      {[
        [12, 10],
        [28, 20],
        [76, 8],
        [112, 32],
        [8, 32],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="0.8" fill="#fff" />
      ))}
      <path d="M0 56Q30 44 62 50T120 48V64H0z" fill="#1A1242" />
      <path d="M30 56V30L26 31L40 14L44 19V12H49V24L56 32L52 31V56z" fill="#4A3A8C" />
      <path d="M26 31L40 14L56 32L52 31L40 19L30 30z" fill="#6A55B8" />
      <rect x="35" y="29" width="5.5" height="8" rx="2.7" fill="#FFC23D" />
      <rect x="43.5" y="29" width="5.5" height="8" rx="2.7" fill="#FFC23D" />
      <path d="M37 56V46a4 4 0 0 1 8 0V56z" fill="#FF8A3D" />
      <path
        d="M62 54V36C62 21 86 21 86 36V54Q83 58 80 54.500Q77 51 74 54.500Q71 58 68 54.500Q65 51 62 54z"
        fill="#F6F2FF"
      />
      <ellipse cx="69.5" cy="35.5" rx="2" ry="2.9" fill="#2A2450" />
      <ellipse cx="78.5" cy="35.5" rx="2" ry="2.9" fill="#2A2450" />
      <circle cx="70.2" cy="34.3" r="0.8" fill="#fff" />
      <circle cx="79.2" cy="34.3" r="0.8" fill="#fff" />
      <ellipse cx="74" cy="42" rx="2.3" ry="3" fill="#2A2450" />
      <ellipse cx="65.8" cy="40" rx="1.8" ry="1.1" fill="#FF9EC4" />
      <ellipse cx="82.2" cy="40" rx="1.8" ry="1.1" fill="#FF9EC4" />
    </svg>
  );
}
