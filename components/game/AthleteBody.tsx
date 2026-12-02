import type { Rank } from "@/lib/game/levels";
import { Character } from "@/components/game/Character";
import { stageFor, stageImage } from "@/lib/avatar/body";

/**
 * Personnage du profil : homme ou femme selon le choix de l'athlète, qui change d'étape avec le niveau.
 * Tant que l'image de l'étape n'existe pas, la silhouette néon prend le relais.
 */
export function AthleteBody({
  rank,
  level,
  gender,
  platform = true,
  className = "",
}: {
  rank: Rank;
  level: number;
  gender: "male" | "female" | null;
  platform?: boolean;
  className?: string;
}) {
  const src = stageImage(gender, level);
  if (!src) return <Character rank={rank} level={level} gender={gender} platform={platform} className={className} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={`athlete-body ${className}`}
      src={src}
      alt={`Ton personnage : ${gender === "female" ? "femme" : "homme"}, étape ${stageFor(level).n} sur 5`}
      style={{ ["--rank" as string]: rank.color }}
    />
  );
}
