/**
 * Bilan de forme du coach AVENX : repris de l'app iPhone (mêmes questions, mêmes calculs),
 * pour que l'évaluation donne le même résultat sur les deux apps.
 * Sources natives : mapOnboardingToAIProfile, calculateRealLevel, realLevelGuards,
 * calculatePreparationScore, scoreBands, generateAdaptiveProgram, buildAssessmentInsights.
 */

import { MAX_GOALS, cleanGoals, cleanPlaces, locationFromPlaces, readPrefs, type Place } from "./prefs";

export type Goal = "muscle_gain" | "fat_loss" | "strength" | "calisthenics_skills" | "fitness" | "mobility" | "endurance";
export type Gender = "male" | "female" | "other" | "prefer_not_to_say";
export type DeclaredLevel = "beginner" | "intermediate" | "advanced" | "expert";
export type Experience = "never" | "less_than_6_months" | "six_to_24_months" | "more_than_2_years";
export type Location = "home" | "street_workout" | "gym" | "mixed";
export type Limitation = "none" | "back" | "shoulders" | "knees" | "wrists" | "elbows" | "hips" | "ankles" | "neck" | "cardio" | "other";
export type WorkoutStyle = "guided" | "autonomous" | "challenge_based" | "mixed";
export type Intensity = "low" | "moderate" | "high";
export type Recovery = "poor" | "average" | "good";
export type RealLevel = "true_beginner" | "beginner" | "intermediate" | "advanced" | "expert";

/** Réponses au questionnaire (les nombres restent en texte, comme dans l'app iPhone). */
export type AssessmentValues = {
  /** Jusqu'à 3 objectifs, le principal (premier choisi) en tête. */
  goals: Goal[];
  targetSkillId: string | null;
  gender: Gender;
  age: string;
  heightCm: string;
  weightKg: string;
  level: DeclaredLevel;
  sessionsPerWeek: 2 | 3 | 4 | 5 | 6 | 7;
  preferredSessionMinutes: 20 | 30 | 45 | 60 | 75;
  /** Lieux d'entraînement, autant que voulu. */
  places: Place[];
  equipment: string[];
  limitations: Limitation[];
  /** Gêne décrite librement quand « Autre » est coché (rangée dans les métadonnées du compte, pas dans user_profile). */
  limitationNote: string;
  trainingExperience: Experience;
  pushupsMax: string;
  pullupsMax: string;
  dipsMax: string;
  plankSeconds: string;
  workoutStyle: WorkoutStyle;
  intensityPreference: Intensity;
  recoveryLevel: Recovery;
};

export const DEFAULT_VALUES: AssessmentValues = {
  goals: ["muscle_gain"],
  targetSkillId: null,
  gender: "prefer_not_to_say",
  age: "",
  heightCm: "",
  weightKg: "",
  level: "beginner",
  sessionsPerWeek: 3,
  preferredSessionMinutes: 45,
  places: ["gym"],
  equipment: [],
  limitations: ["none"],
  limitationNote: "",
  trainingExperience: "less_than_6_months",
  pushupsMax: "",
  pullupsMax: "",
  dipsMax: "",
  plankSeconds: "",
  workoutStyle: "guided",
  intensityPreference: "moderate",
  recoveryLevel: "average",
};

// ---------- Libellés (mêmes que l'app iPhone) ----------

export const GOALS: { value: Goal; label: string }[] = [
  { value: "muscle_gain", label: "Prendre du muscle" },
  { value: "fat_loss", label: "Perdre du gras" },
  { value: "strength", label: "Gagner en force" },
  { value: "calisthenics_skills", label: "Maîtriser les figures" },
  { value: "fitness", label: "Me remettre en forme" },
  { value: "mobility", label: "Gagner en mobilité" },
  { value: "endurance", label: "Améliorer mon endurance" },
];

