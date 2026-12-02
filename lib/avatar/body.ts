/**
 * Rendu réaliste du personnage (profil) : une image par sexe, palier de rang et tranche d'âge,
 * générée une fois puis rangée dans avatars/<uid>/corps-<clé>-<horodatage>.jpg.
 */
import { RANKS, type Rank } from "@/lib/game/levels";

export type Gender = "male" | "female";

/** Palier de tenue : 1 (Rookie, Challenger) … 5 (Titan, Immortal). */
export function bodyTier(rank: Rank) {
  const i = Math.max(0, RANKS.findIndex((r) => r.name === rank.name));
  return Math.min(5, Math.floor(i / 2) + 1);
}

/** Tranche d'âge affichée : 20, 30, 40, 50 ou 60 (25 ans par défaut). */
export function ageBand(age: number | null) {
  if (!age) return 20;
  return Math.min(60, Math.max(20, Math.floor(age / 10) * 10));
}

export function bodyKey(gender: Gender, rank: Rank, age: number | null) {
  return `corps-${gender === "female" ? "f" : "m"}${bodyTier(rank)}-a${ageBand(age)}`;
}

const OUTFIT: Record<Gender, string[]> = {
  male: [
    "slim but athletic build, grey zip hoodie open over a plain black t-shirt, black joggers, black sneakers",
    "athletic fit build, plain black sleeveless tank top, black training shorts, black wrist wraps, black sneakers",
    "muscular build, plain black compression t-shirt, black training shorts with a thin violet stripe, black wrist wraps, black sneakers",
    "very muscular build, shirtless, black training shorts with thin gold trim, black and gold wrist wraps, black sneakers",
    "powerful champion physique, shirtless, black training shorts with gold trim, gold wrist wraps, a thin gold chain, black sneakers",
  ],
  female: [
    "slim but athletic build, grey zip hoodie open over a plain black sports bra, black leggings, black sneakers",
    "athletic fit build, plain black sports bra, black high-waisted leggings, black wrist wraps, black sneakers",
    "toned muscular build, plain black sports bra, black high-waisted leggings with a thin violet stripe, black wrist wraps, black sneakers",
    "very toned muscular build, black sports bra, black training shorts with thin gold trim, black and gold wrist wraps, black sneakers",
    "powerful champion physique, black sports bra with gold trim, black training shorts, gold wrist wraps, a thin gold chain, black sneakers",
  ],
};

export function bodyPrompt(gender: Gender, rank: Rank, age: number | null) {
  const years = age ? Math.min(70, Math.max(18, age)) : 25;
  const who = gender === "female" ? "woman" : "man";
  const hair = gender === "female" ? "hair tied in a ponytail" : "short hair";
  return [
    `Photorealistic full-body studio photograph of a ${who}, about ${years} years old, street workout and calisthenics athlete.`,
    `${OUTFIT[gender][bodyTier(rank) - 1]}.`,
    `Natural realistic face and skin, ${hair}, confident calm expression, standing facing the camera, arms relaxed, feet visible.`,
    "Dramatic studio lighting: violet rim light on one side, warm gold rim light on the other, soft key light on the face.",
    "Plain very dark purple-black seamless backdrop (#0c0918) with a faint glow behind the subject, no scenery.",
    "Centered, whole body in frame with a small margin above the head and below the feet.",
    "No text, no logo, no watermark, no brand names on clothing.",
  ].join(" ");
}

/** Rendu déjà prêt pour l'athlète (null s'il reste à générer). */
export async function findBody(
  supabase: import("@supabase/supabase-js").SupabaseClient,
  userId: string,
  gender: Gender | null,
  rank: Rank,
  age: number | null,
) {
  if (!gender) return null;
  const key = bodyKey(gender, rank, age);
  const bucket = supabase.storage.from("avatars");
  const { data } = await bucket.list(userId, { limit: 100, search: key });
  const f = (data ?? []).filter((x) => x.name.startsWith(`${key}-`)).sort((x, y) => y.name.localeCompare(x.name))[0];
  return f ? bucket.getPublicUrl(`${userId}/${f.name}`).data.publicUrl : null;
}
