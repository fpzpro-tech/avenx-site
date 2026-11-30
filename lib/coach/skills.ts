/**
 * Arbre de compétences street workout, repris de l'app iPhone (skillProgressionEngine, types/skills,
 * matrice de calibration pour les zones sensibles). Calculé à la volée, rien n'est stocké.
 */
export type AIPerformanceSnapshot = { pushupsMax: number; pullupsMax: number; dipsMax: number; plankSeconds: number };

/** Catégories arbre de compétences street / calisthenics. */
export type SkillTreeCategory =
  | "push"
  | "pull"
  | "core"
  | "legs"
  | "static"
  | "explosive"
  | "mobility"
  | "freestyle_future";

/** Niveau de difficulté affiché (1 = base). */
export type SkillDifficultyTier = 1 | 2 | 3 | 4 | 5;

export type SkillTreePainFlags = {
  shoulderPain?: boolean;
  wristPain?: boolean;
  kneePain?: boolean;
  lowerBackPain?: boolean;
};

/** Entrées local-first pour décision de déblocage (performances réelles, XP, readiness…). */
export type SkillUnlockInput = {
  performance: AIPerformanceSnapshot;
  /** Score agrégé 0–100 (ex. capability engine). */
  capabilityScore: number;
  totalXp: number;
  workoutsCompleted: number;
  streakDays: number;
  /** 0–1 si disponible. */
  consistencyRatio: number | null;
  readinessAvg: number | null;
  painFlags?: SkillTreePainFlags;
  /** Optionnel : facteur planner long terme (ralentit les déblocages si &lt; 1). */
  conservativeProgressionFactor?: number | null;
};

export type SkillDefinition = {
  id: string;
  title: string;
  category: SkillTreeCategory;
  tier: SkillDifficultyTier;
  /** Prérequis : ids d’autres skills. */
  prerequisiteSkillIds: readonly string[];
  minPushupsMax: number | null;
  minPullupsMax: number | null;
  minDipsMax: number | null;
  minPlankSeconds: number | null;
  minSquatControlProxy: number | null;
  minCapabilityScore: number | null;
  minXpTotal: number;
  minReadinessAvg: number | null;
  /** XP cumulé requis pour considérer le skill « mûr » (anti unlock trop tôt). */
  xpUnlockThreshold: number;
  /** Ids exercices bibliothèque recommandés pour travailler le skill. */
  recommendedExerciseIds: readonly string[];
  /** Lien matrice calibration (garde blessure / complexité). */
  calibrationExerciseId: string;
  /** Readiness estimée pour ce skill une fois bases acquises (0–100, indicatif). */
  estimatedReadinessWhenReady: number;
};

export type SkillNodeEvaluation = {
  skillId: string;
  title: string;
  category: SkillTreeCategory;
  tier: SkillDifficultyTier;
  unlocked: boolean;
  lockReasons: readonly string[];
  /** 0–1 progression vers déblocage. */
  progress01: number;
  calibrationExerciseId: string;
  recommendedExerciseIds: readonly string[];
  estimatedReadinessWhenReady: number;
};

