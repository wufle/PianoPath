/** Runaway Train's picture on Home: a black engine shooting fire through a ring, with jaws right behind it. */
export function TrainArt() {
  const teeth = [0, 1, 2, 3, 4];
  return (
    <svg viewBox="0 0 120 64" className="art play-art train-art" aria-hidden>
      <defs>
        <linearGradient id="train-night" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#140B33" />
          <stop offset="0.6" stopColor="#4A2170" />
          <stop offset="1" stopColor="#E0567E" />
        </linearGradient>
      </defs>
      <rect width={120} height={64} rx={9} fill="url(#train-night)" />
      <circle cx={98} cy={17} r={9.5} fill="#FFE9A8" />
      <path d="M0 50q20-7 42-3t44-2 34 1v18H0z" fill="#2C1B47" />
      {/* Track */}
      <rect x={0} y={55.4} width={120} height={8.6} fill="#170E2D" />
      <rect x={0} y={54.6} width={120} height={1.6} fill="#A9B3D8" />
      {/* The jaws behind */}
      <path d="M-2 12q16-4 24 4l14 9q4 3 1 7L20 30l-6 9 21 8q3 4-3 6l-34 1z" fill="#1B2230" />
      <path d="M4 12l1-9 7 7zM15 13l4-8 3 10z" fill="#1B2230" />
      <path d="M14 39l6-9 17 2-4 14z" fill="#7A1A3A" />
      <g fill="#fff">
        {teeth.map((i) => (
          <path key={i} d={`M${19.5 + i * 3.5} ${29.8 + i * 0.4}h3.4l-1.7 5.2z`} />
        ))}
        {teeth.slice(0, 4).map((i) => (
          <path key={i} d={`M${17.5 + i * 4} ${40.8 + i * 1.5}l3.4 1.3-.7-5.4z`} />
        ))}
      </g>
      <path d="M16 19.5l9 3.5q-6 3-9-3.5z" fill="#FFB02E" />
      {/* Fire, up through the ring */}
      <path d="M77.5 24c-7-7-2-11-1.500-21 3 5 9 10 5.500 21z" fill="#FF7A2E" />
      <path d="M78 24c-3.500-5-.8-8 0-14 1.800 4 4 8 2.200 14z" fill="#FFF3C4" />
      <ellipse cx={78.6} cy={12.5} rx={9} ry={3} fill="none" stroke="#9DFF4F" strokeWidth={5} opacity={0.3} />
      <path d="M69.600 12.500a9 3 0 0 0 18 0" fill="none" stroke="#9DFF4F" strokeWidth={2.2} strokeLinecap="round" />
      {/* Engine */}
      <path d="M44 21.500h13.500l1.500 12h22l8 5.500v10H44z" fill="#14162B" />
      <path d="M41.500 22l2.500-3h12l4 3z" fill="#0A0B18" />
      <path d="M46.500 24h9.500l1 7.500H46.500z" fill="#FFC861" />
      <path d="M59 34h22l3 2.200H59z" fill="#5A628F" />
      <path d="M46 37h15l-2 3h13l-2 2.800h15l-19 2.700 2-2.700H52l2-2.900h-8z" fill="var(--unit)" />
      <path d="M83.500 38l5 3.200v2l-5-2.200z" fill="#FFF4B8" />
      <path d="M74.500 34l-1.200-10h10l-1.200 10z" fill="#14162B" />
      <rect x={72.4} y={22.4} width={12} height={2.6} rx={1} fill="#C9D1EA" />
      <path d="M86 45l5 1 8 8.500H86z" fill="#C9D1EA" />
      {(
        [
          [49, 4.4],
          [61, 5.8],
          [73, 5.8],
          [83, 4],
        ] as const
      ).map(([x, r]) => (
        <g key={x}>
          <circle cx={x} cy={54.6 - r} r={r} fill="#080914" />
          <circle cx={x} cy={54.6 - r} r={r * 0.66} fill="none" stroke="var(--unit)" strokeWidth={1.3} />
        </g>
      ))}
    </svg>
  );
}
