/**
 * Bibliothèque d'exercices du générateur web. Chaque exercice occupe un « créneau » (slot)
 * et liste les appareils indispensables (tous requis). Dans un créneau, l'ordre de la liste
 * est l'ordre de préférence. Les identifiants poids du corps reprennent ceux de l'app native.
 */

export type Slot =
  | "chest"
  | "chest_iso"
  | "back_v"
  | "back_h"
  | "shoulder"
  | "lateral"
  | "rear_delt"
  | "biceps"
  | "triceps"
  | "quad"
  | "quad_iso"
  | "hinge"
  | "ham_iso"
  | "glute"
  | "calves"
  | "core";

export type Exercise = {
  id: string;
  name: string;
  slot: Slot;
  needs: string[];
  /** Mouvement polyarticulaire lourd (plus de repos, moins de répétitions). */
  heavy?: boolean;
  /** Réservé aux niveaux intermédiaire et plus. */
  advanced?: boolean;
  /** Exercice gainage ou isométrique : répétitions en secondes. */
  hold?: boolean;
};

export const EXERCISES: Exercise[] = [
  // Pectoraux
  { id: "barbell-bench-press", name: "Développé couché barre", slot: "chest", needs: ["barbell", "flat_bench"], heavy: true },
  { id: "dumbbell-bench-press", name: "Développé couché haltères", slot: "chest", needs: ["dumbbells", "flat_bench"], heavy: true },
  { id: "incline-dumbbell-press", name: "Développé incliné haltères", slot: "chest", needs: ["dumbbells", "adjustable_bench"], heavy: true },
  { id: "machine-chest-press", name: "Chest press", slot: "chest", needs: ["chest_press"], heavy: true },
  { id: "smith-incline-press", name: "Développé incliné Smith", slot: "chest", needs: ["smith_machine", "adjustable_bench"], heavy: true },
  { id: "dips", name: "Dips", slot: "chest", needs: ["dips_bars"], advanced: true },
  { id: "push-ups", name: "Pompes", slot: "chest", needs: [] },
  { id: "pec-deck-fly", name: "Pec deck", slot: "chest_iso", needs: ["pec_deck"] },
  { id: "cable-crossover-fly", name: "Écarté poulies vis-à-vis", slot: "chest_iso", needs: ["cable_crossover"] },
  { id: "dumbbell-fly", name: "Écarté haltères", slot: "chest_iso", needs: ["dumbbells", "flat_bench"] },
  { id: "diamond-pushups", name: "Pompes diamant", slot: "chest_iso", needs: [] },
  // Dos
  { id: "pullups", name: "Tractions", slot: "back_v", needs: ["pull_up_bar"], heavy: true, advanced: true },
  { id: "lat-pulldown", name: "Tirage vertical", slot: "back_v", needs: ["lat_pulldown"], heavy: true },
  { id: "assisted-pullups", name: "Tractions assistées", slot: "back_v", needs: ["assisted_pullup_machine"], heavy: true },
  { id: "band-assisted-pullups", name: "Tractions avec élastique", slot: "back_v", needs: ["pull_up_bar", "resistance_bands"] },
  { id: "cable-straight-arm-pulldown", name: "Pull-over poulie", slot: "back_v", needs: ["cable_station"] },
  { id: "barbell-row", name: "Rowing barre", slot: "back_h", needs: ["barbell"], heavy: true, advanced: true },
  { id: "seated-row-machine", name: "Rowing assis machine", slot: "back_h", needs: ["seated_row_machine"], heavy: true },
  { id: "one-arm-dumbbell-row", name: "Rowing haltère un bras", slot: "back_h", needs: ["dumbbells", "flat_bench"], heavy: true },
  { id: "cable-seated-row", name: "Tirage horizontal poulie", slot: "back_h", needs: ["cable_station"] },
  { id: "trx-rows", name: "Rowing TRX", slot: "back_h", needs: ["trx"] },
  { id: "ring-rows", name: "Rowing aux anneaux", slot: "back_h", needs: ["rings"] },
  { id: "inverted-rows", name: "Rowing inversé", slot: "back_h", needs: ["smith_machine"] },
  // Épaules
  { id: "machine-shoulder-press", name: "Développé épaules machine", slot: "shoulder", needs: ["shoulder_press_machine"], heavy: true },
  { id: "dumbbell-shoulder-press", name: "Développé militaire haltères", slot: "shoulder", needs: ["dumbbells", "adjustable_bench"], heavy: true },
  { id: "barbell-overhead-press", name: "Développé militaire barre", slot: "shoulder", needs: ["barbell", "squat_rack"], heavy: true, advanced: true },
  { id: "pike-pushups", name: "Pompes piquées", slot: "shoulder", needs: [] },
  { id: "dumbbell-lateral-raise", name: "Élévations latérales", slot: "lateral", needs: ["dumbbells"] },
  { id: "cable-lateral-raise", name: "Élévations latérales poulie", slot: "lateral", needs: ["cable_station"] },
  { id: "band-lateral-raise", name: "Élévations latérales élastique", slot: "lateral", needs: ["resistance_bands"] },
  { id: "reverse-pec-deck", name: "Oiseau à la machine", slot: "rear_delt", needs: ["pec_deck"] },
  { id: "cable-face-pull", name: "Face pull poulie", slot: "rear_delt", needs: ["cable_station"] },
  { id: "band-face-pulls", name: "Face pull élastique", slot: "rear_delt", needs: ["resistance_bands"] },
  { id: "dumbbell-rear-delt-fly", name: "Oiseau haltères", slot: "rear_delt", needs: ["dumbbells"] },
  // Bras
  { id: "ez-bar-curl", name: "Curl barre EZ", slot: "biceps", needs: ["ez_bar"] },
  { id: "dumbbell-curl", name: "Curl haltères", slot: "biceps", needs: ["dumbbells"] },
  { id: "preacher-curl", name: "Curl pupitre", slot: "biceps", needs: ["preacher_bench", "ez_bar"] },
  { id: "machine-biceps-curl", name: "Curl biceps machine", slot: "biceps", needs: ["biceps_machine"] },
  { id: "cable-curl", name: "Curl poulie", slot: "biceps", needs: ["cable_station"] },
  { id: "chin-ups", name: "Tractions supination", slot: "biceps", needs: ["pull_up_bar"], advanced: true },
  { id: "band-curl", name: "Curl élastique", slot: "biceps", needs: ["resistance_bands"] },
  { id: "cable-triceps-pushdown", name: "Extension triceps poulie", slot: "triceps", needs: ["cable_station"] },
  { id: "machine-triceps-dips", name: "Dips assis machine", slot: "triceps", needs: ["triceps_machine"] },
  { id: "ez-bar-skull-crusher", name: "Barre au front", slot: "triceps", needs: ["ez_bar", "flat_bench"] },
  { id: "dumbbell-overhead-extension", name: "Extension nuque haltère", slot: "triceps", needs: ["dumbbells"] },
  { id: "bench-dips", name: "Dips sur banc", slot: "triceps", needs: ["flat_bench"] },
  { id: "band-triceps-extension", name: "Extension triceps élastique", slot: "triceps", needs: ["resistance_bands"] },
  // Jambes
  { id: "barbell-back-squat", name: "Squat barre", slot: "quad", needs: ["barbell", "squat_rack"], heavy: true, advanced: true },
  { id: "hack-squat", name: "Hack squat", slot: "quad", needs: ["hack_squat"], heavy: true },
  { id: "leg-press", name: "Presse à cuisses", slot: "quad", needs: ["leg_press"], heavy: true },
  { id: "smith-squat", name: "Squat Smith", slot: "quad", needs: ["smith_machine"], heavy: true },
  { id: "goblet-squat", name: "Goblet squat", slot: "quad", needs: ["kettlebells"] },
  { id: "dumbbell-goblet-squat", name: "Goblet squat haltère", slot: "quad", needs: ["dumbbells"] },
  { id: "bulgarian-split-squats", name: "Fentes bulgares", slot: "quad", needs: ["flat_bench"] },
  { id: "air-squats", name: "Squats au poids du corps", slot: "quad", needs: [] },
  { id: "leg-extension", name: "Leg extension", slot: "quad_iso", needs: ["leg_extension"] },
  { id: "dumbbell-walking-lunges", name: "Fentes marchées haltères", slot: "quad_iso", needs: ["dumbbells"] },
  { id: "walking-lunges", name: "Fentes marchées", slot: "quad_iso", needs: [] },
  { id: "romanian-deadlift", name: "Soulevé de terre jambes tendues", slot: "hinge", needs: ["barbell"], heavy: true },
  { id: "dumbbell-romanian-deadlift", name: "Soulevé de terre roumain haltères", slot: "hinge", needs: ["dumbbells"], heavy: true },
  { id: "kettlebell-swing", name: "Swing kettlebell", slot: "hinge", needs: ["kettlebells"] },
  { id: "back-extension", name: "Extension lombaires", slot: "hinge", needs: ["back_extension"] },
  { id: "single-leg-hip-bridge", name: "Pont fessier une jambe", slot: "hinge", needs: [] },
  { id: "leg-curl", name: "Leg curl", slot: "ham_iso", needs: ["leg_curl"] },
  { id: "slider-leg-curl", name: "Leg curl glissé au sol", slot: "ham_iso", needs: [] },
  { id: "nordic-curl", name: "Nordic curl", slot: "ham_iso", needs: [], advanced: true },
  { id: "hip-thrust-machine", name: "Hip thrust machine", slot: "glute", needs: ["hip_thrust_machine"] },
  { id: "barbell-hip-thrust", name: "Hip thrust barre", slot: "glute", needs: ["barbell", "flat_bench"] },
  { id: "abductor-machine", name: "Abducteurs machine", slot: "glute", needs: ["abductor_machine"] },
  { id: "cable-kickback", name: "Kickback poulie", slot: "glute", needs: ["cable_station"] },
  { id: "glute-bridge", name: "Pont fessier", slot: "glute", needs: [] },
  { id: "calf-machine", name: "Mollets machine", slot: "calves", needs: ["calf_machine"] },
  { id: "leg-press-calf-raise", name: "Mollets à la presse", slot: "calves", needs: ["leg_press"] },
  { id: "smith-calf-raise", name: "Mollets Smith", slot: "calves", needs: ["smith_machine"] },
  { id: "calf-raises", name: "Mollets debout", slot: "calves", needs: [] },
  // Gainage
  { id: "hanging-knee-raises", name: "Relevés de genoux suspendu", slot: "core", needs: ["pull_up_bar"] },
  { id: "cable-crunch", name: "Crunch poulie", slot: "core", needs: ["cable_station"] },
  { id: "machine-crunch", name: "Crunch machine", slot: "core", needs: ["ab_machine"] },
  { id: "ab-wheel-rollout", name: "Roue abdominale", slot: "core", needs: ["ab_wheel"] },
  { id: "hollow-body-hold", name: "Hollow body", slot: "core", needs: [], hold: true },
  { id: "plank", name: "Gainage planche", slot: "core", needs: [], hold: true },
];

export const EXERCISE_BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

export const SLOT_LABEL: Record<Slot, string> = {
  chest: "Pectoraux",
  chest_iso: "Pectoraux",
  back_v: "Dos",
  back_h: "Dos",
  shoulder: "Épaules",
  lateral: "Épaules",
  rear_delt: "Arrière d'épaules",
  biceps: "Biceps",
  triceps: "Triceps",
  quad: "Quadriceps",
  quad_iso: "Quadriceps",
  hinge: "Ischios et lombaires",
  ham_iso: "Ischios",
  glute: "Fessiers",
  calves: "Mollets",
  core: "Abdos",
};

export function canDo(ex: Exercise, owned: Set<string>) {
  return ex.needs.every((n) => owned.has(n));
}

/** Exercices possibles pour un créneau, dans l'ordre de préférence. */
export function optionsFor(slot: Slot, owned: Set<string>, level: string | null) {
  const beginner = !level || level === "beginner";
  const all = EXERCISES.filter((e) => e.slot === slot && canDo(e, owned));
  const easy = beginner ? all.filter((e) => !e.advanced) : all;
  return easy.length ? easy : all;
}
