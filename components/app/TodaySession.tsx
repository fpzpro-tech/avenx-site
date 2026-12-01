"use client";

import Link from "next/link";
import { useState } from "react";

export type TodayItem = { id: string; name: string; exercises: number; sets: number; minutes: number; preview: string };

/** Séance du jour quand l'athlète a ses propres séances : flèches pour passer de l'une à l'autre. */
export function TodaySession({ items, start }: { items: TodayItem[]; start: number }) {
  const [i, setI] = useState(start);
  const s = items[i];
  const n = items.length;
  return (
    <section className="g-panel today rise" aria-label="Séance du jour">
      <div className="today-head">
        <p className="g-kicker gold">{i === start ? "Séance du jour" : `Séance ${i + 1} / ${n}`}</p>
        {n > 1 && (
          <div className="today-nav">
            <button onClick={() => setI((i - 1 + n) % n)} aria-label="Séance précédente">
              ‹
            </button>
            <span className="g-mono">
              {i + 1}/{n}
            </span>
            <button onClick={() => setI((i + 1) % n)} aria-label="Séance suivante">
              ›
            </button>
          </div>
        )}
      </div>
      <h2 className="today-name">{s.name}</h2>
      <p className="g-muted today-meta">
        {s.exercises} exercice{s.exercises > 1 ? "s" : ""} · {s.sets} séries · ≈ {s.minutes} min
      </p>
      <p className="today-preview">{s.preview}</p>
      {n > 1 && (
        <div className="today-dots" aria-hidden>
          {items.map((x, k) => (
            <i key={x.id} className={k === i ? "on" : ""} />
          ))}
        </div>
      )}
      <Link href={`/app/seance/perso/lancer?t=${s.id}`} className="g-btn xl block gold">
        <span className="g-key">A</span>
        Démarrer
      </Link>
      <div className="today-links">
        <Link href="/app/seance/perso" className="g-link g-mono">
          Mes séances ›
        </Link>
        <Link href="/app/seance" className="g-link g-mono">
          Programme du coach ›
        </Link>
      </div>
    </section>
  );
}
