/**
 * Personnage évolutif du profil : 5 étapes par sexe, qui suivent le niveau de l'athlète.
 * Les rendus sont des images fixes dans public/personnages/<h|f><étape>.webp (scène complète, carrée)
 * et <h|f><étape>-buste.webp (recadrage pour les petits cadres) ; tant qu'une
 * étape n'a pas son image, la silhouette néon (components/game/Character.tsx) la remplace.
 */

export type Gender = "male" | "female";

export const STAGES = [
  { n: 1, from: 1, name: "Débutant" },
  { n: 2, from: 11, name: "Régulier" },
  { n: 3, from: 31, name: "Athlète" },
  { n: 4, from: 51, name: "Élite" },
  { n: 5, from: 71, name: "Légende" },
] as const;

export type Stage = (typeof STAGES)[number];

/** Images disponibles dans public/personnages (à compléter quand les rendus arrivent). */
const AVAILABLE = new Set<string>(["h1", "h2", "h3", "h4", "h5", "f1", "f2", "f3", "f4", "f5"]);

export function stageFor(level: number): Stage {
  return [...STAGES].reverse().find((s) => level >= s.from) ?? STAGES[0];
}

export function nextStage(level: number): Stage | null {
  return STAGES.find((s) => s.from > level) ?? null;
}

/** Image de l'étape pour ce sexe, ou null si elle n'existe pas encore. */
export function stageImage(gender: Gender | null, level: number, crop: "scene" | "buste" = "scene") {
  if (!gender) return null;
  const file = `${gender === "female" ? "f" : "h"}${stageFor(level).n}`;
  return AVAILABLE.has(file) ? `/personnages/${file}${crop === "buste" ? "-buste" : ""}.webp` : null;
}
