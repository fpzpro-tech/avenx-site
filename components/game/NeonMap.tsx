/**
 * Carte de ville néon, générée de façon déterministe (même graine = même ville).
 * Style « monde ouvert de nuit » : îlots sombres, avenues lumineuses, fleuve, parcs.
 * Les vraies salles (OpenStreetMap) remplaceront les repères de démonstration à l'étape 2.
 */

export type MapMarker = {
  id: string;
  x: number; // 0..400
  y: number; // 0..400
  kind: "gym" | "spot" | "mission" | "crown";
  label?: string;
  active?: boolean;
};

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type City = {
  blocks: { x: number; y: number; w: number; h: number; tall: boolean }[];
  minor: string[];
  avenues: string[];
  parks: { x: number; y: number; w: number; h: number }[];
};

const cache = new Map<number, City>();

function buildCity(seed: number): City {
  const hit = cache.get(seed);
  if (hit) return hit;
  const r = rng(seed);
  const blocks: City["blocks"] = [];
  const parks: City["parks"] = [];
  const minor: string[] = [];
  const step = 26;
  for (let gx = -40; gx < 440; gx += step) {
    for (let gy = -40; gy < 440; gy += step) {
      const roll = r();
      if (roll < 0.06) {
        parks.push({ x: gx + 3, y: gy + 3, w: step - 6, h: step - 6 });
        continue;
      }
      // 2 à 4 bâtiments par îlot
      const n = 2 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const w = 5 + r() * 9;
        const h = 5 + r() * 9;
        blocks.push({
          x: gx + 3 + r() * (step - 6 - w),
          y: gy + 3 + r() * (step - 6 - h),
          w,
          h,
          tall: r() < 0.18,
        });
      }
    }
  }
  for (let v = -40; v < 440; v += step) {
    minor.push(`M${v} -40V440`);
    minor.push(`M-40 ${v}H440`);
  }
  const avenues = [
    "M-40 300 C 60 280, 120 210, 200 200 S 330 150, 440 90",
    "M70 -40 C 90 80, 110 160, 150 230 S 210 360, 230 440",
    "M-40 120 H 120 L 180 150 H 440",
    "M300 -40 C 290 80, 320 170, 280 260 S 300 380, 360 440",
    "M-40 380 L 110 330 L 260 330 L 440 270",
    "M180 -40 L 205 120",
  ];
  const city = { blocks, minor, avenues, parks };
  cache.set(seed, city);
  return city;
}

const RIVER = "M-40 250 C 40 240, 80 290, 140 300 S 240 270, 280 320 S 380 360, 440 330 L440 360 C 380 390, 300 360, 270 345 S 160 330, 130 330 S 30 275, -40 280 Z";

function MarkerIcon({ m, onSelect }: { m: MapMarker; onSelect?: (id: string) => void }) {
  const color =
    m.kind === "gym" ? "var(--violet-2)" : m.kind === "spot" ? "var(--cyan)" : m.kind === "crown" ? "var(--gold-2)" : "var(--pink)";
  return (
    <g
      transform={`translate(${m.x} ${m.y})`}
      className={`nm-marker${m.active ? " on" : ""}`}
      onClick={onSelect ? (e) => { e.stopPropagation(); onSelect(m.id); } : undefined}
    >
      <line x1="0" y1="0" x2="0" y2="-20" stroke={color} strokeWidth="1" opacity="0.8" />
      <circle cx="0" cy="0" r="2.4" fill={color} />
      <g transform="translate(0 -30)">
        <circle r="10" fill="#0b0816" stroke={color} strokeWidth="1.6" filter="url(#nm-glow-soft)" />
        {m.kind === "gym" && (
          <path d="M-6 0h12M-6 -3v6M6 -3v6M-3.5 -4.5v9M3.5 -4.5v9" stroke={color} strokeWidth="1.6" strokeLinecap="round" fill="none" />
        )}
        {m.kind === "spot" && (
          <path d="M-5 4V-4M5 4V-4M-6.5 -4h13" stroke={color} strokeWidth="1.6" strokeLinecap="round" fill="none" />
        )}
        {m.kind === "mission" && <path d="M0 -5v6M0 4.2v.6" stroke={color} strokeWidth="2.2" strokeLinecap="round" />}
        {m.kind === "crown" && <path d="M-6 3l-1-7 4 3 3-5 3 5 4-3-1 7z" fill={color} />}
      </g>
    </g>
  );
}

