/**
 * Banque de défis tournants (missions du jour et de la semaine).
 *
 * Chaque modèle a 4 paliers (débutant → expert) : objectif et XP s'adaptent au niveau de l'athlète.
 * Le tirage change chaque jour et chaque semaine, évite ce qui est sorti juste avant et tient compte
 * du matériel et de l'objectif de l'athlète (lib/challenges/rotation.ts).
 *
 * Cette liste est la source : `node scripts/gen-challenge-pool.mjs` en tire la migration SQL
 * (table avenx_challenge_pool) qui sert à la base pour vérifier chaque validation.
 */

export type Cadence = "daily" | "weekly";

export type Metric =
  | "workouts" // séances validées
  | "days" // jours différents avec séance
  | "reps" // répétitions totales
  | "sets" // séries totales
  | "minutes" // minutes cumulées
  | "best_minutes" // plus longue séance
  | "best_sets" // plus grosse séance en séries
  | "best_exercises" // plus d'exercices dans une séance
  | "variety" // exercices différents
  | "ex_reps" // répétitions (ou secondes) sur une famille d'exercices
  | "ex_sets" // séries sur une famille d'exercices
  | "best_ex_reps" // meilleure série d'affilée sur une famille
  | "places" // salles ou spots différents
  | "morning" // séances finies avant 10 h
  | "evening" // séances finies après 19 h
  | "weekend" // séances le samedi ou le dimanche
  | "feedback" // ressentis donnés au coach
  | "xp" // XP gagnés (hors défis)
  | "records"; // records battus

/** Familles d'exercices, reconnues dans l'identifiant et le nom (même expression côté SQL). */
export const PATTERNS = {
  push: "push-?ups?|pompe",
  pull: "pull-?ups?|chin-?ups?|traction",
  dip: "dip",
  squat: "squat|lunge|fente",
  legs: "squat|lunge|fente|leg-press|presse|leg-curl|leg-extension|deadlift|soulev|calf|mollet|hip|glute|fessier|nordic|swing",
  core: "crunch|knee-raise|leg-raise|relev|ab-wheel|abdo|v-up|sit-up|dragon|toes",
  hold: "plank|gainage|hollow|l-sit|hold",
  row: "row|tirage|pulldown|face-pull",
  shoulder: "shoulder|militaire|lateral|latérale|pike|piqu|face-pull|oiseau|rear-delt|épaule",
  arms: "biceps|triceps|skull|front|marteau|hammer|preacher|pupitre|ez-bar-curl|dumbbell-curl|cable-curl|band-curl|curl (barre|haltère|poulie|élastique|marteau|pupitre)",
  machine: "machine|presse|leg-press|poulie|cable|smith|hack|pec-deck|pulldown|leg-curl|leg-extension",
} as const;

export type PatternKey = keyof typeof PATTERNS;

/** Orientation du défi, pour pencher le tirage vers l'objectif de l'athlète. */
export type Flavor = "street" | "muscu" | "cardio" | "core" | "any";

export type PoolItem = {
  key: string;
  cadence: Cadence;
  metric: Metric;
  pattern?: PatternKey;
  /** Objectif par palier : débutant, intermédiaire, avancé, expert. */
  targets: [number, number, number, number];
  /** 1 facile, 2 costaud, 3 gros morceau : règle l'XP. */
  effort: 1 | 2 | 3;
  title: string;
  /** {n} est remplacé par l'objectif. */
  description: string;
  unit: string;
  /** Au moins un de ces appareils (si l'athlète a déclaré son matériel). */
  needs?: string[];
  flavor: Flavor;
};

const BAR = ["pull_up_bar", "rings"];
const DIPS = ["dips_bars", "rings", "flat_bench"];
const MACHINES = [
  "chest_press", "pec_deck", "shoulder_press_machine", "lat_pulldown", "seated_row_machine", "leg_press",
  "leg_extension", "leg_curl", "smith_machine", "cable_crossover", "cable_station", "hack_squat",
];

type Def = Omit<PoolItem, "cadence">;
const d = (x: Def): PoolItem => ({ ...x, cadence: "daily" });
const w = (x: Def): PoolItem => ({ ...x, cadence: "weekly" });

