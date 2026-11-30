"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { activeLive, liveHref, loadRest, type WorkoutLog } from "@/lib/training/live";

const clock = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
};

/** Barre « séance en cours » affichée sur tous les écrans : la séance ne se coupe jamais. */
export function LiveBar() {
  const path = usePathname();
  const [state, setState] = useState<{ log: WorkoutLog; now: number; restUntil: number | null } | null>(null);

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const log = activeLive(now);
      const r = log ? loadRest() : null;
      setState(log ? { log, now, restUntil: r && r.until > now ? r.until : null } : null);
    };
    const t = setInterval(tick, 1000);
    queueMicrotask(tick);
    window.addEventListener("storage", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(t);
      window.removeEventListener("storage", tick);
      window.removeEventListener("focus", tick);
    };
  }, []);

  const inSession = path === "/app/seance" || path === "/app/seance/perso/lancer";
  if (!state || inSession) return null;
  const { log, now, restUntil } = state;
  const done = log.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const total = log.exercises.reduce((n, e) => n + e.sets.length, 0);

  return (
    <Link href={liveHref(log)} className="livebar" aria-label="Reprendre la séance en cours">
      <span className="livebar-dot" aria-hidden />
      <span className="livebar-text">
        <b>Séance en cours</b>
        <small>
          {log.focus} · {done}/{total} séries
        </small>
      </span>
      <span className="livebar-time">
        {restUntil ? <em>Repos {clock(restUntil - now)}</em> : null}
        <b>{clock(now - log.startedAt)}</b>
      </span>
      <span className="livebar-go" aria-hidden>
        ›
      </span>
    </Link>
  );
}