export type SkillUnlockLogicResult = {
  nodes: readonly SkillNodeEvaluation[];
  byCategory: Readonly<Record<SkillTreeCategory, readonly SkillNodeEvaluation[]>>;
  coachMessages: readonly string[];
};

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export const AVENX_SKILL_DEFINITIONS: readonly SkillDefinition[] = [
  {
    id: "push_up",
    title: "Push-up solide",
    category: "push",
    tier: 1,
    prerequisiteSkillIds: [],
    minPushupsMax: 0,
    minPullupsMax: null,
    minDipsMax: null,
    minPlankSeconds: null,
    minSquatControlProxy: null,
    minCapabilityScore: null,
    minXpTotal: 0,
    minReadinessAvg: null,
    xpUnlockThreshold: 0,
    recommendedExerciseIds: ["pushups", "incline-pushups", "knee-push-up"],
    calibrationExerciseId: "pushups",
    estimatedReadinessWhenReady: 72,
  },
  {
    id: "decline_push_up",
    title: "Decline push-up",
    category: "push",
    tier: 2,
    prerequisiteSkillIds: ["push_up"],
    minPushupsMax: 12,
    minPullupsMax: null,
    minDipsMax: null,
    minPlankSeconds: 35,
    minSquatControlProxy: null,
    minCapabilityScore: 42,
    minXpTotal: 120,
    minReadinessAvg: 52,
    xpUnlockThreshold: 400,
    recommendedExerciseIds: ["decline-push-up", "pushups"],
    calibrationExerciseId: "decline-push-up",
    estimatedReadinessWhenReady: 68,
  },
  {
    id: "dips",
    title: "Dips propres",
    category: "push",
    tier: 3,
    prerequisiteSkillIds: ["decline_push_up"],
    minPushupsMax: 18,
    minPullupsMax: null,
    minDipsMax: 3,
    minPlankSeconds: 40,
    minSquatControlProxy: null,
    minCapabilityScore: 50,
    minXpTotal: 400,
    minReadinessAvg: 55,
    xpUnlockThreshold: 1200,
    recommendedExerciseIds: ["dips", "bench-dip", "assisted-dip"],
    calibrationExerciseId: "dips",
    estimatedReadinessWhenReady: 62,
  },
  {
    id: "pseudo_planche",
    title: "Pseudo / tuck planche lean",
    category: "push",
    tier: 4,
    prerequisiteSkillIds: ["dips"],
    minPushupsMax: 25,
    minPullupsMax: null,
    minDipsMax: 6,
    minPlankSeconds: 55,
    minSquatControlProxy: null,
    minCapabilityScore: 62,
    minXpTotal: 900,
    minReadinessAvg: 58,
    xpUnlockThreshold: 2800,
    recommendedExerciseIds: ["tuck-planche-lean", "plank-lean", "diamond-push-up"],
    calibrationExerciseId: "tuck-planche-lean",
    estimatedReadinessWhenReady: 58,
  },
  {
    id: "handstand_push_up",
    title: "Handstand push-up (progression mur)",
    category: "push",
    tier: 5,
    prerequisiteSkillIds: ["pseudo_planche"],
    minPushupsMax: 30,
    minPullupsMax: 8,
    minDipsMax: 8,
    minPlankSeconds: 70,
    minSquatControlProxy: null,
    minCapabilityScore: 72,
    minXpTotal: 2000,
    minReadinessAvg: 62,
    xpUnlockThreshold: 5200,
    recommendedExerciseIds: ["wall-handstand-hold", "pike-push-up", "handstand-negative"],
    calibrationExerciseId: "wall-handstand-hold",
    estimatedReadinessWhenReady: 55,
  },
  {
    id: "australian_row",
    title: "Australian row",
    category: "pull",
    tier: 1,
    prerequisiteSkillIds: [],
    minPushupsMax: null,
    minPullupsMax: 0,
    minDipsMax: null,
    minPlankSeconds: null,
    minSquatControlProxy: null,
    minCapabilityScore: null,
    minXpTotal: 0,
    minReadinessAvg: null,
    xpUnlockThreshold: 0,
    recommendedExerciseIds: ["australian-rows", "body-rows"],
    calibrationExerciseId: "australian-rows",
    estimatedReadinessWhenReady: 74,
  },
  {
    id: "pull_up",
    title: "Pull-up strict",
    category: "pull",
    tier: 2,
    prerequisiteSkillIds: ["australian_row"],
    minPushupsMax: 8,
    minPullupsMax: 3,
    minDipsMax: null,
    minPlankSeconds: 30,
    minSquatControlProxy: null,
    minCapabilityScore: 45,
    minXpTotal: 200,
    minReadinessAvg: 52,
    xpUnlockThreshold: 900,
    recommendedExerciseIds: ["pullups", "band-assisted-pull-up", "negative-pull-up"],
    calibrationExerciseId: "pullups",
    estimatedReadinessWhenReady: 65,
  },
  {
    id: "chest_to_bar",
    title: "Chest-to-bar",
    category: "pull",
    tier: 3,
    prerequisiteSkillIds: ["pull_up"],
    minPushupsMax: 12,
    minPullupsMax: 8,
    minDipsMax: null,
    minPlankSeconds: 40,
    minSquatControlProxy: null,
    minCapabilityScore: 58,
    minXpTotal: 700,
    minReadinessAvg: 58,
    xpUnlockThreshold: 2400,
    recommendedExerciseIds: ["chest-to-bar-pull-up", "pullups"],
    calibrationExerciseId: "chest-to-bar-pull-up",
    estimatedReadinessWhenReady: 60,
  },
  {
    id: "explosive_pull_up",
    title: "Pull-up explosif",
    category: "pull",
    tier: 4,
    prerequisiteSkillIds: ["chest_to_bar"],
    minPushupsMax: 15,
    minPullupsMax: 10,
    minDipsMax: null,
    minPlankSeconds: 45,
    minSquatControlProxy: null,
    minCapabilityScore: 64,
    minXpTotal: 1200,
    minReadinessAvg: 60,
    xpUnlockThreshold: 3600,
    recommendedExerciseIds: ["pullups", "chest-to-bar-pull-up"],
    calibrationExerciseId: "pullups",
    estimatedReadinessWhenReady: 58,
  },
  {
    id: "muscle_up_progression",
    title: "Muscle-up (progression)",
    category: "pull",
    tier: 5,
    prerequisiteSkillIds: ["explosive_pull_up"],
    minPushupsMax: 20,
    minPullupsMax: 12,
    minDipsMax: 6,
    minPlankSeconds: 55,
    minSquatControlProxy: null,
    minCapabilityScore: 72,
    minXpTotal: 2200,
    minReadinessAvg: 62,
    xpUnlockThreshold: 6500,
    recommendedExerciseIds: ["muscle-up-transition", "jumping-muscle-up", "band-assisted-muscle-up"],
    calibrationExerciseId: "muscle-up-transition",
    estimatedReadinessWhenReady: 56,
  },
  {
    id: "plank",
    title: "Planche stable",
    category: "core",
    tier: 1,
    prerequisiteSkillIds: [],
    minPushupsMax: null,
    minPullupsMax: null,
    minDipsMax: null,
    minPlankSeconds: 0,
    minSquatControlProxy: null,
    minCapabilityScore: null,
    minXpTotal: 0,
    minReadinessAvg: null,
    xpUnlockThreshold: 0,
    recommendedExerciseIds: ["plank", "knee-plank"],
    calibrationExerciseId: "plank",
    estimatedReadinessWhenReady: 78,
  },
  {
    id: "hollow_hold",
    title: "Hollow hold",
    category: "core",
    tier: 2,
    prerequisiteSkillIds: ["plank"],
    minPushupsMax: null,
    minPullupsMax: null,
    minDipsMax: null,
    minPlankSeconds: 40,
    minSquatControlProxy: null,
    minCapabilityScore: 40,
    minXpTotal: 150,
    minReadinessAvg: 50,
    xpUnlockThreshold: 500,
    recommendedExerciseIds: ["hollow-hold", "dead-bug"],
    calibrationExerciseId: "hollow-hold",
    estimatedReadinessWhenReady: 70,
  },
  {
    id: "hanging_knee_raise",
    title: "Hanging knee raise",
    category: "core",
    tier: 3,
    prerequisiteSkillIds: ["hollow_hold"],
    minPushupsMax: 8,
    minPullupsMax: 3,
    minDipsMax: null,
    minPlankSeconds: 45,
    minSquatControlProxy: null,
    minCapabilityScore: 48,
    minXpTotal: 500,
    minReadinessAvg: 54,
    xpUnlockThreshold: 1800,
    recommendedExerciseIds: ["hanging-knee-raises", "dead-bug"],
    calibrationExerciseId: "hanging-knee-raises",
    estimatedReadinessWhenReady: 64,
  },
  {
    id: "leg_raise",
    title: "Leg raise suspendu",
    category: "core",
    tier: 4,
    prerequisiteSkillIds: ["hanging_knee_raise"],
    minPushupsMax: 10,
    minPullupsMax: 6,
    minDipsMax: null,
    minPlankSeconds: 55,
    minSquatControlProxy: null,
    minCapabilityScore: 58,
    minXpTotal: 900,
    minReadinessAvg: 56,
    xpUnlockThreshold: 3200,
    recommendedExerciseIds: ["hanging-leg-raise", "hanging-knee-raises"],
    calibrationExerciseId: "hanging-leg-raise",
    estimatedReadinessWhenReady: 60,
  },
  {
    id: "dragon_flag_progression",
    title: "Dragon flag (progression)",
    category: "core",
    tier: 5,
    prerequisiteSkillIds: ["leg_raise"],
    minPushupsMax: 15,
    minPullupsMax: 8,
    minDipsMax: null,
    minPlankSeconds: 70,
    minSquatControlProxy: null,
    minCapabilityScore: 68,
    minXpTotal: 1800,
    minReadinessAvg: 58,
    xpUnlockThreshold: 6000,
    recommendedExerciseIds: ["hollow-hold", "plank", "hanging-leg-raise"],
    calibrationExerciseId: "hollow-hold",
    estimatedReadinessWhenReady: 55,
  },
  {
    id: "squat",
    title: "Squat contrôlé",
    category: "legs",
    tier: 1,
    prerequisiteSkillIds: [],
    minPushupsMax: null,
    minPullupsMax: null,
    minDipsMax: null,
    minPlankSeconds: null,
    minSquatControlProxy: null,
    minCapabilityScore: null,
    minXpTotal: 0,
    minReadinessAvg: null,
    xpUnlockThreshold: 0,
    recommendedExerciseIds: ["air-squats", "assisted-squat", "chair-squat"],
    calibrationExerciseId: "air-squats",
    estimatedReadinessWhenReady: 76,
  },
  {
    id: "lunge",
    title: "Fente / lunge",
    category: "legs",
    tier: 2,
    prerequisiteSkillIds: ["squat"],
    minPushupsMax: null,
    minPullupsMax: null,
    minDipsMax: null,
    minPlankSeconds: 30,
    minSquatControlProxy: 38,
    minCapabilityScore: 42,
    minXpTotal: 200,
    minReadinessAvg: 52,
    xpUnlockThreshold: 800,
    recommendedExerciseIds: ["reverse-lunge", "walking-lunges", "split-squats"],
    calibrationExerciseId: "reverse-lunge",
    estimatedReadinessWhenReady: 70,
  },
  {
    id: "bulgarian_split_squat",
    title: "Bulgarian split squat",
    category: "legs",
    tier: 3,
    prerequisiteSkillIds: ["lunge"],
    minPushupsMax: null,
    minPullupsMax: null,
    minDipsMax: null,
    minPlankSeconds: 40,
    minSquatControlProxy: 48,
    minCapabilityScore: 55,
    minXpTotal: 700,
    minReadinessAvg: 56,
    xpUnlockThreshold: 2600,
    recommendedExerciseIds: ["bulgarian-split-squat", "split-squats"],
    calibrationExerciseId: "bulgarian-split-squat",
    estimatedReadinessWhenReady: 62,
  },
  {
    id: "pistol_progression",
    title: "Pistol squat (progression)",
    category: "legs",
    tier: 4,
    prerequisiteSkillIds: ["bulgarian_split_squat"],
    minPushupsMax: null,
    minPullupsMax: null,
    minDipsMax: null,
    minPlankSeconds: 50,
    minSquatControlProxy: 58,
    minCapabilityScore: 62,
    minXpTotal: 1400,
    minReadinessAvg: 58,
    xpUnlockThreshold: 4800,
    recommendedExerciseIds: ["assisted-pistol-squat", "pistol-squat"],
    calibrationExerciseId: "assisted-pistol-squat",
    estimatedReadinessWhenReady: 58,
  },
  {
    id: "jump_squat",
    title: "Jump squat maîtrisé",
    category: "legs",
    tier: 5,
    prerequisiteSkillIds: ["pistol_progression"],
    minPushupsMax: null,
    minPullupsMax: null,
    minDipsMax: null,
    minPlankSeconds: 55,
    minSquatControlProxy: 62,
    minCapabilityScore: 65,
    minXpTotal: 2000,
    minReadinessAvg: 60,
    xpUnlockThreshold: 5200,
    recommendedExerciseIds: ["jump-squats", "air-squats"],
    calibrationExerciseId: "jump-squats",
    estimatedReadinessWhenReady: 56,
  },
  {
    id: "frog_stand",
    title: "Frog stand",
    category: "static",
    tier: 2,
    prerequisiteSkillIds: ["push_up"],
    minPushupsMax: 15,
    minPullupsMax: null,
    minDipsMax: null,
    minPlankSeconds: 50,
    minSquatControlProxy: null,
    minCapabilityScore: 52,
    minXpTotal: 500,
    minReadinessAvg: 56,
    xpUnlockThreshold: 2000,
    recommendedExerciseIds: ["frog-stand", "plank"],
    calibrationExerciseId: "frog-stand",
    estimatedReadinessWhenReady: 58,
  },
  {
    id: "tuck_planche",
    title: "Tuck planche",
    category: "static",
    tier: 3,
    prerequisiteSkillIds: ["frog_stand"],
    minPushupsMax: 22,
    minPullupsMax: 5,
    minDipsMax: 4,
    minPlankSeconds: 60,
    minSquatControlProxy: null,
    minCapabilityScore: 60,
    minXpTotal: 1200,
    minReadinessAvg: 58,
    xpUnlockThreshold: 4000,
    recommendedExerciseIds: ["tuck-planche-lean", "tuck-planche-hold"],
    calibrationExerciseId: "tuck-planche-hold",
    estimatedReadinessWhenReady: 56,
  },
  {
    id: "front_lever_tuck",
    title: "Front lever tuck",
    category: "static",
    tier: 4,
    prerequisiteSkillIds: ["pull_up", "tuck_planche"],
    minPushupsMax: 18,
    minPullupsMax: 8,
    minDipsMax: null,
    minPlankSeconds: 55,
    minSquatControlProxy: null,
    minCapabilityScore: 64,
    minXpTotal: 1800,
    minReadinessAvg: 60,
    xpUnlockThreshold: 5200,
    recommendedExerciseIds: ["tuck-front-lever-row", "hollow-hold"],
    calibrationExerciseId: "tuck-front-lever-row",
    estimatedReadinessWhenReady: 54,
  },
  {
    id: "back_lever_basics",
    title: "Back lever (bases)",
    category: "static",
    tier: 4,
    prerequisiteSkillIds: ["pull_up"],
    minPushupsMax: 15,
    minPullupsMax: 8,
    minDipsMax: null,
    minPlankSeconds: 50,
    minSquatControlProxy: null,
    minCapabilityScore: 62,
    minXpTotal: 1600,
    minReadinessAvg: 58,
    xpUnlockThreshold: 5000,
    recommendedExerciseIds: ["skin-the-cat", "dead-hang", "scap-pullups"],
    calibrationExerciseId: "dead-hang",
    estimatedReadinessWhenReady: 54,
  },
  {
    id: "depth_jump_progression",
    title: "Explosif / plyo (progression)",
    category: "explosive",
    tier: 3,
    prerequisiteSkillIds: ["squat", "lunge"],
    minPushupsMax: null,
    minPullupsMax: null,
    minDipsMax: null,
    minPlankSeconds: 40,
    minSquatControlProxy: 45,
    minCapabilityScore: 55,
    minXpTotal: 800,
    minReadinessAvg: 58,
    xpUnlockThreshold: 3000,
    recommendedExerciseIds: ["jump-squats", "burpees"],
    calibrationExerciseId: "jump-squats",
    estimatedReadinessWhenReady: 58,
  },
  {
    id: "mobility_flow_basics",
    title: "Mobilité quotidienne",
    category: "mobility",
    tier: 1,
    prerequisiteSkillIds: [],
    minPushupsMax: null,
    minPullupsMax: null,
    minDipsMax: null,
    minPlankSeconds: null,
    minSquatControlProxy: null,
    minCapabilityScore: null,
    minXpTotal: 0,
    minReadinessAvg: null,
    xpUnlockThreshold: 0,
    recommendedExerciseIds: ["cat-cow", "dead-bug", "hollow-hold"],
    calibrationExerciseId: "dead-bug",
    estimatedReadinessWhenReady: 82,
  },
  {
    id: "freestyle_future",
    title: "Freestyle (bientôt)",
    category: "freestyle_future",
    tier: 5,
    prerequisiteSkillIds: [],
    minPushupsMax: 999,
    minPullupsMax: 999,
    minDipsMax: 999,
    minPlankSeconds: 999,
    minSquatControlProxy: 999,
    minCapabilityScore: 100,
    minXpTotal: 999999,
    minReadinessAvg: 100,
    xpUnlockThreshold: 999999,
    recommendedExerciseIds: [],
    calibrationExerciseId: "plank",
    estimatedReadinessWhenReady: 40,
  },
];