export const FIGURES = [
  { id: "muscle_up", name: "Muscle-up", difficulty: "Difficile", weeks: 12, prereq: "Tractions + dips" },
  { id: "handstand", name: "Handstand", difficulty: "Intermédiaire", weeks: 10, prereq: "Gainage + épaules" },
  { id: "front_lever", name: "Front lever", difficulty: "Difficile", weeks: 14, prereq: "Tractions + gainage" },
  { id: "back_lever", name: "Back lever", difficulty: "Difficile", weeks: 14, prereq: "Épaules + mobilité" },
  { id: "skin_the_cat", name: "Skin the cat", difficulty: "Difficile", weeks: 12, prereq: "Mobilité épaules" },
  { id: "planche", name: "Planche", difficulty: "Très dur", weeks: 18, prereq: "Poignets + épaules" },
  { id: "dragon_flag", name: "Dragon flag", difficulty: "Très dur", weeks: 14, prereq: "Gainage anti-extension" },
  { id: "human_flag", name: "Human flag", difficulty: "Très dur", weeks: 16, prereq: "Gainage + épaules" },
  { id: "l_sit", name: "L-sit", difficulty: "Accessible", weeks: 6, prereq: "Gainage" },
] as const;

export const LEVELS: { value: DeclaredLevel; label: string; hint: string }[] = [
  { value: "beginner", label: "Débutant", hint: "Bases propres" },
  { value: "intermediate", label: "Intermédiaire", hint: "Volume moyen" },
  { value: "advanced", label: "Avancé", hint: "Intensité haute" },
  { value: "expert", label: "Expert", hint: "Compétences et force" },
];

export const GENDERS: { value: Gender; label: string }[] = [
  { value: "male", label: "Homme" },
  { value: "female", label: "Femme" },
  { value: "other", label: "Autre" },
  { value: "prefer_not_to_say", label: "Ne pas dire" },
];

/** Lieux proposés au choix (plusieurs possibles, « Mixte » n'a plus lieu d'être). */
export const PLACES: { value: Place; label: string }[] = [
  { value: "gym", label: "Salle" },
  { value: "street_workout", label: "Street workout" },
  { value: "home", label: "Maison" },
];

export { MAX_GOALS };

/** Matériel hors salle (identifiants de l'app iPhone). Le matériel de salle vient de l'arsenal. */
export const BASIC_EQUIPMENT: { value: string; label: string }[] = [
  { value: "floor_only", label: "Sol uniquement" },
  { value: "pull_up_bar", label: "Barre de traction" },
  { value: "dips_bars", label: "Barres parallèles" },
  { value: "low_bar", label: "Barre basse" },
  { value: "resistance_bands", label: "Élastiques" },
  { value: "rings", label: "Anneaux" },
  { value: "trx", label: "TRX" },
  { value: "weighted_belt", label: "Ceinture de lest" },
  { value: "dumbbells", label: "Haltères" },
  { value: "kettlebell", label: "Kettlebell" },
  { value: "bench", label: "Banc" },
  { value: "jump_rope", label: "Corde à sauter" },
];

export const LIMITATIONS: { value: Limitation; label: string }[] = [
  { value: "none", label: "Aucune" },
  { value: "back", label: "Dos" },
  { value: "shoulders", label: "Épaules" },
  { value: "knees", label: "Genoux" },
  { value: "wrists", label: "Poignets" },
  { value: "elbows", label: "Coudes" },
  { value: "hips", label: "Hanches" },
  { value: "ankles", label: "Chevilles" },
  { value: "neck", label: "Nuque" },
  { value: "cardio", label: "Cardio, souffle" },
  { value: "other", label: "Autre" },
];

export const EXPERIENCES: { value: Experience; label: string }[] = [
  { value: "never", label: "Jamais" },
  { value: "less_than_6_months", label: "Moins de 6 mois" },
  { value: "six_to_24_months", label: "6 à 24 mois" },
  { value: "more_than_2_years", label: "Plus de 2 ans" },
];