export function NeonMap({
  seed = 7,
  markers = [],
  player = { x: 200, y: 205 },
  rotate = -14,
  className,
  title = "Carte de la ville",
  onSelect,
}: {
  seed?: number;
  markers?: MapMarker[];
  player?: { x: number; y: number } | null;
  rotate?: number;
  className?: string;
  title?: string;
  onSelect?: (id: string) => void;
}) {
  const c = buildCity(seed);
  return (
    <svg className={`neon-map ${className ?? ""}`} viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" role="img" aria-label={title}>
      <defs>
        <filter id="nm-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="nm-glow-soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <radialGradient id="nm-vignette" cx="50%" cy="50%" r="70%">
          <stop offset="55%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#05030b" stopOpacity="0.9" />
        </radialGradient>
        <linearGradient id="nm-water" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0d2a3d" />
          <stop offset="100%" stopColor="#081a2b" />
        </linearGradient>
      </defs>

      <rect width="400" height="400" fill="#0b0818" />
      <g transform={`rotate(${rotate} 200 200)`}>
        <path d={RIVER} fill="url(#nm-water)" stroke="#1ea7c9" strokeOpacity="0.45" strokeWidth="1" />
        {c.parks.map((p, i) => (
          <rect key={`p${i}`} {...p} rx="3" fill="#0f2a22" stroke="#1f6b4c" strokeOpacity="0.5" strokeWidth="0.6" />
        ))}
        <path d={c.minor.join("")} stroke="#2a1f4f" strokeWidth="1.1" />
        {c.blocks.map((b, i) => (
          <rect
            key={i}
            x={b.x}
            y={b.y}
            width={b.w}
            height={b.h}
            rx="0.8"
            fill={b.tall ? "#2a2052" : "#1a1436"}
            stroke={b.tall ? "#5b47a8" : "#2c2458"}
            strokeWidth="0.5"
          />
        ))}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {c.avenues.map((d, i) => (
            <path key={`ah${i}`} d={d} stroke={i % 3 === 1 ? "#ffb020" : "#ff2e88"} strokeWidth="5" strokeOpacity="0.25" filter="url(#nm-glow)" />
          ))}
          {c.avenues.map((d, i) => (
            <path key={`a${i}`} d={d} stroke={i % 3 === 1 ? "#ffd27a" : "#ff6bb0"} strokeWidth="1.6" />
          ))}
        </g>
      </g>

      <rect width="400" height="400" fill="url(#nm-vignette)" />

      {markers.map((m) => (
        <MarkerIcon key={m.id} m={m} onSelect={onSelect} />
      ))}

      {player && (
        <g transform={`translate(${player.x} ${player.y})`} className="nm-player">
          <circle r="16" fill="var(--violet)" opacity="0.18" />
          <circle r="9" fill="var(--violet)" opacity="0.3" />
          <path d="M0 -8 L6 6 L0 3 L-6 6 Z" fill="#fff" stroke="var(--violet)" strokeWidth="1.4" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

/** Repères de démonstration (aucune salle réelle). */
export const DEMO_MARKERS: MapMarker[] = [
  { id: "g1", x: 112, y: 150, kind: "gym" },
  { id: "g2", x: 268, y: 118, kind: "gym" },
  { id: "g3", x: 300, y: 250, kind: "gym", active: true },
  { id: "g4", x: 150, y: 290, kind: "gym" },
  { id: "s1", x: 230, y: 330, kind: "spot" },
  { id: "s2", x: 70, y: 240, kind: "spot" },
  { id: "c1", x: 205, y: 95, kind: "crown" },
  { id: "m1", x: 345, y: 175, kind: "mission" },
];