type Pain = SkillTreePainFlags;
/** Zones qui bloquent un skill (extrait de exerciseCalibrationMatrix). */
const FORBIDDEN: Record<string, Pain> = {
  "air-squats": { kneePain: true },
  "assisted-pistol-squat": { kneePain: true },
  "bulgarian-split-squat": { kneePain: true },
  "decline-push-up": { shoulderPain: true, wristPain: true },
  dips: { shoulderPain: true, wristPain: true },
  "frog-stand": { wristPain: true, shoulderPain: true },
  "jump-squats": { kneePain: true },
  pushups: { shoulderPain: true, wristPain: true },
  "reverse-lunge": { kneePain: true },
};
const TITLE_BY_ID: Record<string, string> = Object.fromEntries(AVENX_SKILL_DEFINITIONS.map((d) => [d.id, d.title]));
const calibrationForSkill = (id: string) => ({ forbiddenIf: FORBIDDEN[id] ?? {} });
function painBlocksEntry(entry: { forbiddenIf: Pain }, pain: Pain | undefined): boolean {
  if (!pain) return false;
  const f = entry.forbiddenIf;
  return Boolean((f.shoulderPain && pain.shoulderPain) || (f.wristPain && pain.wristPain) || (f.kneePain && pain.kneePain) || (f.lowerBackPain && pain.lowerBackPain));
}

