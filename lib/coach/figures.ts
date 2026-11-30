/**
 * Figures street workout (human flag, handstand, muscle-up, levers, planche), reprises de l'app iPhone :
 * catalogue, étapes et progression déduite du score de préparation du bilan.
 */
export type AvenxFigureId =
  | "human_flag"
  | "handstand"
  | "muscle_up"
  | "front_lever"
  | "back_lever"
  | "planche";

export type AvenxFigureDifficulty = 1 | 2 | 3 | 4 | 5;

export type FigureUnlockCondition =
  | { type: "min_score"; score: number }
  | { type: "complete_step"; stepIndex: number };

export type FigureStep = {
  readonly title: string;
  readonly description: string;
  readonly exerciseIds: readonly string[];
  /** 0..100 */
  readonly requiredScore: number;
  readonly unlockCondition: FigureUnlockCondition;
};

export type AvenxFigure = {
  readonly id: AvenxFigureId;
  readonly name: string;
  readonly difficulty: AvenxFigureDifficulty;
  readonly estimatedWeeks: number;
  readonly xpReward: number;
  readonly steps: readonly FigureStep[];
};

export type FiguresDetectedLevel = "beginner" | "intermediate" | "advanced";

export type FiguresProgressInput = {
  /** 0..100 */
  readonly detectedScore: number;
  readonly detectedLevel: FiguresDetectedLevel;
};

export type FigureStepProgress = {
  readonly stepIndex: number;
  readonly unlocked: boolean;
  readonly completed: boolean;
};

export type FigureProgress = {
  readonly figureId: AvenxFigureId;
  readonly unlockedSteps: number;
  readonly completedSteps: number;
  /** 0..100 */
  readonly progressPct: number;
  readonly estimatedWeeksRemaining: number;
  readonly stepProgress: readonly FigureStepProgress[];
};


const ex = (...ids: string[]) => ids;