export const STYLES: { value: WorkoutStyle; label: string }[] = [
  { value: "guided", label: "Guidé étape par étape" },
  { value: "autonomous", label: "Autonome" },
  { value: "challenge_based", label: "Défis" },
  { value: "mixed", label: "Mixte" },
];

export const INTENSITIES: { value: Intensity; label: string }[] = [
  { value: "low", label: "Faible" },
  { value: "moderate", label: "Modérée" },
  { value: "high", label: "Haute" },
];

export const RECOVERIES: { value: Recovery; label: string }[] = [
  { value: "poor", label: "Mauvaise" },
  { value: "average", label: "Moyenne" },
  { value: "good", label: "Bonne" },
];

// ---------- Profil normalisé ----------

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const clampInt = (n: number, min: number, max: number) => clamp(Math.round(n), min, max);

const num = (raw: string, min = -Infinity, max = Infinity) => {
  const c = `${raw ?? ""}`.trim().replace(",", ".");
  if (!c) return null;
  const n = Number(c);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
const nonNeg = (raw: string) => Math.max(0, Math.trunc(num(raw, 0, 10000) ?? 0));

export type CoachProfile = ReturnType<typeof toProfile>;

export function toProfile(v: AssessmentValues) {
  const limitations = v.limitations ?? [];
  const eq = v.equipment ?? [];
  return {
    ...v,
    age: num(v.age, 10, 110),
    heightCm: num(v.heightCm, 100, 230),
    weightKg: num(v.weightKg, 30, 300),
    perf: {
      push: nonNeg(v.pushupsMax),
      pull: nonNeg(v.pullupsMax),
      dips: nonNeg(v.dipsMax),
      plank: clampInt(nonNeg(v.plankSeconds), 0, 3600),
    },
    pain: limitations.some((x) => x !== "none"),
    hasPullupBar: eq.includes("pull_up_bar"),
  };
}

// ---------- Niveau réel (calculateRealLevel + garde-fous) ----------

const bracket = (value: number, b: [number, number][]) => b.reduce((best, [min, s]) => (value >= min ? Math.max(best, s) : best), 0);

function onboardingBoost(p: CoachProfile, sessions: number) {
  if (sessions >= 14) return 0;
  const phase = Math.max(0, 1 - sessions / 14);
  if (phase < 0.12) return 0;
  let b = 0;
  if (p.trainingExperience === "six_to_24_months") b += 5;
  if (p.trainingExperience === "more_than_2_years") b += 7;
  if (p.level === "intermediate") b += 7;
  if (p.level === "advanced" || p.level === "expert") b += 9;
  if (p.perf.push >= 10) b += 6;
  if (p.perf.push >= 20) b += 3;
  if (p.perf.pull >= 1) b += 3;
  if (p.perf.dips >= 3) b += 2;
  const eq = p.equipment;
  const e =
    (eq.includes("pull_up_bar") ? 1 : 0) +
    (eq.includes("gym_access") ? 2 : 0) +
    (eq.includes("gym_machines") ? 1 : 0) +
    (eq.includes("kettlebell") || eq.includes("kettlebells") ? 1 : 0) +
    (eq.includes("dumbbells") ? 1 : 0) +
    (eq.includes("trx") ? 1 : 0) +
    (eq.includes("resistance_bands") ? 1 : 0);
  if (e >= 4) b += 5;
  else if (e >= 2) b += 3;
  if (p.sessionsPerWeek >= 4) b += 2;
  if (p.sessionsPerWeek >= 5) b += 1;
  if (!p.pain) b += 2;
  return Math.round(Math.min(22, b) * phase);
}

const toRealLevel = (s: number): RealLevel =>
  s < 10 ? "true_beginner" : s < 30 ? "beginner" : s < 54 ? "intermediate" : s < 75 ? "advanced" : "expert";

export function realLevel(p: CoachProfile, completedSessions = 0) {
  const perf = clamp(
    Math.round(
      bracket(p.perf.push, [[0, 0], [3, 6], [8, 12], [15, 18], [30, 24], [45, 28]]) * 0.9 +
        bracket(p.perf.pull, [[0, 0], [1, 8], [4, 14], [8, 20], [12, 24], [18, 28]]) * 1.15 +
        bracket(p.perf.dips, [[0, 0], [1, 6], [5, 12], [10, 18], [20, 24], [30, 28]]) * 0.9 +
        bracket(p.perf.plank, [[0, 0], [20, 6], [45, 12], [90, 18], [150, 22], [240, 26]]) * 0.85,
    ),
    0,
    40,
  );
  const exp = { never: 0, less_than_6_months: 12, six_to_24_months: 26, more_than_2_years: 30 }[p.trainingExperience] ?? 0;
  const declared = { beginner: 0, intermediate: 6, advanced: 12, expert: 18 }[p.level] ?? 0;
  const age = p.age ?? 0;
  const penalties =
    ({ poor: 14, average: 2, good: 0 }[p.recoveryLevel] ?? 2) +
    (age >= 55 ? 10 : age >= 45 ? 6 : age >= 35 ? 3 : 0) +
    (p.pain ? 5 : 0);
  let score = perf + exp + declared - penalties;

  const lowPerf = p.perf.push <= 5 && p.perf.pull <= 0 && p.perf.dips <= 0 && p.perf.plank <= 30;
  const deconditioned = p.trainingExperience === "never" || p.trainingExperience === "less_than_6_months";
  const safety = lowPerf && deconditioned && (p.recoveryLevel === "poor" || (p.age !== null && p.age >= 45));
  if (safety) score = Math.min(score, 16);
  else score += onboardingBoost(p, completedSessions);

  score = clamp(Math.round(score), 0, 100);
  let level = toRealLevel(score);
  if (!safety) {
    const experienced = p.trainingExperience === "six_to_24_months" || p.trainingExperience === "more_than_2_years";
    const declaredOk = p.level !== "beginner";
    if (experienced && declaredOk && p.perf.push >= 10) {
      if (level === "true_beginner") {
        level = "beginner";
        score = Math.max(score, 30);
      } else if (level === "beginner" && score >= 32) {
        level = "intermediate";
        score = Math.max(score, 48);
      }
    }
  }
  return { score, level };
}

// ---------- Indice de préparation physique (calculatePreparationScore) ----------

export const BANDS = [
  { min: 0, max: 25, label: "Très débutant ou reprise" },
  { min: 25, max: 45, label: "Débutant" },
  { min: 45, max: 60, label: "Débutant actif" },
  { min: 60, max: 72, label: "Intermédiaire" },
  { min: 72, max: 82, label: "Intermédiaire avancé" },
  { min: 82, max: 92, label: "Avancé" },
  { min: 92, max: 101, label: "Élite" },
];
export const bandOf = (score: number) => BANDS.find((b) => score >= b.min && score < b.max) ?? BANDS[0];

export function preparationScore(v: AssessmentValues, p: CoachProfile) {
  const perf = clampInt(
    clamp(p.perf.push / 45, 0, 1) * 22 + clamp(p.perf.pull / 20, 0, 1) * 18 + clamp(p.perf.dips / 30, 0, 1) * 10 + clamp(p.perf.plank / 240, 0, 1) * 5,
    0,
    55,
  );
  const exp = { never: 0, less_than_6_months: 6, six_to_24_months: 14, more_than_2_years: 20 }[p.trainingExperience] ?? 0;
  const freq = p.sessionsPerWeek <= 2 ? 0 : p.sessionsPerWeek === 3 ? 3 : p.sessionsPerWeek === 4 ? 6 : p.sessionsPerWeek === 5 ? 7 : 8;
  const declared = { beginner: 0, intermediate: 4, advanced: 7, expert: 9 }[v.level] ?? 0;
  const rec = { good: 3, average: 0, poor: -8 }[p.recoveryLevel] ?? 0;
  const inten = p.intensityPreference === "moderate" ? 1 : 0;
  const a = p.age;
  const age = a == null ? 0 : a >= 65 ? -6 : a >= 55 ? -4 : a >= 45 ? -2 : 0;
  let score = 16 + perf + exp + freq + declared + rec + inten + age;

  const zones = v.limitations.filter((x) => x !== "none").length;
  if (p.pain) score -= 8 + Math.min(18, zones * 6);
  if (p.sessionsPerWeek >= 5 && (p.trainingExperience === "never" || p.trainingExperience === "less_than_6_months")) score -= 4;
  score = clampInt(score, 0, 100);

  const caps: number[] = [];
  const hasPerf = [v.pushupsMax, v.pullupsMax, v.dipsMax, v.plankSeconds].some((x) => x.trim());
  if (!hasPerf) caps.push(60);
  else if (!v.age.trim() || !v.weightKg.trim() || !v.heightCm.trim()) caps.push(72);
  const advancedPerf = p.perf.push >= 30 || p.perf.pull >= 10 || p.perf.dips >= 15;
  if (!advancedPerf) caps.push(80);
  if (p.recoveryLevel !== "good" && !(advancedPerf && !p.pain && p.perf.push >= 30)) caps.push(78);
  const push = p.perf.push;
  const pushCap = push <= 0 ? 55 : push <= 5 ? 60 : push <= 10 ? 72 : push <= 15 ? 78 : push <= 25 ? 85 : null;
  if (pushCap != null) caps.push(pushCap);
  const elite = p.perf.push >= 30 && p.perf.pull >= 10 && p.perf.dips >= 15 && p.trainingExperience === "more_than_2_years" && p.recoveryLevel === "good" && !p.pain;
  if (!elite) caps.push(89);
  if (p.pain) caps.push(p.recoveryLevel === "good" ? 60 : 55);
  if (caps.length) score = Math.min(score, ...caps);
  return score;
}

// ---------- Plan adapté (generateAdaptiveProgram) ----------

export function adaptivePlan(p: CoachProfile, level: RealLevel) {
  const reasons: string[] = [];
  let frequency: number = p.sessionsPerWeek;
  const trueBeginner = level === "true_beginner";
  if (trueBeginner && frequency > 3) {
    frequency = 3;
    reasons.push("Fréquence ramenée à 3 séances pour construire une base sans fatigue excessive.");
  }
  if (p.recoveryLevel === "poor" && frequency > 3) {
    frequency = 3;
    reasons.push("Récupération faible : 3 séances par semaine.");
  }
  if (p.pain && frequency > 4) {
    frequency = 4;
    reasons.push("Douleurs signalées : fréquence modérée pour protéger la récupération.");
  }
  if (p.age !== null && p.age >= 55 && frequency > 3) {
    frequency = 3;
    reasons.push("Après 55 ans, 3 séances pour bien récupérer.");
  }
  let intensity: Intensity =
    p.recoveryLevel === "poor" || p.intensityPreference === "low"
      ? "low"
      : p.intensityPreference === "high" && p.recoveryLevel === "good"
        ? "high"
        : "moderate";
  if (trueBeginner) intensity = "low";
  else if (intensity === "high") {
    intensity = "moderate";
    reasons.push("Intensité plafonnée à modérée au départ, par sécurité.");
  }
  const levelLine = {
    true_beginner: "On démarre simple et propre, pour construire une base solide.",
    beginner: "On progresse séance après séance, sans brûler les étapes.",
    intermediate: "On structure la semaine pour progresser plus vite, sans casser la récupération.",
    advanced: "On monte en exigence : volume utile, variantes plus dures, repos maîtrisés.",
    expert: "On vise la performance et la maîtrise : densité, technique et progressions.",
  }[level];
  const message = [levelLine, p.pain ? "Je protège tes articulations avec des variantes sûres." : ""].filter(Boolean).join(" ");
  return { frequency: clamp(frequency, 2, 7), intensity, reasons, message };
}

// ---------- Résultat affiché (buildAssessmentInsights) ----------

export type Assessment = ReturnType<typeof assess>;

const LEVEL_LABEL: Record<RealLevel, string> = {
  true_beginner: "Débutant en progression",
  beginner: "Débutant",
  intermediate: "Intermédiaire",
  advanced: "Intermédiaire avancé",
  expert: "Athlète avancé",
};

const GOAL_LABEL: Record<Goal, string> = {
  muscle_gain: "Prise de muscle",
  fat_loss: "Perte de masse grasse",
  strength: "Force",
  calisthenics_skills: "Figures",
  endurance: "Endurance",
  mobility: "Mobilité",
  fitness: "Remise en forme",
};

export function assess(v: AssessmentValues, completedSessions = 0) {
  const p = toProfile(v);
  const rl = realLevel(p, completedSessions);
  const plan = adaptivePlan(p, rl.level);
  const score = preparationScore(v, p);

  const insights: string[] = [];
  if (rl.level === "true_beginner" || rl.level === "beginner")
    insights.push("Ta récupération et ton endurance passent en premier, pour construire une base solide sans surcharge.");
  else if (rl.level === "advanced" || rl.level === "expert")
    insights.push("Tu as une bonne base de force : le programme mise sur la surcharge progressive.");
  else insights.push("Le programme est calibré pour progresser régulièrement, sans sacrifier la technique ni la récupération.");
  if (p.recoveryLevel === "poor") insights.push("Ta récupération est prise en compte : volume et intensité sont ajustés.");
  if (p.pain) insights.push("Tes zones sensibles sont protégées : les exercices à risque sont écartés.");
  const has = (g: Goal) => v.goals.includes(g);
  if (has("fat_loss")) insights.push("La dépense augmente progressivement, sans entamer ta récupération.");
  if (has("strength")) insights.push("Priorité aux mouvements composés et à la progression des charges.");
  if (has("calisthenics_skills")) insights.push("Progressions de figures adaptées : la technique d'abord, l'intensité ensuite.");
  if (v.places.length > 1) insights.push("Tes séances se font avec le matériel de tous tes lieux d'entraînement.");

  const figure = FIGURES.find((f) => f.id === v.targetSkillId);
  const projection = [
    rl.level === "advanced" || rl.level === "expert"
      ? { title: "+1 à +3 tractions", detail: "Progression estimée si tu restes régulier." }
      : { title: "Technique plus propre", detail: "Meilleur contrôle et répétitions plus constantes." },
    has("fat_loss")
      ? { title: "+10 à 20 % de dépense", detail: "La densité des séances augmente sans à-coup." }
      : figure
        ? { title: `${figure.name} en vue`, detail: `Environ ${figure.weeks} semaines avec les prérequis : ${figure.prereq.toLowerCase()}.` }
        : { title: "Volume mieux toléré", detail: "Une récupération plus stable au fil des semaines." },
    { title: "Routine ancrée", detail: `${plan.frequency} séances par semaine, sur un rythme tenable.` },
  ];

  return {
    score,
    band: bandOf(score).label,
    realLevel: rl.level,
    realLevelScore: rl.score,
    levelLabel: LEVEL_LABEL[rl.level],
    goalLabel: v.goals.map((g) => GOAL_LABEL[g]).join(" + ") || GOAL_LABEL.fitness,
    difficultyLabel: plan.intensity === "low" ? "Allégé" : "Équilibré",
    frequency: plan.frequency,
    intensity: plan.intensity,
    minutes: v.preferredSessionMinutes,
    limitations: v.limitations.filter((x) => x !== "none"),
    reasons: plan.reasons,
    coachMessage: plan.message,
    insights: insights.slice(0, 4),
    projection,
  };
}

/** Champs user_profile, au même format que l'app iPhone. */
export function toProfileRow(userId: string, v: AssessmentValues) {
  const n = (s: string) => {
    const x = Math.round(Number(s.replace(",", ".")));
    return Number.isFinite(x) && x > 0 ? x : null;
  };
  return {
    user_id: userId,
    gender: v.gender,
    age: n(v.age),
    height_cm: n(v.heightCm),
    weight_kg: n(v.weightKg),
    goal: v.goals[0] ?? "fitness",
    level: v.level,
    sessions_per_week: v.sessionsPerWeek,
    session_duration: v.preferredSessionMinutes,
    training_location: locationFromPlaces(v.places),
    equipment: v.equipment,
    limitations: v.limitations.length ? v.limitations : ["none"],
    training_experience: v.trainingExperience,
    max_pushups: n(v.pushupsMax),
    max_pullups: n(v.pullupsMax),
    max_dips: n(v.dipsMax),
    plank_seconds: n(v.plankSeconds),
    workout_style: v.workoutStyle,
    intensity_preference: v.intensityPreference,
    recovery_level: v.recoveryLevel,
    updated_at: new Date().toISOString(),
  };
}

/** Listes complètes à ranger dans user_metadata.avenx_prefs (voir lib/coach/prefs.ts). */
export function toPrefs(v: AssessmentValues) {
  return { goals: cleanGoals(v.goals), places: cleanPlaces(v.places) };
}

/**
 * Relit un user_profile (web ou iPhone) pour préremplir le questionnaire.
 * prefsRaw : user_metadata.avenx_prefs (plusieurs objectifs et lieux), facultatif.
 */
export function fromProfileRow(r: Record<string, unknown> | null, fallback: Partial<AssessmentValues> = {}, prefsRaw?: unknown): AssessmentValues {
  const v: AssessmentValues = { ...DEFAULT_VALUES, ...fallback };
  if (!r) return v;
  const prefs = readPrefs(r, prefsRaw);
  const s = (x: unknown) => (x === null || x === undefined ? "" : String(x));
  const pick = <T extends string>(x: unknown, list: readonly { value: T }[], d: T) => (list.some((o) => o.value === x) ? (x as T) : d);
  const nIn = <T extends number>(x: unknown, list: readonly T[], d: T) => (list.includes(Number(x) as T) ? (Number(x) as T) : d);
  return {
    ...v,
    goals: prefs.goals.length ? (prefs.goals.slice(0, MAX_GOALS) as Goal[]) : v.goals,
    gender: pick(r.gender, GENDERS, v.gender),
    age: s(r.age),
    heightCm: s(r.height_cm),
    weightKg: s(r.weight_kg),
    level: pick(r.level, LEVELS, v.level),
    sessionsPerWeek: nIn(r.sessions_per_week, [2, 3, 4, 5, 6, 7] as const, v.sessionsPerWeek),
    preferredSessionMinutes: nIn(r.session_duration, [20, 30, 45, 60, 75] as const, v.preferredSessionMinutes),
    places: prefs.places.length ? prefs.places : v.places,
    equipment: Array.isArray(r.equipment) ? (r.equipment as string[]) : v.equipment,
    limitations: Array.isArray(r.limitations) && r.limitations.length ? (r.limitations as Limitation[]) : v.limitations,
    trainingExperience: pick(r.training_experience, EXPERIENCES, v.trainingExperience),
    pushupsMax: s(r.max_pushups),
    pullupsMax: s(r.max_pullups),
    dipsMax: s(r.max_dips),
    plankSeconds: s(r.plank_seconds),
    workoutStyle: pick(r.workout_style, STYLES, v.workoutStyle),
    intensityPreference: pick(r.intensity_preference, INTENSITIES, v.intensityPreference),
    recoveryLevel: pick(r.recovery_level, RECOVERIES, v.recoveryLevel),
  };
}