export const POOL: PoolItem[] = [
  // ---------------- Du jour ----------------
  d({ key: "d_session", metric: "workouts", targets: [1, 1, 1, 1], effort: 1, title: "Présent au rendez-vous", description: "Valide une séance aujourd'hui.", unit: "séance", flavor: "any" }),
  d({ key: "d_reps", metric: "reps", targets: [60, 100, 150, 220], effort: 2, title: "Compteur de reps", description: "Cumule {n} répétitions dans la journée.", unit: "reps", flavor: "any" }),
  d({ key: "d_sets", metric: "sets", targets: [8, 12, 16, 20], effort: 2, title: "Série après série", description: "Enchaîne {n} séries aujourd'hui.", unit: "séries", flavor: "muscu" }),
  d({ key: "d_minutes", metric: "minutes", targets: [20, 30, 45, 60], effort: 1, title: "Minutes actives", description: "Entraîne-toi {n} minutes aujourd'hui.", unit: "min", flavor: "cardio" }),
  d({ key: "d_long", metric: "best_minutes", targets: [25, 35, 50, 65], effort: 2, title: "Pas de demi-mesure", description: "Tiens une séance d'au moins {n} minutes.", unit: "min", flavor: "cardio" }),
  d({ key: "d_bigset", metric: "best_sets", targets: [10, 14, 18, 22], effort: 2, title: "Grosse séance", description: "Fais une séance d'au moins {n} séries.", unit: "séries", flavor: "muscu" }),
  d({ key: "d_variety", metric: "variety", targets: [3, 4, 6, 7], effort: 1, title: "Touche-à-tout", description: "Travaille {n} exercices différents aujourd'hui.", unit: "exercices", flavor: "any" }),
  d({ key: "d_push_reps", metric: "ex_reps", pattern: "push", targets: [20, 40, 70, 100], effort: 2, title: "Pompes du jour", description: "Cumule {n} pompes, toutes variantes.", unit: "pompes", flavor: "street" }),
  d({ key: "d_push_set", metric: "best_ex_reps", pattern: "push", targets: [8, 15, 25, 35], effort: 2, title: "D'une traite", description: "Fais {n} pompes d'affilée sur une série.", unit: "pompes", flavor: "street" }),
  d({ key: "d_push_sets", metric: "ex_sets", pattern: "push", targets: [3, 4, 5, 6], effort: 1, title: "Poussée au sol", description: "Fais {n} séries de pompes.", unit: "séries", flavor: "street" }),
  d({ key: "d_pull_reps", metric: "ex_reps", pattern: "pull", targets: [5, 15, 30, 50], effort: 2, title: "La barre t'appelle", description: "Cumule {n} tractions aujourd'hui.", unit: "tractions", needs: BAR, flavor: "street" }),
  d({ key: "d_pull_set", metric: "best_ex_reps", pattern: "pull", targets: [3, 6, 10, 15], effort: 3, title: "Menton au-dessus", description: "Enchaîne {n} tractions d'affilée.", unit: "tractions", needs: BAR, flavor: "street" }),
  d({ key: "d_pull_sets", metric: "ex_sets", pattern: "pull", targets: [2, 3, 5, 6], effort: 1, title: "Accroché", description: "Fais {n} séries de tractions.", unit: "séries", needs: BAR, flavor: "street" }),
  d({ key: "d_dip_reps", metric: "ex_reps", pattern: "dip", targets: [10, 25, 45, 70], effort: 2, title: "Dips du jour", description: "Cumule {n} dips.", unit: "dips", needs: DIPS, flavor: "street" }),
  d({ key: "d_dip_set", metric: "best_ex_reps", pattern: "dip", targets: [5, 10, 15, 22], effort: 2, title: "Bras tendus", description: "Fais {n} dips d'affilée.", unit: "dips", needs: DIPS, flavor: "street" }),
  d({ key: "d_dip_sets", metric: "ex_sets", pattern: "dip", targets: [2, 3, 4, 5], effort: 1, title: "Aux barres", description: "Fais {n} séries de dips.", unit: "séries", needs: DIPS, flavor: "street" }),
  d({ key: "d_squat_reps", metric: "ex_reps", pattern: "squat", targets: [20, 40, 70, 100], effort: 2, title: "Jambes de béton", description: "Cumule {n} squats ou fentes.", unit: "reps", flavor: "any" }),
  d({ key: "d_squat_set", metric: "best_ex_reps", pattern: "squat", targets: [15, 25, 40, 50], effort: 2, title: "Ça brûle", description: "Fais {n} squats ou fentes d'affilée.", unit: "reps", flavor: "street" }),
  d({ key: "d_legs_sets", metric: "ex_sets", pattern: "legs", targets: [3, 5, 7, 9], effort: 2, title: "Pas de skip leg day", description: "Fais {n} séries pour les jambes.", unit: "séries", flavor: "muscu" }),
  d({ key: "d_legs_reps", metric: "ex_reps", pattern: "legs", targets: [30, 60, 90, 130], effort: 2, title: "Bas du corps", description: "Cumule {n} répétitions jambes.", unit: "reps", flavor: "any" }),
  d({ key: "d_core_sets", metric: "ex_sets", pattern: "core", targets: [2, 3, 4, 6], effort: 1, title: "Sangle abdo", description: "Fais {n} séries d'abdos.", unit: "séries", flavor: "core" }),
  d({ key: "d_core_reps", metric: "ex_reps", pattern: "core", targets: [20, 40, 60, 90], effort: 2, title: "Abdos du jour", description: "Cumule {n} répétitions d'abdos.", unit: "reps", flavor: "core" }),
  d({ key: "d_hold", metric: "ex_reps", pattern: "hold", targets: [60, 90, 150, 240], effort: 1, title: "Gainage chrono", description: "Cumule {n} secondes de gainage.", unit: "s", flavor: "core" }),
  d({ key: "d_hold_set", metric: "best_ex_reps", pattern: "hold", targets: [30, 45, 75, 120], effort: 2, title: "Statue", description: "Tiens {n} secondes de gainage d'un coup.", unit: "s", flavor: "core" }),
  d({ key: "d_row_sets", metric: "ex_sets", pattern: "row", targets: [3, 4, 6, 8], effort: 1, title: "Dos large", description: "Fais {n} séries de tirage ou de rowing.", unit: "séries", flavor: "any" }),
  d({ key: "d_row_reps", metric: "ex_reps", pattern: "row", targets: [20, 40, 60, 80], effort: 2, title: "Tire fort", description: "Cumule {n} répétitions de tirage ou de rowing.", unit: "reps", flavor: "muscu" }),
  d({ key: "d_shoulder_sets", metric: "ex_sets", pattern: "shoulder", targets: [2, 3, 5, 6], effort: 1, title: "Épaules en feu", description: "Fais {n} séries d'épaules.", unit: "séries", flavor: "muscu" }),
  d({ key: "d_shoulder_reps", metric: "ex_reps", pattern: "shoulder", targets: [20, 30, 50, 70], effort: 2, title: "Carrure", description: "Cumule {n} répétitions d'épaules.", unit: "reps", flavor: "muscu" }),
  d({ key: "d_arms_sets", metric: "ex_sets", pattern: "arms", targets: [2, 4, 6, 8], effort: 1, title: "Bras du jour", description: "Fais {n} séries de biceps ou triceps.", unit: "séries", flavor: "muscu" }),
  d({ key: "d_arms_reps", metric: "ex_reps", pattern: "arms", targets: [20, 40, 60, 80], effort: 2, title: "Pump", description: "Cumule {n} répétitions de biceps ou triceps.", unit: "reps", flavor: "muscu" }),
  d({ key: "d_machine", metric: "ex_sets", pattern: "machine", targets: [4, 6, 8, 10], effort: 1, title: "Tour des machines", description: "Fais {n} séries sur machine ou poulie.", unit: "séries", needs: MACHINES, flavor: "muscu" }),
  d({ key: "d_morning", metric: "morning", targets: [1, 1, 1, 1], effort: 2, title: "Lève-tôt", description: "Termine une séance avant 10 h.", unit: "séance", flavor: "any" }),
  d({ key: "d_evening", metric: "evening", targets: [1, 1, 1, 1], effort: 1, title: "Session du soir", description: "Termine une séance après 19 h.", unit: "séance", flavor: "any" }),
  d({ key: "d_feedback", metric: "feedback", targets: [1, 1, 1, 1], effort: 1, title: "Parle au coach", description: "Donne ton ressenti après ta séance.", unit: "ressenti", flavor: "any" }),
  d({ key: "d_xp", metric: "xp", targets: [60, 80, 100, 120], effort: 2, title: "Pulse XP", description: "Gagne {n} XP aujourd'hui.", unit: "XP", flavor: "any" }),
  d({ key: "d_record", metric: "records", targets: [1, 1, 1, 1], effort: 3, title: "Plus fort qu'hier", description: "Bats un de tes records aujourd'hui.", unit: "record", flavor: "muscu" }),
  d({ key: "d_place", metric: "places", targets: [1, 1, 1, 1], effort: 1, title: "Sur le terrain", description: "Lance ta séance depuis ta salle ou un spot.", unit: "lieu", flavor: "street" }),
  d({ key: "d_exercises", metric: "best_exercises", targets: [4, 5, 6, 8], effort: 2, title: "Circuit complet", description: "Mets {n} exercices dans une même séance.", unit: "exercices", flavor: "any" }),

  // ---------------- De la semaine ----------------
  w({ key: "w_sessions", metric: "workouts", targets: [2, 3, 4, 5], effort: 2, title: "Rythme hebdo", description: "Valide {n} séances cette semaine.", unit: "séances", flavor: "any" }),
  w({ key: "w_days", metric: "days", targets: [2, 3, 4, 5], effort: 2, title: "Jamais deux sans trois", description: "Entraîne-toi sur {n} jours différents.", unit: "jours", flavor: "any" }),
  w({ key: "w_reps", metric: "reps", targets: [300, 500, 800, 1200], effort: 2, title: "Machine à reps", description: "Cumule {n} répétitions dans la semaine.", unit: "reps", flavor: "any" }),
  w({ key: "w_sets", metric: "sets", targets: [25, 40, 55, 75], effort: 2, title: "Volume de la semaine", description: "Enchaîne {n} séries dans la semaine.", unit: "séries", flavor: "muscu" }),
  w({ key: "w_minutes", metric: "minutes", targets: [60, 100, 150, 200], effort: 2, title: "Temps sous l'effort", description: "Cumule {n} minutes d'entraînement.", unit: "min", flavor: "cardio" }),
  w({ key: "w_long", metric: "best_minutes", targets: [35, 45, 60, 75], effort: 2, title: "La longue", description: "Tiens une séance d'au moins {n} minutes.", unit: "min", flavor: "cardio" }),
  w({ key: "w_bigset", metric: "best_sets", targets: [12, 16, 20, 25], effort: 2, title: "Séance monstre", description: "Fais une séance d'au moins {n} séries.", unit: "séries", flavor: "muscu" }),
  w({ key: "w_exercises", metric: "best_exercises", targets: [5, 6, 7, 9], effort: 2, title: "Full body", description: "Mets {n} exercices dans une même séance.", unit: "exercices", flavor: "any" }),
  w({ key: "w_variety", metric: "variety", targets: [6, 10, 14, 18], effort: 2, title: "Explorateur", description: "Travaille {n} exercices différents cette semaine.", unit: "exercices", flavor: "any" }),
  w({ key: "w_push_reps", metric: "ex_reps", pattern: "push", targets: [100, 200, 350, 500], effort: 2, title: "Centurion des pompes", description: "Cumule {n} pompes dans la semaine.", unit: "pompes", flavor: "street" }),
  w({ key: "w_push_set", metric: "best_ex_reps", pattern: "push", targets: [15, 25, 40, 50], effort: 3, title: "Record de pompes", description: "Sors une série de {n} pompes d'affilée.", unit: "pompes", flavor: "street" }),
  w({ key: "w_push_sets", metric: "ex_sets", pattern: "push", targets: [8, 12, 16, 20], effort: 2, title: "Poussée régulière", description: "Fais {n} séries de pompes cette semaine.", unit: "séries", flavor: "street" }),
  w({ key: "w_pull_reps", metric: "ex_reps", pattern: "pull", targets: [20, 50, 100, 150], effort: 3, title: "Roi de la barre", description: "Cumule {n} tractions dans la semaine.", unit: "tractions", needs: BAR, flavor: "street" }),
  w({ key: "w_pull_set", metric: "best_ex_reps", pattern: "pull", targets: [5, 8, 12, 18], effort: 3, title: "Série de tractions", description: "Enchaîne {n} tractions d'affilée.", unit: "tractions", needs: BAR, flavor: "street" }),
  w({ key: "w_pull_sets", metric: "ex_sets", pattern: "pull", targets: [6, 9, 12, 16], effort: 2, title: "Abonné à la barre", description: "Fais {n} séries de tractions cette semaine.", unit: "séries", needs: BAR, flavor: "street" }),
  w({ key: "w_dip_reps", metric: "ex_reps", pattern: "dip", targets: [40, 100, 180, 250], effort: 2, title: "Dips en masse", description: "Cumule {n} dips dans la semaine.", unit: "dips", needs: DIPS, flavor: "street" }),
  w({ key: "w_dip_set", metric: "best_ex_reps", pattern: "dip", targets: [8, 15, 20, 30], effort: 3, title: "Record de dips", description: "Fais {n} dips d'affilée.", unit: "dips", needs: DIPS, flavor: "street" }),
  w({ key: "w_dip_sets", metric: "ex_sets", pattern: "dip", targets: [6, 9, 12, 16], effort: 2, title: "Habitué des barres", description: "Fais {n} séries de dips cette semaine.", unit: "séries", needs: DIPS, flavor: "street" }),
  w({ key: "w_squat_reps", metric: "ex_reps", pattern: "squat", targets: [80, 150, 250, 400], effort: 2, title: "Squat club", description: "Cumule {n} squats ou fentes.", unit: "reps", flavor: "any" }),
  w({ key: "w_squat_set", metric: "best_ex_reps", pattern: "squat", targets: [25, 40, 60, 80], effort: 3, title: "Cuisses en acier", description: "Fais {n} squats ou fentes d'affilée.", unit: "reps", flavor: "street" }),
  w({ key: "w_legs_sets", metric: "ex_sets", pattern: "legs", targets: [6, 10, 14, 18], effort: 2, title: "Fondations", description: "Fais {n} séries pour les jambes.", unit: "séries", flavor: "muscu" }),
  w({ key: "w_legs_reps", metric: "ex_reps", pattern: "legs", targets: [150, 250, 400, 600], effort: 2, title: "Montée en puissance", description: "Cumule {n} répétitions jambes.", unit: "reps", flavor: "any" }),
  w({ key: "w_core_sets", metric: "ex_sets", pattern: "core", targets: [6, 9, 12, 16], effort: 2, title: "Tablette en chantier", description: "Fais {n} séries d'abdos cette semaine.", unit: "séries", flavor: "core" }),
  w({ key: "w_core_reps", metric: "ex_reps", pattern: "core", targets: [60, 120, 200, 300], effort: 2, title: "Abdos d'acier", description: "Cumule {n} répétitions d'abdos.", unit: "reps", flavor: "core" }),
  w({ key: "w_hold", metric: "ex_reps", pattern: "hold", targets: [240, 400, 600, 900], effort: 2, title: "Gainage de fer", description: "Cumule {n} secondes de gainage.", unit: "s", flavor: "core" }),
  w({ key: "w_hold_set", metric: "best_ex_reps", pattern: "hold", targets: [45, 75, 120, 180], effort: 3, title: "Inébranlable", description: "Tiens {n} secondes de gainage d'un coup.", unit: "s", flavor: "core" }),
  w({ key: "w_row_sets", metric: "ex_sets", pattern: "row", targets: [6, 10, 14, 18], effort: 2, title: "Dos en V", description: "Fais {n} séries de tirage ou de rowing.", unit: "séries", flavor: "any" }),
  w({ key: "w_row_reps", metric: "ex_reps", pattern: "row", targets: [60, 120, 180, 250], effort: 2, title: "Tireur d'élite", description: "Cumule {n} répétitions de tirage.", unit: "reps", flavor: "muscu" }),
  w({ key: "w_shoulder_sets", metric: "ex_sets", pattern: "shoulder", targets: [5, 8, 12, 15], effort: 2, title: "Épaules rondes", description: "Fais {n} séries d'épaules cette semaine.", unit: "séries", flavor: "muscu" }),
  w({ key: "w_shoulder_reps", metric: "ex_reps", pattern: "shoulder", targets: [60, 100, 160, 220], effort: 2, title: "Deltoïdes", description: "Cumule {n} répétitions d'épaules.", unit: "reps", flavor: "muscu" }),
  w({ key: "w_arms_sets", metric: "ex_sets", pattern: "arms", targets: [6, 10, 14, 18], effort: 2, title: "Manches trop courtes", description: "Fais {n} séries de biceps ou triceps.", unit: "séries", flavor: "muscu" }),
  w({ key: "w_arms_reps", metric: "ex_reps", pattern: "arms", targets: [60, 120, 180, 250], effort: 2, title: "Gros bras", description: "Cumule {n} répétitions de bras.", unit: "reps", flavor: "muscu" }),
  w({ key: "w_machine", metric: "ex_sets", pattern: "machine", targets: [10, 16, 22, 30], effort: 2, title: "Habitué de la salle", description: "Fais {n} séries sur machine ou poulie.", unit: "séries", needs: MACHINES, flavor: "muscu" }),
  w({ key: "w_morning", metric: "morning", targets: [1, 2, 2, 3], effort: 2, title: "Club des lève-tôt", description: "Termine {n} séance(s) avant 10 h.", unit: "séances", flavor: "any" }),
  w({ key: "w_evening", metric: "evening", targets: [1, 2, 3, 3], effort: 1, title: "Oiseau de nuit", description: "Termine {n} séance(s) après 19 h.", unit: "séances", flavor: "any" }),
  w({ key: "w_weekend", metric: "weekend", targets: [1, 1, 2, 2], effort: 2, title: "Week-end actif", description: "Fais {n} séance(s) samedi ou dimanche.", unit: "séances", flavor: "any" }),
  w({ key: "w_feedback", metric: "feedback", targets: [1, 2, 3, 3], effort: 1, title: "Écoute le coach", description: "Donne ton ressenti après {n} séance(s).", unit: "ressentis", flavor: "any" }),
  w({ key: "w_xp", metric: "xp", targets: [200, 300, 400, 550], effort: 2, title: "Chasseur d'XP", description: "Gagne {n} XP cette semaine.", unit: "XP", flavor: "any" }),
  w({ key: "w_records", metric: "records", targets: [1, 2, 3, 4], effort: 3, title: "Briseur de records", description: "Bats {n} record(s) cette semaine.", unit: "records", flavor: "muscu" }),
  w({ key: "w_places", metric: "places", targets: [1, 2, 2, 3], effort: 2, title: "Change de décor", description: "Entraîne-toi dans {n} lieu(x) : ta salle, un spot…", unit: "lieux", flavor: "street" }),
];

/** XP par palier : de quoi motiver sans écraser l'XP des séances. */
const XP_BASE: Record<Cadence, [number, number, number, number]> = { daily: [15, 20, 20, 25], weekly: [40, 50, 60, 70] };
const EFFORT_MULT = { 1: 1, 2: 1.4, 3: 1.8 } as const;

export function rewardOf(item: Pick<PoolItem, "cadence" | "effort">, tier: number) {
  return Math.round((XP_BASE[item.cadence][tier] * EFFORT_MULT[item.effort]) / 5) * 5;
}

export const POOL_BY_KEY = new Map(POOL.map((p) => [p.key, p]));

/** Nombre de défis tirés (et validables) par période. */
export const PICKS: Record<Cadence, number> = { daily: 3, weekly: 3 };
