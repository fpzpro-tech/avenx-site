"use client";

import Link from "next/link";
import { useState } from "react";

export type TodayItem = {
  id: string;
  name: string;
  exercises: number;
  sets: number;
  minutes: number;
  preview: string;
  /** Jours choisis à la création (« le mardi »), ou null. */
  days: string | null;
  /** Prévue aujourd'hui. */
  planned: boolean;
};
export type CoachItem = { name: string; day: string; exercises: number; sets: number; minutes: number; preview: string; href: string };

/**
 * Séance du jour quand l'athlète a ses propres séances : flèches pour passer de l'une à l'autre,
 * et un bouton qui bascule sur la séance du coach (puis revient à la sienne).
 */
export function TodaySession({
  items,
  start,
  coach,
  today,
  inTraining = false,
}: {
  items: TodayItem[];
  start: number;
  coach: CoachItem | null;
  today: string;
  /** Dans l'onglet Training : le programme du coach est juste en dessous, pas de bascule. */
  inTraining?: boolean;
}) {
  const [i, setI] = useState(start);
  const [mode, setMode] = useState<"perso" | "coach">("perso");
  const n = items.length;

  if (mode === "coach" && coach) {
    return (
      <section className="g-panel today coach rise" aria-label="Séance du coach">
        <div className="today-head">
          <p className="g-kicker">Séance du coach · {today}</p>
        </div>
        <h2 className="today-name">{coach.name}</h2>
        <p className="g-muted today-meta">
          {coach.exercises} exercice{coach.exercises > 1 ? "s" : ""} · {coach.sets} séries · ≈ {coach.minutes} min · {coach.day === today ? "prévue aujourd’hui" : `prévue le ${coach.day.toLowerCase()}`}
        </p>
        <p className="today-preview">{coach.preview}</p>
        <Link href={coach.href} className="g-btn xl block">
          <span className="g-key">A</span>
          Démarrer
        </Link>
        <div className="today-switch">
          <button className="g-btn ghost block" onClick={() => setMode("perso")}>
            ← Revenir à ma séance
          </button>
        </div>
      </section>
    );
  }

  const s = items[i];
  return (
    <section className="g-panel today rise" aria-label="Séance du jour">
      <div className="today-head">
        <p className="g-kicker gold">{i === start ? `Séance du jour · ${today}` : `Ma séance ${i + 1} / ${n}`}</p>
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
        {s.days ? ` · ${s.planned ? "prévue aujourd’hui" : `prévue ${s.days}`}` : ""}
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
      <div className="today-switch">
        {inTraining ? null : coach ? (
          <button className="g-btn ghost block" onClick={() => setMode("coach")}>
            Voir la séance du coach
          </button>
        ) : (
          <Link className="g-btn ghost block" href="/app/training">
            Créer mon programme coach
          </Link>
        )}
        <Link href="/app/seance/perso" className="g-link g-mono">
          Gérer mes séances ›
        </Link>
      </div>
    </section>
  );
}
