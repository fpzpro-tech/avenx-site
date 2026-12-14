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
  const mine = a.goals.length ? a.goals : a.goal ? [a.goal] : [];
  const focus = (goals: string[]) => (goals.some((g) => mine.includes(g)) ? 10 : 0);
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