function meetsPerformance(def: SkillDefinition, p: AIPerformanceSnapshot): boolean {
  if (def.minPushupsMax != null && p.pushupsMax < def.minPushupsMax) return false;
  if (def.minPullupsMax != null && p.pullupsMax < def.minPullupsMax) return false;
  if (def.minDipsMax != null && p.dipsMax < def.minDipsMax) return false;
  if (def.minPlankSeconds != null && p.plankSeconds < def.minPlankSeconds) return false;
  if (def.minSquatControlProxy != null) {
    const proxy = Math.round((p.pushupsMax + p.plankSeconds) * 0.35);
    if (proxy < def.minSquatControlProxy) return false;
  }
  return true;
}

function progressParts(
  def: SkillDefinition,
  input: SkillUnlockInput,
  unlockedIds: ReadonlySet<string>
): number {
  const p = input.performance;
  const parts: number[] = [];

  if (def.minPushupsMax != null && def.minPushupsMax > 0) {
    parts.push(clamp(p.pushupsMax / def.minPushupsMax, 0, 1));
  }
  if (def.minPullupsMax != null && def.minPullupsMax > 0) {
    parts.push(clamp(p.pullupsMax / def.minPullupsMax, 0, 1));
  }
  if (def.minDipsMax != null && def.minDipsMax > 0) {
    parts.push(clamp(p.dipsMax / def.minDipsMax, 0, 1));
  }
  if (def.minPlankSeconds != null && def.minPlankSeconds > 0) {
    parts.push(clamp(p.plankSeconds / def.minPlankSeconds, 0, 1));
  }
  if (def.minCapabilityScore != null) {
    parts.push(clamp(input.capabilityScore / def.minCapabilityScore, 0, 1));
  }
  if (def.xpUnlockThreshold > 0 && def.id !== "freestyle_future") {
    const xpNeed = Math.round(def.xpUnlockThreshold / clamp(input.conservativeProgressionFactor ?? 1, 0.85, 1));
    parts.push(clamp(input.totalXp / xpNeed, 0, 1));
  }
  const prereq = def.prerequisiteSkillIds.filter((id) => id !== "freestyle_future");
  if (prereq.length) {
    const ok = prereq.every((id) => unlockedIds.has(id));
    parts.push(ok ? 1 : prereq.filter((id) => unlockedIds.has(id)).length / prereq.length);
  }

  const readinessNeed =
    def.minReadinessAvg != null
      ? def.minReadinessAvg +
        ((input.conservativeProgressionFactor ?? 1) < 0.94 ? 6 : 0) +
        (input.readinessAvg != null && input.readinessAvg < 55 ? 4 : 0)
      : null;
  if (readinessNeed != null && input.readinessAvg != null) {
    parts.push(clamp(input.readinessAvg / readinessNeed, 0, 1));
  }

  if (!parts.length) return def.id === "freestyle_future" ? 0 : 1;
  return clamp(parts.reduce((a, b) => a + b, 0) / parts.length, 0, 1);
}