export const AVENX_FIGURES: readonly AvenxFigure[] = [
  {
    id: "human_flag",
    name: "Human Flag",
    difficulty: 5,
    estimatedWeeks: 16,
    xpReward: 420,
    steps: [
      {
        title: "Side plank",
        description: "Gainage latéral solide, 30–45s contrôlés.",
        exerciseIds: ex("plank_side"),
        requiredScore: 20,
        unlockCondition: { type: "min_score", score: 0 },
      },
      {
        title: "Vertical hold",
        description: "Tenue verticale contre support, alignement propre.",
        exerciseIds: ex("vertical_hold"),
        requiredScore: 35,
        unlockCondition: { type: "complete_step", stepIndex: 0 },
      },
      {
        title: "Tuck hold",
        description: "Tenue tuck, montée contrôlée sans douleur.",
        exerciseIds: ex("tuck_hold"),
        requiredScore: 50,
        unlockCondition: { type: "complete_step", stepIndex: 1 },
      },
      {
        title: "Negatives",
        description: "Descente lente, contrôle scapulaire.",
        exerciseIds: ex("human_flag_negative"),
        requiredScore: 70,
        unlockCondition: { type: "complete_step", stepIndex: 2 },
      },
      {
        title: "Human Flag",
        description: "Tenue complète, 3–5s propre puis progression.",
        exerciseIds: ex("human_flag"),
        requiredScore: 85,
        unlockCondition: { type: "complete_step", stepIndex: 3 },
      },
    ],
  },
  {
    id: "handstand",
    name: "Handstand",
    difficulty: 3,
    estimatedWeeks: 10,
    xpReward: 260,
    steps: [
      {
        title: "Hollow hold",
        description: "Base gainage : hollow 25–40s.",
        exerciseIds: ex("hollow_hold"),
        requiredScore: 15,
        unlockCondition: { type: "min_score", score: 0 },
      },
      {
        title: "Wall handstand",
        description: "Tenue au mur, épaules actives.",
        exerciseIds: ex("handstand_wall_hold"),
        requiredScore: 35,
        unlockCondition: { type: "complete_step", stepIndex: 0 },
      },
      {
        title: "Toe pulls",
        description: "Décoller un pied, contrôle du bassin.",
        exerciseIds: ex("handstand_toe_pulls"),
        requiredScore: 50,
        unlockCondition: { type: "complete_step", stepIndex: 1 },
      },
      {
        title: "Freestanding attempts",
        description: "Essais libres, courts et fréquents.",
        exerciseIds: ex("handstand_freestanding_attempts"),
        requiredScore: 70,
        unlockCondition: { type: "complete_step", stepIndex: 2 },
      },
      {
        title: "Handstand",
        description: "Tenue libre stable 5–10s.",
        exerciseIds: ex("handstand"),
        requiredScore: 80,
        unlockCondition: { type: "complete_step", stepIndex: 3 },
      },
    ],
  },
  {
    id: "muscle_up",
    name: "Muscle-Up",
    difficulty: 4,
    estimatedWeeks: 12,
    xpReward: 320,
    steps: [
      {
        title: "Pull-ups",
        description: "Tirages stricts, amplitude complète.",
        exerciseIds: ex("pull_up_pronation"),
        requiredScore: 25,
        unlockCondition: { type: "min_score", score: 0 },
      },
      {
        title: "Chest-to-bar",
        description: "Tirer haut, explosif mais propre.",
        exerciseIds: ex("chest_to_bar"),
        requiredScore: 45,
        unlockCondition: { type: "complete_step", stepIndex: 0 },
      },
      {
        title: "Transition",
        description: "Travail transition sur barre basse / élastique.",
        exerciseIds: ex("muscle_up_transition"),
        requiredScore: 60,
        unlockCondition: { type: "complete_step", stepIndex: 1 },
      },
      {
        title: "Negatives",
        description: "Descente contrôlée depuis le haut.",
        exerciseIds: ex("muscle_up_negative"),
        requiredScore: 75,
        unlockCondition: { type: "complete_step", stepIndex: 2 },
      },
      {
        title: "Muscle-Up",
        description: "Rep complète, sans kip excessif.",
        exerciseIds: ex("muscle_up"),
        requiredScore: 85,
        unlockCondition: { type: "complete_step", stepIndex: 3 },
      },
    ],
  },
  {
    id: "front_lever",
    name: "Front Lever",
    difficulty: 4,
    estimatedWeeks: 14,
    xpReward: 340,
    steps: [
      {
        title: "Scap pulls",
        description: "Dépression scapulaire, contrôle.",
        exerciseIds: ex("scap_pull"),
        requiredScore: 20,
        unlockCondition: { type: "min_score", score: 0 },
      },
      {
        title: "Tuck front lever",
        description: "Tenue tuck 8–12s.",
        exerciseIds: ex("tuck_front_lever"),
        requiredScore: 45,
        unlockCondition: { type: "complete_step", stepIndex: 0 },
      },
      {
        title: "Advanced tuck",
        description: "Allonger progressivement, garder la ligne.",
        exerciseIds: ex("advanced_tuck_front_lever"),
        requiredScore: 60,
        unlockCondition: { type: "complete_step", stepIndex: 1 },
      },
      {
        title: "Negatives",
        description: "Descente lente, pas d’épaules qui s’ouvrent.",
        exerciseIds: ex("front_lever_negative"),
        requiredScore: 75,
        unlockCondition: { type: "complete_step", stepIndex: 2 },
      },
      {
        title: "Front Lever",
        description: "Tenue complète, 3–5s propre.",
        exerciseIds: ex("front_lever"),
        requiredScore: 85,
        unlockCondition: { type: "complete_step", stepIndex: 3 },
      },
    ],
  },
  {
    id: "back_lever",
    name: "Back Lever",
    difficulty: 4,
    estimatedWeeks: 14,
    xpReward: 340,
    steps: [
      {
        title: "German hang",
        description: "Mobilité épaules + contrôle.",
        exerciseIds: ex("german_hang"),
        requiredScore: 20,
        unlockCondition: { type: "min_score", score: 0 },
      },
      {
        title: "Tuck back lever",
        description: "Tenue tuck 8–12s, épaules stables.",
        exerciseIds: ex("tuck_back_lever"),
        requiredScore: 45,
        unlockCondition: { type: "complete_step", stepIndex: 0 },
      },
      {
        title: "Advanced tuck",
        description: "Allonger, garder la tension.",
        exerciseIds: ex("advanced_tuck_back_lever"),
        requiredScore: 60,
        unlockCondition: { type: "complete_step", stepIndex: 1 },
      },
      {
        title: "Negatives",
        description: "Descente contrôlée, tempo lent.",
        exerciseIds: ex("back_lever_negative"),
        requiredScore: 75,
        unlockCondition: { type: "complete_step", stepIndex: 2 },
      },
      {
        title: "Back Lever",
        description: "Tenue complète, 3–5s propre.",
        exerciseIds: ex("back_lever"),
        requiredScore: 85,
        unlockCondition: { type: "complete_step", stepIndex: 3 },
      },
    ],
  },
  {
    id: "planche",
    name: "Planche",
    difficulty: 5,
    estimatedWeeks: 18,
    xpReward: 460,
    steps: [
      {
        title: "Planche lean",
        description: "Lean progressif, épaules en avant.",
        exerciseIds: ex("planche_lean"),
        requiredScore: 25,
        unlockCondition: { type: "min_score", score: 0 },
      },
      {
        title: "Tuck planche",
        description: "Tenue tuck 6–10s.",
        exerciseIds: ex("tuck_planche"),
        requiredScore: 50,
        unlockCondition: { type: "complete_step", stepIndex: 0 },
      },
      {
        title: "Advanced tuck",
        description: "Allonger lentement, forme stricte.",
        exerciseIds: ex("advanced_tuck_planche"),
        requiredScore: 65,
        unlockCondition: { type: "complete_step", stepIndex: 1 },
      },
      {
        title: "Negatives",
        description: "Descente contrôlée, pas de casse poignets.",
        exerciseIds: ex("planche_negative"),
        requiredScore: 78,
        unlockCondition: { type: "complete_step", stepIndex: 2 },
      },
      {
        title: "Planche",
        description: "Tenue complète, 2–4s propre.",
        exerciseIds: ex("planche"),
        requiredScore: 88,
        unlockCondition: { type: "complete_step", stepIndex: 3 },
      },
    ],
  },
] as const;



