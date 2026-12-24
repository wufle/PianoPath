/** Train Driver's picture on Home: a little engine puffing under a bell. */
export function TrainArt() {
  return (
    <svg viewBox="0 0 120 64" className="art play-art train-art" aria-hidden>
      {/* Track */}
      <g fill="currentColor" opacity={0.3}>
        {Array.from({ length: 11 }, (_, i) => (
          <rect key={i} x={4 + i * 10.6} y={56.5} width={5.5} height={2.6} rx={1} />
        ))}
      </g>
      <rect x={0} y={54.6} width={120} height={1.8} fill="currentColor" opacity={0.6} />
      {/* Steam */}
      <g fill="#fff" stroke="currentColor" strokeOpacity={0.14}>
        <circle cx={62} cy={8} r={5} />
        <circle cx={70} cy={11} r={5.6} />
        <circle cx={76.5} cy={17} r={4} />
      </g>
      {/* Bell on its post */}
      <path d="M103 54.6V12.5q0-6-6-6h-3" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" />
      <path d="M93 7.5c-3.2.8-4 3-4 6 0 2.4-.8 3.6-2 4.5h12c-1.2-.9-2-2.1-2-4.5 0-3-.8-5.2-4-6z" fill="#F4B740" />
      <circle cx={93} cy={19.6} r={1.7} fill="#C98A22" />
      {/* Carriage */}
      <rect x={3} y={29} width={28} height={20} rx={3} fill="#5AB8FF" />
      <path d="M1.5 30.5q2-5 7-5h17q5 0 7 5z" fill="#1B1F3B" />
      {[7, 19].map((x) => (
        <rect key={x} x={x} y={33} width={8.5} height={8} rx={1.8} fill="#fff" />
      ))}
      <circle cx={11.3} cy={38.6} r={3.1} fill="#FFC23D" />
      <circle cx={10.6} cy={38} r={0.6} fill="#1B1F3B" />
      <circle cx={12.8} cy={38} r={0.6} fill="#1B1F3B" />
      <rect x={30} y={47} width={8} height={2.2} fill="#1B1F3B" />
      {/* Engine */}
      <rect x={37} y={23} width={14} height={26} rx={2} fill="var(--unit)" />
      <rect x={40} y={27} width={8} height={8} rx={1.6} fill="#fff" />
      <path d="M34.5 23.5q9.5-6 19 0v1.6h-19z" fill="#1B1F3B" />
      <rect x={49} y={31} width={33} height={17} rx={5} fill="var(--unit)" />
      <rect x={52} y={33.4} width={24} height={1.8} rx={0.9} fill="#fff" opacity={0.55} />
      <rect x={78} y={30.4} width={6.5} height={18.2} rx={2.4} fill="#1B1F3B" />
      <path d="M59 31.2q0-5.4 4.2-5.4t4.2 5.4z" fill="#F4B740" />
      <path d="M73.5 31l-1-7h7l-1 7z" fill="#1B1F3B" />
      <rect x={71.2} y={21.6} width={9.6} height={3.2} rx={1.4} fill="#F4B740" />
      <path d="M83 47h4l6 7H83z" fill="#F4B740" />
      <rect x={36} y={46.6} width={49} height={3} fill="#1B1F3B" />
      {(
        [
          [9.5, 3.6],
          [24.5, 3.6],
          [43, 5.4],
          [56, 6.4],
          [70, 6.4],
          [80.5, 4],
        ] as const
      ).map(([x, r]) => (
        <g key={x}>
          <circle cx={x} cy={54.4 - r} r={r} fill="#1B1F3B" />
          <circle cx={x} cy={54.4 - r} r={r * 0.5} fill="#fff" opacity={0.85} />
        </g>
      ))}
      <rect x={55} y={47} width={17} height={2.2} rx={1.1} fill="#C9CFE0" />
    </svg>
  );
}
