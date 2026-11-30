import { RANKS, type Rank } from "@/lib/game/levels";

export function RankEmblem({ rank, size = 44 }: { rank: Rank; size?: number }) {
  const i = RANKS.findIndex((r) => r.name === rank.name);
  const chevrons = (i % 3) + 1;
  const ring = i >= 3;
  const wings = i >= 6;
  const crown = i >= 9;
  const col = rank.color;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`Emblème ${rank.name}`} className="rank-emblem">
      {wings && (
        <g fill={col} opacity="0.75">
          <path d="M14 22 L2 18 L6 28 L1 34 L12 34 Z" />
          <path d="M50 22 L62 18 L58 28 L63 34 L52 34 Z" />
        </g>
      )}
      {ring && <circle cx="32" cy="33" r="25" fill="none" stroke={col} strokeOpacity="0.5" strokeWidth="1.5" strokeDasharray="3 3" />}
      <path d="M32 8 L50 15 V32 C50 44 42 52 32 57 C22 52 14 44 14 32 V15 Z" fill="#120d22" stroke={col} strokeWidth="2.5" />
      <path d="M32 12 L46 17.5 V32 C46 42 40 48.5 32 52.5" fill="none" stroke="#fff" strokeOpacity="0.15" strokeWidth="1.5" />
      {Array.from({ length: chevrons }).map((_, k) => (
        <path key={k} d={`M23 ${40 - k * 8} L32 ${34 - k * 8} L41 ${40 - k * 8}`} fill="none" stroke={col} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {crown && <path d="M24 9 l-2 -7 5 3 5 -5 5 5 5 -3 -2 7 z" fill="#f5d76e" />}
    </svg>
  );
}
