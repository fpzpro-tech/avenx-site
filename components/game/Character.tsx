import type { Rank } from "@/lib/game/levels";

/**
 * Personnage 2D de l'athlète : silhouette éclairée au néon dont la carrure,
 * l'aura et les accessoires évoluent avec le niveau et le rang.
 */
export function Character({
  rank,
  level,
  height = 300,
  platform = true,
  className,
}: {
  rank: Rank;
  level: number;
  height?: number;
  platform?: boolean;
  className?: string;
}) {
  const bulk = Math.min(1, Math.max(0, (level - 1) / 70));
  const S = 40 + bulk * 16; // demi-largeur des épaules
  const W = 23 + bulk * 3; // demi-largeur taille
  const arm = 15 + bulk * 8;
  const leg = 19 + bulk * 6;
  const c = 100;
  const id = `ch-${rank.name}`;
  const crowned = level >= 61;

  const torso = [
    `M${c - 9} 72`,
    `C${c - 18} 78 ${c - S + 8} 82 ${c - S} 94`,
    `C${c - S - 6} 104 ${c - S - 2} 118 ${c - S + 8} 124`,
    `C${c - W - 6} 140 ${c - W} 156 ${c - W} 170`,
    `L${c - W - 4} 184 L${c + W + 4} 184 L${c + W} 170`,
    `C${c + W} 156 ${c + W + 6} 140 ${c + S - 8} 124`,
    `C${c + S + 2} 118 ${c + S + 6} 104 ${c + S} 94`,
    `C${c + S - 8} 82 ${c + 18} 78 ${c + 9} 72 Z`,
  ].join(" ");

  const armL = `M${c - S + 2} 100 Q${c - S - 10} 140 ${c - S - 8} 168 Q${c - S - 10} 192 ${c - S - 6} 210`;
  const armR = `M${c + S - 2} 100 Q${c + S + 10} 140 ${c + S + 8} 168 Q${c + S + 10} 192 ${c + S + 6} 210`;
  const legL = `M${c - 14} 206 Q${c - 20} 246 ${c - 17} 286`;
  const legR = `M${c + 14} 206 Q${c + 20} 246 ${c + 17} 286`;

  return (
    <svg
      className={`game-character ${className ?? ""}`}
      viewBox="0 0 200 320"
      height={height}
      role="img"
      aria-label={`Personnage niveau ${level}, rang ${rank.name}`}
      style={{ ["--rank" as string]: rank.color }}
    >
      <defs>
        <radialGradient id={`${id}-aura`} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor={rank.color} stopOpacity="0.45" />
          <stop offset="60%" stopColor="#8b5cf6" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-skin`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#2a2148" />
          <stop offset="50%" stopColor="#151027" />
          <stop offset="100%" stopColor="#2a2148" />
        </linearGradient>
        <linearGradient id={`${id}-shorts`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1a1330" />
          <stop offset="100%" stopColor="#0c0918" />
        </linearGradient>
        <filter id={`${id}-glow`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <ellipse cx="100" cy="150" rx="98" ry="150" fill={`url(#${id}-aura)`} />

      {platform && (
        <g className="game-platform">
          <ellipse cx="100" cy="292" rx="70" ry="14" fill="none" stroke={rank.color} strokeOpacity="0.35" strokeWidth="1" />
          <ellipse cx="100" cy="292" rx="52" ry="9" fill={rank.color} fillOpacity="0.18" stroke={rank.color} strokeWidth="1.4" filter={`url(#${id}-glow)`} />
        </g>
      )}

      {/* contour lumineux */}
      <g stroke={rank.color} strokeLinecap="round" fill="none" filter={`url(#${id}-glow)`} opacity="0.9">
        <path d={armL} strokeWidth={arm + 3} />
        <path d={armR} strokeWidth={arm + 3} />
        <path d={legL} strokeWidth={leg + 3} />
        <path d={legR} strokeWidth={leg + 3} />
      </g>
      <path d={torso} fill="none" stroke={rank.color} strokeWidth="3" filter={`url(#${id}-glow)`} />
      <ellipse cx={c} cy="50" rx="18" ry="21" fill="none" stroke={rank.color} strokeWidth="2.5" filter={`url(#${id}-glow)`} />

      {/* corps */}
      <g stroke={`url(#${id}-skin)`} strokeLinecap="round" fill="none">
        <path d={armL} strokeWidth={arm} />
        <path d={armR} strokeWidth={arm} />
        <path d={legL} strokeWidth={leg} />
        <path d={legR} strokeWidth={leg} />
      </g>
      <rect x={c - 9} y="62" width="18" height="16" rx="4" fill="#1c1634" />
      <path d={torso} fill={`url(#${id}-skin)`} />
      <ellipse cx={c} cy="50" rx="16.5" ry="19.5" fill="#1a1430" />
      {/* coupe courte + barbe de trois jours */}
      <path d={`M${c - 17} 46 C${c - 18} 30 ${c - 8} 27 ${c} 27 C${c + 9} 27 ${c + 18} 31 ${c + 17} 46 C${c + 12} 38 ${c - 10} 36 ${c - 17} 46 Z`} fill="#0b0816" />
      <path d={`M${c - 14} 56 Q${c} 74 ${c + 14} 56`} fill="none" stroke="#0b0816" strokeWidth="4" strokeLinecap="round" opacity="0.8" />
      <path d={`M${c - 10} 41 h7 M${c + 3} 41 h7`} stroke="#0b0816" strokeWidth="2" strokeLinecap="round" />

      {/* musculature */}
      <g stroke="#ffffff" strokeOpacity="0.13" strokeWidth="1.2" fill="none" strokeLinecap="round">
        <path d={`M${c - S + 12} 108 Q${c - 16} 126 ${c} 118 Q${c + 16} 126 ${c + S - 12} 108`} />
        <path d={`M${c} 120 V176`} />
        <path d={`M${c - 12} 138 H${c + 12} M${c - 12} 152 H${c + 12} M${c - 11} 165 H${c + 11}`} />
      </g>

      {/* short */}
      <path d={`M${c - W - 5} 182 H${c + W + 5} L${c + W + 9} 222 L${c + 3} 224 L${c} 210 L${c - 3} 224 L${c - W - 9} 222 Z`} fill={`url(#${id}-shorts)`} stroke={rank.color} strokeWidth="1.2" />
      <rect x={c - W - 5} y="182" width={(W + 5) * 2} height="6" fill={rank.color} opacity="0.85" />

      {/* bandes de poignets */}
      <g fill={rank.color} opacity="0.9">
        <rect x={c - S - 6 - arm / 2} y="196" width={arm} height="5" rx="2" />
        <rect x={c + S + 6 - arm / 2} y="196" width={arm} height="5" rx="2" />
      </g>

      {/* regard */}
      <g fill={rank.color} filter={`url(#${id}-glow)`}>
        <ellipse cx={c - 6.5} cy="50" rx="3.2" ry="1.4" />
        <ellipse cx={c + 6.5} cy="50" rx="3.2" ry="1.4" />
      </g>

      {crowned && (
        <path d={`M${c - 14} 30 l-3 -14 9 7 8 -12 8 12 9 -7 -3 14 z`} fill="#f5d76e" stroke="#d4af37" strokeWidth="1" filter={`url(#${id}-glow)`} />
      )}
    </svg>
  );
}