function evaluateOne(
  def: SkillDefinition,
  input: SkillUnlockInput,
  unlockedIds: ReadonlySet<string>
): SkillNodeEvaluation {
  const reasons: string[] = [];
  const entry = calibrationForSkill(def.calibrationExerciseId);

  if (def.id === "freestyle_future") {
    reasons.push("Bientôt sur AVENX — mode freestyle en préparation.");
  }

  if (painBlocksEntry(entry, input.painFlags)) {
    reasons.push("À éviter pour l’instant avec ta zone sensible.");
  }

  for (const pre of def.prerequisiteSkillIds) {
    if (!unlockedIds.has(pre)) reasons.push(`Valide d’abord : ${TITLE_BY_ID[pre] ?? pre}`);
  }

  if (def.tier >= 4 && input.consistencyRatio != null && input.consistencyRatio < 0.42) {
    reasons.push("Régularité encore insuffisante pour valider ce skill avancé.");
  }

  if (def.tier >= 4 && input.workoutsCompleted < 4) {
    reasons.push("Quelques séances de plus pour valider ce skill avancé.");
  }

  const xpNeed = Math.round(def.xpUnlockThreshold / clamp(input.conservativeProgressionFactor ?? 1, 0.85, 1));
  if (input.totalXp < xpNeed) reasons.push(`${new Intl.NumberFormat("fr-FR").format(xpNeed)} XP requis`);

  if (def.minCapabilityScore != null && input.capabilityScore < def.minCapabilityScore) {
    reasons.push(`Score de capacité < ${def.minCapabilityScore}.`);
  }

  const readinessNeed =
    def.minReadinessAvg != null
      ? def.minReadinessAvg +
        ((input.conservativeProgressionFactor ?? 1) < 0.94 ? 6 : 0) +
        (input.readinessAvg != null && input.readinessAvg < 52 ? 8 : 0)
      : null;
  if (readinessNeed != null) {
    const r = input.readinessAvg ?? 70;
    if (r < readinessNeed) reasons.push(`Readiness insuffisant pour skill avancé (seuil ${readinessNeed}).`);
  }

  if (def.tier >= 4 && (input.readinessAvg ?? 72) < 56) {
    reasons.push("Readiness bas : pas de nouveau skill avancé pour l’instant.");
  }

  if (!meetsPerformance(def, input.performance)) {
    reasons.push("Performances réelles encore en dessous du repère AVENX.");
  }

  const unlocked = reasons.length === 0;
  const progress01 = progressParts(def, input, unlockedIds);

  return {
    skillId: def.id,
    title: def.title,
    category: def.category,
    tier: def.tier,
    unlocked,
    lockReasons: unlocked ? [] : reasons,
    progress01,
    calibrationExerciseId: def.calibrationExerciseId,
    recommendedExerciseIds: def.recommendedExerciseIds,
    estimatedReadinessWhenReady: def.estimatedReadinessWhenReady,
  };
}