function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function canUnlockStep(params: {
  figure: AvenxFigure;
  stepIndex: number;
  completedSteps: boolean[];
  score: number;
}): boolean {
  const step = params.figure.steps[params.stepIndex];
  if (!step) return false;
  const cond = step.unlockCondition;
  if (cond.type === "min_score") return params.score >= cond.score;
  return params.completedSteps[cond.stepIndex] === true;
}

export function computeFigureProgress(figure: AvenxFigure, input: FiguresProgressInput): FigureProgress {
  const score = clamp(Math.round(input.detectedScore), 0, 100);

  // V1 local-first: completion inferred from score threshold.
  const completedSteps = figure.steps.map((s) => score >= s.requiredScore);

  const stepProgress = figure.steps.map((_, idx) => {
    const unlocked = canUnlockStep({ figure, stepIndex: idx, completedSteps, score });
    const completed = completedSteps[idx] && unlocked;
    return { stepIndex: idx, unlocked, completed };
  });

  const completedCount = stepProgress.filter((s) => s.completed).length;
  const unlockedCount = stepProgress.filter((s) => s.unlocked).length;
  const progressPct = figure.steps.length ? Math.round((completedCount / figure.steps.length) * 100) : 0;

  const remainingSteps = Math.max(0, figure.steps.length - completedCount);
  const estWeeksRemaining = Math.max(0, Math.round((remainingSteps / figure.steps.length) * figure.estimatedWeeks));

  return {
    figureId: figure.id,
    unlockedSteps: unlockedCount,
    completedSteps: completedCount,
    progressPct: clamp(progressPct, 0, 100),
    estimatedWeeksRemaining: estWeeksRemaining,
    stepProgress,
  };
}

