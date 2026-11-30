"use client";

import { useState } from "react";
import { LineChart } from "@/components/app/Charts";
import type { ExerciseRecord } from "@/lib/game/history";

const nf = new Intl.NumberFormat("fr-FR");
const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

export function RecordsPanel({ list }: { list: ExerciseRecord[] }) {
  const [sel, setSel] = useState(list[0]?.id ?? null);
  const cur = list.find((r) => r.id === sel) ?? list[0];
  if (!cur) return null;
  const weighted = cur.best.kg !== null && cur.best.kg > 0;

  return (
    <>
      <div className="g-panel pad rec-focus">
        <p className="g-kicker gold">{cur.name}</p>
        {cur.points.length > 1 ? (
          <LineChart points={cur.points} unit={weighted ? "kg" : "reps"} />
        ) : (
          <p className="g-muted">Refais cet exercice pour voir ta courbe de progression.</p>
        )}
      </div>
      <ul className="rec-list">
        {list.map((r) => {
          const w = r.best.kg !== null && r.best.kg > 0;
          return (
            <li key={r.id}>
              <button className={`g-panel${r.id === cur.id ? " on" : ""}`} onClick={() => setSel(r.id)} aria-pressed={r.id === cur.id}>
                <span className="rec-name">
                  <strong>{r.name}</strong>
                  <small>
                    {r.sessions} séance{r.sessions > 1 ? "s" : ""} · record le {fmtDay(r.best.date)}
                  </small>
                </span>
                <span className="rec-best">
                  <b>{w ? `${nf.format(r.best.kg!)} kg` : `${r.best.reps} reps`}</b>
                  <small>{w ? `× ${r.best.reps} · 1RM ${nf.format(Math.round(r.e1rm))} kg` : "meilleure série"}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
