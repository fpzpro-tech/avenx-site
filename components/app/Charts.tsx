"use client";

import { useState } from "react";

const nf = new Intl.NumberFormat("fr-FR");
const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

/** Échelle « propre » : 0 → max arrondi, 3 graduations. */
function niceMax(v: number) {
  if (v <= 0) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 3, 4, 5, 6, 8, 10].find((s) => s * pow >= v)! * pow;
}

const compact = (v: number) => (v >= 10000 ? `${nf.format(Math.round(v / 100) / 10)} k` : nf.format(Math.round(v * 10) / 10));

type Col = { label: string; sub: string; value: number };

/** Colonnes d'une seule série (séances ou volume par semaine), info au survol ou au toucher. */
export function ColumnChart({ data, unit, title }: { data: Col[]; unit: string; title: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 340;
  const H = 150;
  const pad = { l: 34, r: 6, t: 12, b: 22 };
  const max = niceMax(Math.max(...data.map((d) => d.value)));
  const band = (W - pad.l - pad.r) / data.length;
  const bw = Math.min(18, band - 4);
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const ticks = [0, max / 2, max];
  const active = hover ?? data.length - 1;
  const a = data[active];

  return (
    <figure className="chart">
      <figcaption className="chart-head">
        <span>{title}</span>
        <b>
          {nf.format(Math.round(a.value))} <small>{unit}</small>
        </b>
        <small>{hover === null ? "cette semaine" : a.sub}</small>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="chart-grid" />
            <text x={pad.l - 6} y={y(t) + 4} className="chart-tick" textAnchor="end">
              {compact(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = pad.l + band * i + (band - bw) / 2;
          const top = y(d.value);
          const h = H - pad.b - top;
          const r = Math.min(4, h);
          return (
            <g key={d.sub} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <rect x={pad.l + band * i} y={pad.t} width={band} height={H - pad.t - pad.b} fill="transparent" />
              {d.value > 0 && (
                <path
                  className={`chart-bar${i === active ? " on" : ""}`}
                  d={`M${x},${H - pad.b} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${H - pad.b} Z`}
                />
              )}
              {(i % 3 === 2 || i === data.length - 1) && (
                <text x={x + bw / 2} y={H - 6} className="chart-tick" textAnchor="middle">
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="chart-axis" />
      </svg>
    </figure>
  );
}

/** Courbe d'une série (1RM estimé d'un exercice), réticule au survol. */
export function LineChart({ points, unit }: { points: { date: string; value: number }[]; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 340;
  const H = 160;
  const pad = { l: 34, r: 12, t: 14, b: 22 };
  const vals = points.map((p) => p.value);
  const lo = Math.max(0, Math.floor(Math.min(...vals) * 0.9));
  const hi = Math.ceil(Math.max(...vals) * 1.05) || 1;
  const n = points.length;
  const x = (i: number) => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : ((W - pad.l - pad.r) * i) / (n - 1));
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - (v - lo) / Math.max(1, hi - lo));
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const active = hover ?? n - 1;
  const ap = points[active];

  function move(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setHover(best);
  }

  return (
    <figure className="chart">
      <figcaption className="chart-head">
        <span>1RM estimé</span>
        <b>
          {nf.format(ap.value)} <small>{unit}</small>
        </b>
        <small>{fmtDay(ap.date)}</small>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Évolution du 1RM estimé" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
        {[lo, (lo + hi) / 2, hi].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="chart-grid" />
            <text x={pad.l - 6} y={y(t) + 4} className="chart-tick" textAnchor="end">
              {compact(t)}
            </text>
          </g>
        ))}
        <path d={`${d} L${x(n - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`} className="chart-area" />
        <path d={d} className="chart-line" />
        <line x1={x(active)} x2={x(active)} y1={pad.t} y2={H - pad.b} className="chart-cross" />
        <circle cx={x(active)} cy={y(ap.value)} r={5} className="chart-dot" />
        <text x={pad.l} y={H - 6} className="chart-tick">
          {fmtDay(points[0].date)}
        </text>
        {n > 1 && (
          <text x={W - pad.r} y={H - 6} className="chart-tick" textAnchor="end">
            {fmtDay(points[n - 1].date)}
          </text>
        )}
      </svg>
    </figure>
  );
}
