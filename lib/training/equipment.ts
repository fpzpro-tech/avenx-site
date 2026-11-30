/**
 * Catalogue des appareils qu'un athlète peut cocher pour sa salle.
 * Les identifiants poids du corps (pull_up_bar, dips_bars, trx, resistance_bands, jump_rope)
 * sont ceux de l'app native : ils vont dans user_profile.equipment, partagé entre les deux apps.
 */

export type EquipmentCategory = "machines" | "poulies" | "libres" | "bancs" | "corps" | "cardio";

export type Equipment = { id: string; name: string; cat: EquipmentCategory; icon: string };

export const CATEGORY_LABEL: Record<EquipmentCategory, string> = {
  machines: "Machines guidées",
  poulies: "Poulies",
  libres: "Poids libres",
  bancs: "Bancs et racks",
  corps: "Poids du corps",
  cardio: "Cardio",
};

export const EQUIPMENT: Equipment[] = [
  // Machines guidées
  { id: "chest_press", name: "Chest press", cat: "machines", icon: "chest-press" },
  { id: "pec_deck", name: "Pec deck", cat: "machines", icon: "chest-press" },
  { id: "shoulder_press_machine", name: "Développé épaules", cat: "machines", icon: "chest-press" },
  { id: "lat_pulldown", name: "Tirage vertical", cat: "machines", icon: "lat-pulldown" },
  { id: "seated_row_machine", name: "Rowing assis", cat: "machines", icon: "lat-pulldown" },
  { id: "assisted_pullup_machine", name: "Tractions assistées", cat: "machines", icon: "lat-pulldown" },
  { id: "leg_press", name: "Presse à cuisses", cat: "machines", icon: "leg-press" },
  { id: "hack_squat", name: "Hack squat", cat: "machines", icon: "hack-squat" },
  { id: "leg_extension", name: "Leg extension", cat: "machines", icon: "leg-press" },
  { id: "leg_curl", name: "Leg curl", cat: "machines", icon: "leg-press" },
  { id: "hip_thrust_machine", name: "Hip thrust", cat: "machines", icon: "leg-press" },
  { id: "abductor_machine", name: "Abducteurs", cat: "machines", icon: "leg-press" },
  { id: "adductor_machine", name: "Adducteurs", cat: "machines", icon: "leg-press" },
  { id: "calf_machine", name: "Mollets", cat: "machines", icon: "hack-squat" },
  { id: "smith_machine", name: "Smith machine", cat: "machines", icon: "smith" },
  { id: "biceps_machine", name: "Curl biceps", cat: "machines", icon: "chest-press" },
  { id: "triceps_machine", name: "Triceps / dips assis", cat: "machines", icon: "chest-press" },
  { id: "ab_machine", name: "Crunch machine", cat: "machines", icon: "chest-press" },
  { id: "back_extension", name: "Banc à lombaires", cat: "machines", icon: "bench" },
  // Poulies
  { id: "cable_crossover", name: "Vis-à-vis poulies", cat: "poulies", icon: "poulies" },
  { id: "cable_station", name: "Poulie simple", cat: "poulies", icon: "poulies" },
  // Poids libres
  { id: "dumbbells", name: "Haltères", cat: "libres", icon: "dumbbell" },
  { id: "barbell", name: "Barre olympique", cat: "libres", icon: "barbell" },
  { id: "ez_bar", name: "Barre EZ", cat: "libres", icon: "barbell" },
  { id: "kettlebells", name: "Kettlebells", cat: "libres", icon: "kettlebell" },
  // Bancs et racks
  { id: "flat_bench", name: "Banc plat", cat: "bancs", icon: "bench" },
  { id: "adjustable_bench", name: "Banc inclinable", cat: "bancs", icon: "bench" },
  { id: "squat_rack", name: "Rack à squat", cat: "bancs", icon: "smith" },
  { id: "preacher_bench", name: "Pupitre à biceps", cat: "bancs", icon: "bench" },
  // Poids du corps
  { id: "pull_up_bar", name: "Barre de traction", cat: "corps", icon: "pullup" },
  { id: "dips_bars", name: "Barres à dips", cat: "corps", icon: "pullup" },
  { id: "rings", name: "Anneaux", cat: "corps", icon: "pullup" },
  { id: "trx", name: "TRX", cat: "corps", icon: "band" },
  { id: "resistance_bands", name: "Élastiques", cat: "corps", icon: "band" },
  { id: "ab_wheel", name: "Roue abdos", cat: "corps", icon: "kettlebell" },
  { id: "jump_rope", name: "Corde à sauter", cat: "corps", icon: "band" },
  // Cardio
  { id: "treadmill", name: "Tapis de course", cat: "cardio", icon: "cardio" },
  { id: "bike", name: "Vélo", cat: "cardio", icon: "cardio" },
  { id: "rowing_machine", name: "Rameur", cat: "cardio", icon: "cardio" },
  { id: "elliptical", name: "Elliptique", cat: "cardio", icon: "cardio" },
  { id: "stair_climber", name: "Stepper", cat: "cardio", icon: "cardio" },
];

export const EQUIPMENT_BY_ID = new Map(EQUIPMENT.map((e) => [e.id, e]));

/** Pré-sélections pour aller vite. */
export const PRESETS: { id: string; label: string; items: string[] }[] = [
  {
    id: "complete",
    label: "Salle complète",
    items: EQUIPMENT.filter((e) => !["rings", "trx", "jump_rope", "ab_wheel"].includes(e.id)).map((e) => e.id),
  },
  {
    id: "lowcost",
    label: "Salle low cost",
    items: [
      "chest_press", "pec_deck", "shoulder_press_machine", "lat_pulldown", "seated_row_machine",
      "leg_press", "leg_extension", "leg_curl", "abductor_machine", "adductor_machine", "smith_machine",
      "cable_crossover", "dumbbells", "barbell", "ez_bar", "kettlebells", "flat_bench", "adjustable_bench",
      "squat_rack", "pull_up_bar", "dips_bars", "treadmill", "bike", "rowing_machine",
    ],
  },
  { id: "street", label: "Street workout", items: ["pull_up_bar", "dips_bars", "rings", "resistance_bands", "jump_rope"] },
  { id: "home", label: "À la maison", items: ["dumbbells", "adjustable_bench", "resistance_bands", "pull_up_bar", "jump_rope"] },
];
