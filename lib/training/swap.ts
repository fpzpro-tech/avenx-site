import { fromProfileRow } from "@/lib/coach/assessment";
import { readHealth } from "@/lib/coach/health";
import { EQUIPMENT_BY_ID } from "./equipment";
import { EXERCISE_BY_ID, EXERCISES, SLOT_LABEL, canDo, type Exercise, type Slot } from "./exercises";
import { safeFor, type ProgramItem } from "./generate";

/**
 * Remplacer un exercice pendant la séance (repris de la modale « Alternative AVENX » de l'app iPhone) :
 * l'athlète dit pourquoi, on propose 3 exercices du même muscle, faisables avec son matériel
 * et sans danger pour les zones sensibles et les gênes de son bilan.
 */

export type SwapReason = "prefer" | "busy" | "hard" | "pain";

export const SWAP_REASONS: { key: SwapReason; label: string }[] = [
  { key: "prefer", label: "Pas envie" },
  { key: "busy", label: "Appareil pris" },
  { key: "hard", label: "Trop dur" },
  { key: "pain", label: "Ça tire" },
];

/** Muscles voisins, si le même créneau n'offre pas assez de choix. */
const NEAR: Record<Slot, Slot[]> = {
  chest: ["chest_iso"],
  chest_iso: ["chest"],
  back_v: ["back_h"],
  back_h: ["back_v", "rear_delt"],
  shoulder: ["lateral"],
  lateral: ["shoulder", "rear_delt"],
  rear_delt: ["lateral", "back_h"],
  biceps: ["back_v"],
  triceps: ["chest_iso"],
  quad: ["quad_iso", "glute"],
  quad_iso: ["quad", "glute"],
  hinge: ["ham_iso", "glute"],
  ham_iso: ["hinge"],
  glute: ["hinge"],
  calves: [],
  core: [],
};

/** Appareils « neutres » qui ne rendent pas un exercice indisponible quand la salle est pleine. */
const SHARED = new Set(["flat_bench", "adjustable_bench", "dumbbells", "resistance_bands"]);

export type SwapAvoid = { limitations?: string[]; exclude?: string[] } | null;

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Ce qu'un remplaçant doit éviter : zones du bilan, gêne libre et exclusions gardées dans le programme. */
export function swapAvoid(profileRow: Record<string, unknown> | null, healthRaw: unknown, programJson?: unknown): SwapAvoid {
  const bilan = profileRow ? fromProfileRow(profileRow).limitations.filter((x) => x !== "none") : [];
  const health = readHealth(healthRaw);
  const coach = (programJson && typeof programJson === "object" ? (programJson as { coach?: { limitations?: unknown; exclude?: unknown } }).coach : null) ?? null;
  return {
    limitations: [...new Set([...bilan, ...(health?.zones ?? []), ...strings(coach?.limitations)])],
    exclude: [...new Set([...(health?.exclude ?? []), ...strings(coach?.exclude)])],
  };
}

export type SwapOption = { exercise: Exercise; tag: string; gear: string };

function gearOf(ex: Exercise) {
  if (!ex.needs.length) return "Poids du corps";
  return ex.needs.map((n) => EQUIPMENT_BY_ID.get(n)?.name ?? n).join(" + ");
}

/** Jusqu'à 3 remplaçants, du plus adapté au moins adapté pour la raison donnée. */
export function swapOptions(
  item: Pick<ProgramItem, "exerciseId" | "slot">,
  equipment: string[],
  level: string | null,
  avoid: SwapAvoid,
  reason: SwapReason,
  /** Exercices déjà dans la séance : on ne les propose pas une deuxième fois. */
  inSession: string[] = [],
): SwapOption[] {
  const current = EXERCISE_BY_ID.get(item.exerciseId);
  const slot = item.slot ?? current?.slot;
  if (!slot) return [];
  const owned = new Set(equipment);
  const beginner = !level || level === "beginner";
  const taken = new Set([item.exerciseId, ...inSession]);
  const usable = (e: Exercise) =>
    !taken.has(e.id) && canDo(e, owned) && safeFor(e.id, avoid?.limitations ?? [], avoid?.exclude ?? []);

  const score = (e: Exercise, near: boolean) => {
    let s = near ? 100 : 0;
    if (beginner && e.advanced) s += 40;
    if (reason === "hard" || reason === "pain") {
      if (e.advanced) s += 60;
      if (e.heavy) s += 25;
      if (current?.heavy && !e.heavy) s -= 5;
    }
    if (reason === "pain" && e.needs.some((n) => EQUIPMENT_BY_ID.get(n)?.cat === "machines")) s -= 10;
    if (reason === "busy" && current) {
      const blocked = current.needs.filter((n) => !SHARED.has(n));
      if (e.needs.some((n) => blocked.includes(n))) s += 80;
    }
    return s;
  };

  const pool = [
    ...EXERCISES.filter((e) => e.slot === slot && usable(e)).map((e, i) => ({ e, s: score(e, false) + i, near: false })),
    ...NEAR[slot].flatMap((n) => EXERCISES.filter((e) => e.slot === n && usable(e))).map((e, i) => ({ e, s: score(e, true) + i, near: true })),
  ];
  const seen = new Set<string>();
  return pool
    .sort((a, b) => a.s - b.s)
    .filter(({ e }) => !seen.has(e.id) && seen.add(e.id))
    .slice(0, 3)
    .map(({ e, near }) => ({
      exercise: e,
      tag: near ? `Variante ${SLOT_LABEL[e.slot].toLowerCase()}` : reason === "hard" && !e.advanced && !e.heavy ? "Plus accessible" : "Même muscle",
      gear: gearOf(e),
    }));
}

/** Exercice choisi pour remplacer : du catalogue, ou écrit par l'athlète (sans muscle connu). */
export type SwapPick = Pick<Exercise, "id" | "name" | "needs"> & { slot?: Slot; hold?: boolean };

/** Dosage du remplaçant : on garde séries, repos et superset, on ajuste les répétitions si le type change. */
export function swapDose(plan: ProgramItem, ex: SwapPick, level: string | null): ProgramItem {
  const beginner = !level || level === "beginner";
  const timed = /s$|min/.test(plan.reps);
  let reps = plan.reps;
  if (ex.hold && !timed) reps = beginner ? "30s" : "45s";
  else if (!ex.hold && timed) reps = "12";
  else if (plan.reps === "max" && ex.needs.length && !ex.needs.every((n) => EQUIPMENT_BY_ID.get(n)?.cat === "corps")) reps = "10";
  return { ...plan, exerciseId: ex.id, name: ex.name, slot: ex.slot, reps, kg: null, tempo: undefined, notes: undefined };
}
