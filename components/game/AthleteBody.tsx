import type { Rank } from "@/lib/game/levels";
import { Character } from "@/components/game/Character";
import { stageFor, stageImage } from "@/lib/avatar/body";

/**
 * Personnage du profil : homme ou femme selon le choix de l'athlète, qui change de forme avec le niveau.
 * « scene » : rendu complet en fond (profil) ; « buste » : recadrage pour les petits cadres (accueil).
 * Tant que le sexe n'est pas choisi, la silhouette néon prend le relais.
 */
export function AthleteBody({
  rank,
  level,
  gender,
  crop = "scene",
  platform = true,
  className = "",
}: {
  rank: Rank;
  level: number;
  gender: "male" | "female" | null;
  crop?: "scene" | "buste";
  platform?: boolean;
  className?: string;
}) {
  const src = stageImage(gender, level, crop);
  if (!src) return <Character rank={rank} level={level} gender={gender} platform={platform} className={className} />;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={`athlete-body ${crop} ${className}`}
        src={src}
        alt={`Ton personnage : ${gender === "female" ? "femme" : "homme"}, forme ${stageFor(level).n} sur 5`}
        style={{ ["--rank" as string]: rank.color }}
      />
      {crop === "scene" && <span className="athlete-shade" aria-hidden />}
    </>
  );
}