function buildCoachMessages(nodes: readonly SkillNodeEvaluation[]): string[] {
  const out: string[] = [];
  const dip = nodes.find((n) => n.skillId === "dips");
  if (dip && !dip.unlocked && dip.progress01 >= 0.52) {
    out.push("Tu es proche de débloquer ton premier dip strict.");
  }
  const mu = nodes.find((n) => n.skillId === "muscle_up_progression");
  if (mu && !mu.unlocked && mu.progress01 >= 0.45 && mu.progress01 < 0.9) {
    out.push("Ton niveau pull permet bientôt les progressions muscle-up — encore un peu de volume propre.");
  }
  const frog = nodes.find((n) => n.skillId === "frog_stand");
  if (frog && !frog.unlocked && frog.progress01 >= 0.4 && frog.progress01 < 0.75) {
    out.push("AVENX recommande encore du travail de stabilité avant le frog stand.");
  }
  if (!out.length) {
    out.push("Chaque déblocage est calibré sur tes séances réelles — continue régulier, la progression suivra.");
  }
  return out.slice(0, 4);
}

const ALL_CATEGORIES: SkillTreeCategory[] = [
  "push",
  "pull",
  "core",
  "legs",
  "static",
  "explosive",
  "mobility",
  "freestyle_future",
];

