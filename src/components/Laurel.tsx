/** Rank number inside a laurel wreath: gold, silver or bronze for places 1 to 3. */
const TONES = {
  1: { a: '#f7d774', b: '#c8960c', text: '#7a5400' },
  2: { a: '#eef0f3', b: '#9aa3ad', text: '#4b535c' },
  3: { a: '#f1c39a', b: '#b06a32', text: '#6e3c14' },
} as const;

// One branch: leaves along a curve from the bottom to the top on the left side.
const LEAVES = [
  { x: 16, y: 43, r: -72 },
  { x: 10.5, y: 37.5, r: -55 },
  { x: 7, y: 30.5, r: -35 },
  { x: 6, y: 23, r: -14 },
  { x: 7.5, y: 15.5, r: 8 },
  { x: 11.5, y: 8.5, r: 30 },
  { x: 17, y: 3.5, r: 55 },
];

export function Laurel({ place, size = 56 }: { place: 1 | 2 | 3; size?: number }) {
  const t = TONES[place];
  const id = `laurel-${place}`;
  const branch = (
    <>
      <path d="M23 48 C 10 42, 4 26, 16 4" fill="none" stroke={`url(#${id})`} strokeWidth="2" strokeLinecap="round" />
      {LEAVES.map((l, i) => (
        <ellipse key={i} cx={l.x} cy={l.y} rx="3.1" ry="6.2" transform={`rotate(${l.r} ${l.x} ${l.y})`} fill={`url(#${id})`} />
      ))}
    </>
  );
  return (
    <svg width={size} height={size} viewBox="0 0 56 52" className="laurel" role="img" aria-label={`Number ${place}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={t.a} />
          <stop offset="1" stopColor={t.b} />
        </linearGradient>
      </defs>
      {branch}
      <g transform="translate(56 0) scale(-1 1)">{branch}</g>
      <text x="28" y="34" textAnchor="middle" fontSize="22" fontWeight="800" fill={t.text} fontFamily="var(--display)">
        {place}
      </text>
    </svg>
  );
}
