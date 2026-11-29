import type { AthleteSnapshot } from "./profile";

/**
 * Fiche de compétences, première version.
 * Estimée à partir du niveau de pratique déclaré, du nombre de séances et de la régularité.
 * Elle s'affinera avec les charges et répétitions enregistrées (suivi de séance).
 */
export function computeStats(a: AthleteSnapshot) {
  const base: Record<string, number> = { beginner: 18, intermediate: 38, advanced: 56, expert: 70 };
  const b = base[a.level ?? "beginner"] ?? 18;
  const w = Math.min(40, a.workoutsCompleted * 0.6);
  const focus = (goals: string[]) => (goals.includes(a.goal ?? "") ? 10 : 0);
  const clamp = (v: number) => Math.round(Math.max(5, Math.min(99, v)));
  return [
    { label: "Force", value: clamp(b + w + focus(["strength"])) },
    { label: "Hypertrophie", value: clamp(b + w + focus(["muscle_gain"])) },
    { label: "Endurance", value: clamp(b - 4 + w + focus(["endurance", "fat_loss"])) },
    { label: "Discipline", value: clamp(15 + a.streak * 6 + a.workoutsCompleted * 1.2) },
    { label: "Mobilité", value: clamp(b - 8 + w * 0.7 + focus(["mobility"])) },
    { label: "Équilibre", value: clamp(b - 2 + w * 0.8 + focus(["fitness", "calisthenics_skills"])) },
  ];
}

export type Rarity = "commun" | "rare" | "épique" | "légendaire" | "mythique";

export function computeTrophies(a: AthleteSnapshot) {
  const t: { name: string; desc: string; rarity: Rarity; unlocked: boolean }[] = [
    { name: "Premier pas", desc: "Termine ta première séance", rarity: "commun", unlocked: a.workoutsCompleted >= 1 },
    { name: "Unstoppable", desc: "Atteins ton objectif mensuel", rarity: "rare", unlocked: false },
    { name: "Iron Beast", desc: "Bats un record de force", rarity: "rare", unlocked: false },
    { name: "Sniper", desc: "Termine un programme complet", rarity: "épique", unlocked: false },
    { name: "Rising Star", desc: "Progression majeure en un mois", rarity: "épique", unlocked: false },
    { name: "Explorer", desc: "Entraîne-toi dans 10 salles", rarity: "épique", unlocked: false },
    { name: "Gym King", desc: "Deviens champion de ta salle", rarity: "légendaire", unlocked: false },
    { name: "Legend", desc: "100 séances terminées", rarity: "légendaire", unlocked: a.workoutsCompleted >= 100 },
    { name: "Immortal", desc: "Atteins le niveau 100", rarity: "mythique", unlocked: a.progress.level >= 100 },
  ];
  return t;
}
