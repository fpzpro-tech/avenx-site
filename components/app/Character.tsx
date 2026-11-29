import type { Rank } from "@/lib/game/levels";

/**
 * Personnage 2D de l'athlète. Version 1 : silhouette dont l'aura, l'emblème et
 * la carrure évoluent avec le rang. Les tenues et accessoires arrivent à l'étape 6.
 */
export function Character({ rank, level, size = 148 }: { rank: Rank; level: number; size?: number }) {
  const bulk = Math.min(1, level / 100);
  const shoulder = 22 + bulk * 8;
  const arm = 5 + bulk * 3;
  return (
    <svg
      className="ax-character"
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label={`Personnage niveau ${level}, rang ${rank.name}`}
      style={{ ["--rank" as string]: rank.color }}
    >
      <defs>
        <radialGradient id="ax-aura" cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor={rank.color} stopOpacity="0.55" />
          <stop offset="70%" stopColor={rank.color} stopOpacity="0.08" />
          <stop offset="100%" stopColor={rank.color} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="64" r="56" fill="url(#ax-aura)" />
      <ellipse cx="60" cy="110" rx="30" ry="4" fill={rank.color} opacity="0.35" />
      <g fill="#0b1230" stroke={rank.color} strokeWidth="2" strokeLinejoin="round">
        <circle cx="60" cy="30" r="11" />
        <path
          d={`M${60 - shoulder} 50 Q60 40 ${60 + shoulder} 50 L${60 + shoulder - 6} 78 L${60 + 9} 80 L${60 + 7} 108 L${60 - 7} 108 L${60 - 9} 80 L${60 - shoulder + 6} 78 Z`}
        />
        <path d={`M${60 - shoulder} 50 l-${arm + 2} 26 l${arm} 2 l${arm} -20`} />
        <path d={`M${60 + shoulder} 50 l${arm + 2} 26 l-${arm} 2 l-${arm} -20`} />
      </g>
      <path d="M54 58 h12 l-6 9 z" fill={rank.color} />
    </svg>
  );
}
