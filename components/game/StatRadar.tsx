export type Stat = { label: string; value: number };

export function StatRadar({ stats, size = 240 }: { stats: Stat[]; size?: number }) {
  const n = stats.length;
  const cx = 120;
  const cy = 120;
  const R = 82;
  const pt = (i: number, r: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };
  const ring = (f: number) => stats.map((_, i) => pt(i, R * f).join(",")).join(" ");
  const shape = stats.map((s, i) => pt(i, (R * Math.max(4, Math.min(100, s.value))) / 100).join(",")).join(" ");
  return (
    <svg viewBox="0 0 240 240" width={size} height={size} className="stat-radar" role="img" aria-label="Fiche de compétences">
      {[1, 0.75, 0.5, 0.25].map((f) => (
        <polygon key={f} points={ring(f)} fill="none" stroke="#2e2650" strokeWidth="1" />
      ))}
      {stats.map((_, i) => {
        const [x, y] = pt(i, R);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#2e2650" />;
      })}
      <polygon points={shape} fill="rgba(139,92,246,0.35)" stroke="#a78bfa" strokeWidth="2" strokeLinejoin="round" />
      {stats.map((s, i) => {
        const [x, y] = pt(i, R + 20);
        return (
          <text key={s.label} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="stat-radar-label">
            {s.label}
          </text>
        );
      })}
    </svg>
  );
}
