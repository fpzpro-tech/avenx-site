"use client";

import { useEffect, useState } from "react";
import type { Rank } from "@/lib/game/levels";
import { Character } from "@/components/game/Character";

/**
 * Personnage du profil : vrai rendu d'homme ou de femme (photo réaliste, tenue selon le rang).
 * Tant que le rendu n'est pas prêt (ou si le sexe n'est pas choisi), la silhouette néon reste affichée.
 */
export function AthleteBody({
  rank,
  level,
  gender,
  url,
  generate = true,
  platform = true,
  className = "",
}: {
  rank: Rank;
  level: number;
  gender: "male" | "female" | null;
  url: string | null;
  /** Lance la création du rendu s'il manque (profil). */
  generate?: boolean;
  platform?: boolean;
  className?: string;
}) {
  const [made, setMade] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const src = url ?? made;
  const busy = !src && !!gender && generate && !failed;

  useEffect(() => {
    if (!busy) return;
    let alive = true;
    fetch("/api/personnage", { method: "POST" })
      .then((r) => r.json())
      .then((b: { url?: string }) => {
        if (!alive) return;
        if (b.url) setMade(b.url);
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [busy]);

  if (src)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className={`athlete-body ${className}`}
        src={src}
        alt={`Ton athlète : ${gender === "female" ? "femme" : "homme"}, rang ${rank.name}`}
        style={{ ["--rank" as string]: rank.color }}
      />
    );

  return (
    <>
      <Character rank={rank} level={level} gender={gender} platform={platform} className={className} />
      {busy && <span className="athlete-wait g-mono">Création de ton athlète…</span>}
    </>
  );
}