function computeUnlockedIds(input: SkillUnlockInput): Set<string> {
  const sorted = [...AVENX_SKILL_DEFINITIONS].sort((a, b) => a.tier - b.tier || a.id.localeCompare(b.id));
  const unlocked = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const def of sorted) {
      if (unlocked.has(def.id)) continue;
      const ev = evaluateOne(def, input, unlocked);
      if (ev.unlocked) {
        unlocked.add(def.id);
        changed = true;
      }
    }
  }
  return unlocked;
}

/**
 * Logique de déblocage V2 — conservatrice, matrice calibration, compatible planner long terme (facteur optionnel).
 * Ne modifie aucune séance.
 */
export function skillUnlockLogic(input: SkillUnlockInput): SkillUnlockLogicResult {
  const sorted = [...AVENX_SKILL_DEFINITIONS].sort((a, b) => a.tier - b.tier || a.id.localeCompare(b.id));
  const unlockedIds = computeUnlockedIds(input);
  const nodes: SkillNodeEvaluation[] = sorted.map((def) => {
    const ev = evaluateOne(def, input, unlockedIds);
    return {
      ...ev,
      unlocked: unlockedIds.has(def.id),
    };
  });

  const byCategory = {} as Record<SkillTreeCategory, SkillNodeEvaluation[]>;
  for (const c of ALL_CATEGORIES) byCategory[c] = [];
  for (const n of nodes) {
    byCategory[n.category].push(n);
  }

  return {
    nodes,
    byCategory,
    coachMessages: buildCoachMessages(nodes),
  };
}
