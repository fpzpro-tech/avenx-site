"use client";

import { useEffect, useState } from "react";
import { readSeenXp, writeSeenXp } from "@/lib/social/pulse";

const nf = new Intl.NumberFormat("fr-FR");

/** Une activité plus récente que ça s'anime même la première fois qu'on voit l'athlète. */
const FIRST_LOOK_MS = 6 * 3600e3;

/**
 * Total d'XP d'un athlète qui « bouge » quand il a gagné de l'XP depuis la dernière fois
 * qu'on l'a vu sur cet appareil : le nombre monte doucement et un petit « +120 XP » s'affiche.
 * Sinon, c'est un simple nombre.
 */
export function XpTicker({
  id,
  xp,
  gained = 0,
  at = null,
  suffix = " XP",
  className,
}: {
  id: string;
  xp: number;
  /** XP de la dernière activité (sert la première fois qu'on voit l'athlète). */
  gained?: number;
  at?: string | null;
  suffix?: string;
  className?: string;
}) {
  const [shown, setShown] = useState(xp);
  const [delta, setDelta] = useState(0);

  useEffect(() => {
    const prev = readSeenXp()[id];
    let from: number | null = null;
    if (typeof prev === "number") {
      if (prev < xp) from = prev;
    } else if (gained > 0 && at && Date.now() - new Date(at).getTime() < FIRST_LOOK_MS) {
      from = Math.max(0, xp - gained);
    }
    writeSeenXp(id, xp);
    if (from === null) return;

    const diff = xp - from;
    // Le compteur saute à l'ancienne valeur et monte jusqu'à la nouvelle (sans animation si l'utilisateur la refuse).
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const t0 = performance.now() + 450;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 1400));
      const ease = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(from! + diff * ease));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    const start = requestAnimationFrame(() => {
      setDelta(diff);
      if (reduce) setShown(xp);
      else {
        setShown(from!);
        raf = requestAnimationFrame(step);
      }
    });
    return () => {
      cancelAnimationFrame(start);
      cancelAnimationFrame(raf);
    };
  }, [id, xp, gained, at]);

  return (
    <span className={`xp-ticker${delta > 0 ? " moving" : ""}${className ? ` ${className}` : ""}`}>
      {nf.format(shown)}
      {suffix}
      {delta > 0 && (
        <i className="xp-ticker-plus" aria-label={`+${nf.format(delta)} XP depuis ta dernière visite`}>
          +{nf.format(delta)}
        </i>
      )}
    </span>
  );
}
