import { EQUIPMENT_BY_ID } from "./equipment";
import { EXERCISE_BY_ID, optionsFor, type Exercise, type Slot } from "./exercises";

/**
 * Générateur de programme de salle, déterministe et sans IA externe.
 * Il écrit le même format que l'app native dans ai_weekly_programs.program_json
 * (sessions → warmup / mainBlock / cooldown), avec en plus le nom de chaque exercice.
 */

export type ProgramItem = {
  exerciseId: string;
  name: string;
  slot?: Slot;
  sets: number;
  reps: string;
  restSeconds: number;
  notes?: string;
  /** Tempo conseillé « descente-pause-montée » en secondes, ex. 3-1-1 (facultatif). */
  tempo?: string;
  /** Charge prévue (séance perso). */
  kg?: number | null;
  /** Superset : exercices consécutifs de même étiquette (« A », « B »…) enchaînés sans repos. */
  superset?: string;
};

export type ProgramSession = {
  sessionId: string;
  dayLabel: string;
  focus: string;
  warmup: ProgramItem[];
  mainBlock: ProgramItem[];
  cooldown: ProgramItem[];
  coachMessage: string;
  estimatedMinutes: number;
  figureBlock: null;
};

/** Résultat du bilan de forme, appliqué au programme. */
export type CoachInput = {
  realLevel: string;
  score: number;
  frequency: number;
  intensity: "low" | "moderate" | "high";
  minutes: number;
  limitations: string[];
  message: string;
  /** Exercices retirés à cause d'une gêne décrite librement (« Autre » dans le bilan). */
  exclude?: string[];
  /** Condition médicale sérieuse signalée : programme allégé. */
  medical?: boolean;
  /** Conseil propre à la gêne décrite (affiché, pas enregistré dans le programme). */
  advice?: string;
};

export type WeeklyProgram = {
  source: "web";
  weekNumber: number;
  generatedAt: string;
  /** Objectif principal (lu par l'app iPhone). */
  goal: string;
  /** Tous les objectifs choisis, le principal en premier (web). */
  goals?: string[];
  level: string;
  equipment: string[];
  weeklyProgressionNote: string;
  sessions: ProgramSession[];
  coach?: { realLevel: string; score: number; intensity: string; limitations: string[]; exclude?: string[]; medical?: boolean };
};

type Template = { focus: string; slots: Slot[]; message: string };

const T: Record<string, Template> = {
  fullA: { focus: "Full body A", slots: ["quad", "chest", "back_h", "shoulder", "ham_iso", "core"], message: "Séance complète : priorité aux gros mouvements en début de séance, quand tu es frais." },
  fullB: { focus: "Full body B", slots: ["hinge", "back_v", "chest", "quad_iso", "lateral", "core"], message: "Garde 1 à 2 répétitions en réserve sur chaque série : la régularité fait la progression." },
  fullC: { focus: "Full body C", slots: ["quad", "back_v", "shoulder", "glute", "biceps", "triceps"], message: "Note tes charges : la semaine prochaine, vise une répétition ou un cran de plus." },
  push: { focus: "Push · Pecs, épaules, triceps", slots: ["chest", "shoulder", "chest_iso", "lateral", "triceps", "core"], message: "Contrôle la descente sur chaque répétition, 2 à 3 secondes." },
  pull: { focus: "Pull · Dos, biceps", slots: ["back_v", "back_h", "back_h", "rear_delt", "biceps", "core"], message: "Tire avec les coudes et serre les omoplates en fin de mouvement." },
  legs: { focus: "Legs · Jambes et fessiers", slots: ["quad", "hinge", "quad_iso", "ham_iso", "glute", "calves"], message: "La séance la plus dure de la semaine : échauffe-toi bien sur le premier exercice." },
  upper: { focus: "Haut du corps", slots: ["chest", "back_h", "shoulder", "back_v", "triceps", "biceps"], message: "Alterne poussée et tirage pour garder des épaules équilibrées." },
  lower: { focus: "Bas du corps", slots: ["quad", "hinge", "quad_iso", "ham_iso", "calves", "core"], message: "Pleine amplitude avant la charge : descends le plus bas possible sans arrondir le dos." },
};

const SPLITS: Record<number, string[]> = {
  1: ["fullA"],
  2: ["fullA", "fullB"],
  3: ["fullA", "fullB", "fullC"],
  4: ["upper", "lower", "upper", "lower"],
  5: ["push", "pull", "legs", "upper", "lower"],
  6: ["push", "pull", "legs", "push", "pull", "legs"],
};

const DAYS: Record<number, string[]> = {
  1: ["Mercredi"],
  2: ["Lundi", "Jeudi"],
  3: ["Lundi", "Mercredi", "Vendredi"],
  4: ["Lundi", "Mardi", "Jeudi", "Vendredi"],
  5: ["Lundi", "Mardi", "Mercredi", "Vendredi", "Samedi"],
  6: ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"],
};

type Dose = { sets: number; heavyReps: string; reps: string; heavyRest: number; rest: number; note: string };

const DOSE: Record<string, Dose> = {
  strength: { sets: 4, heavyReps: "5", reps: "8", heavyRest: 150, rest: 90, note: "Force : charges lourdes, repos complets, technique parfaite." },
  fat_loss: { sets: 3, heavyReps: "12", reps: "15", heavyRest: 60, rest: 45, note: "Perte de gras : repos courts et 10 minutes de cardio en fin de séance." },
  endurance: { sets: 3, heavyReps: "12", reps: "15", heavyRest: 60, rest: 45, note: "Endurance : enchaîne, garde un rythme constant." },
  muscle_gain: { sets: 4, heavyReps: "8", reps: "12", heavyRest: 120, rest: 75, note: "Prise de muscle : 8 à 12 répétitions, proche de l'échec sur la dernière série." },
  default: { sets: 3, heavyReps: "10", reps: "12", heavyRest: 90, rest: 60, note: "Remise en forme : volume modéré, on installe l'habitude." },
};

/** Ce qu'apporte un objectif secondaire, en une phrase. */
const EXTRA_NOTE: Record<string, string> = {
  fat_loss: "En plus : 10 minutes de cardio en fin de séance quand tu as une machine.",
  endurance: "En plus : un finisher cardio pour travailler ton souffle.",
  mobility: "En plus : un retour au calme allongé pour gagner en mobilité.",
  strength: "En plus : sur le premier exercice, vise une charge un peu plus lourde.",
  muscle_gain: "En plus : soigne la dernière série, proche de l'échec.",
  calisthenics_skills: "En plus : travaille ta figure 10 minutes en début de séance.",
  fitness: "En plus : garde de la marge, la régularité prime.",
};

function dose(goal: string, level: string, ex: Exercise): Omit<ProgramItem, "exerciseId" | "name" | "slot"> {
  const d = DOSE[goal] ?? DOSE.default;
  const beginner = !level || level === "beginner";
  const sets = Math.max(2, d.sets - (beginner ? 1 : 0));
  if (ex.hold) return { sets: 3, reps: beginner ? "30s" : "45s", restSeconds: 45 };
  const noLoad = ex.needs.length === 0 || ex.needs.every((n) => EQUIPMENT_BY_ID.get(n)?.cat === "corps" || n === "flat_bench");
  // Au poids du corps, on ne peut pas jouer sur la charge : on joue sur les répétitions.
  const bodyReps = goal === "strength" ? "8" : goal === "muscle_gain" ? "12" : "15";
  if (ex.heavy) return { sets, reps: noLoad ? "max" : d.heavyReps, restSeconds: d.heavyRest };
  return { sets, reps: noLoad && ex.slot !== "core" ? bodyReps : d.reps, restSeconds: d.rest };
}

/** Exercices écartés selon les zones sensibles déclarées dans le bilan. */
const AVOID: Record<string, RegExp> = {
  knees: /squat|lunge|fentes|bulgarian|hack|jump|nordic|leg-extension/,
  back: /deadlift|barbell-row|back-squat|good-morning|swing|back-extension|smith-squat/,
  shoulders: /overhead|military|dips|pike|upright|behind|incline-dumbbell|smith-incline/,
  wrists: /push-ups|pushups|front-squat|barbell-bench|plank|skull/,
  elbows: /skull|dips|diamond|overhead-extension|chin-ups/,
  hips: /deadlift|bulgarian|lunge|fentes|hip-thrust|abductor|adductor|swing/,
  ankles: /lunge|fentes|jump|calf-raises|bulgarian/,
  neck: /overhead|military|shrug|back-squat/,
};

export function safeFor(id: string, limitations: string[], exclude: readonly string[] = []) {
  return !exclude.includes(id) && limitations.every((l) => !AVOID[l]?.test(id));
}

/** Nombre d'exercices principaux selon la durée choisie. */
const SLOTS_FOR_MINUTES: Record<number, number> = { 20: 3, 30: 4, 45: 5, 60: 6, 75: 6 };

function warmup(owned: Set<string>, first?: ProgramItem): ProgramItem[] {
  const cardio = ["rowing_machine", "bike", "elliptical", "treadmill", "stair_climber"].find((c) => owned.has(c));
  const items: ProgramItem[] = [];
  if (cardio) {
    items.push({ exerciseId: `cardio-${cardio}`, name: EQUIPMENT_BY_ID.get(cardio)!.name, sets: 1, reps: "6 min", restSeconds: 30, notes: "Rythme facile, tu peux parler" });
  } else if (owned.has("jump_rope")) {
    items.push({ exerciseId: "jump-rope", name: "Corde à sauter", sets: 2, reps: "45s", restSeconds: 30 });
  } else {
    items.push({ exerciseId: "jumping-jacks", name: "Jumping jacks", sets: 2, reps: "40s", restSeconds: 20 });
  }
  items.push({ exerciseId: "arm-circles", name: "Rotations d'épaules", sets: 1, reps: "20", restSeconds: 15 });
  if (first) items.push({ ...first, sets: 2, reps: "10", restSeconds: 45, notes: "Séries d'approche à 50 % de ta charge" });
  return items;
}

const COOLDOWN: Record<string, ProgramItem[]> = {
  upper: [
    { exerciseId: "chest-stretch", name: "Étirement pectoraux", sets: 1, reps: "30s chaque", restSeconds: 10 },
    { exerciseId: "dead-hang", name: "Suspension passive", sets: 1, reps: "30s", restSeconds: 10 },
  ],
  lower: [
    { exerciseId: "hamstring-stretch", name: "Étirement ischios", sets: 1, reps: "30s chaque", restSeconds: 10 },
    { exerciseId: "hip-flexor-stretch", name: "Étirement fléchisseurs de hanche", sets: 1, reps: "30s chaque", restSeconds: 10 },
  ],
};

export function generateProgram(input: {
  /** Objectif principal. */
  goal: string | null;
  /** Objectifs secondaires compris (3 au maximum) : le principal fixe le dosage, les autres ajoutent leur touche. */
  goals?: string[] | null;
  level: string | null;
  sessionsPerWeek: number | null;
  equipment: string[];
  weekNumber: number;
  coach?: CoachInput | null;
}): WeeklyProgram {
  const coach = input.coach ?? null;
  const goals = [...new Set([input.goal ?? input.goals?.[0] ?? "fitness", ...(input.goals ?? [])])].slice(0, 3);
  const goal = goals[0];
  // Perte de gras ou endurance parmi les objectifs : finisher cardio quand une machine est là.
  const cardioFinisher = goals.includes("fat_loss") || goals.includes("endurance");
  // Mobilité parmi les objectifs : retour au calme plus long.
  const mobility = goals.includes("mobility");
  // Le niveau réel du bilan prime sur le niveau déclaré.
  const level = coach
    ? coach.realLevel === "true_beginner" || coach.realLevel === "beginner"
      ? "beginner"
      : coach.realLevel === "intermediate"
        ? "intermediate"
        : "advanced"
    : (input.level ?? "beginner");
  const n = Math.min(6, Math.max(1, coach?.frequency ?? input.sessionsPerWeek ?? 3));
  // Matériel de l'app iPhone : mêmes appareils sous un autre nom.
  const owned = new Set(input.equipment.flatMap((e) => (e === "kettlebell" ? ["kettlebells"] : e === "bench" ? ["flat_bench"] : [e])));
  const limits = coach?.limitations ?? [];
  const exclude = coach?.exclude ?? [];
  const maxSlots = coach ? (SLOTS_FOR_MINUTES[coach.minutes] ?? 6) : 6;
  // Condition médicale signalée : on reste en intensité basse, quel que soit le reste du bilan.
  const soft = coach?.intensity === "low" || coach?.medical === true;
  // Varie les choix d'une semaine à l'autre.
  const usage = new Map<string, number>();
  const shift = (input.weekNumber - 1) % 2;

  const sessions = SPLITS[n].map((key, i) => {
    const t = T[key];
    const used = new Set<string>();
    const mainBlock: ProgramItem[] = [];
    for (const slot of t.slots) {
      if (mainBlock.length >= maxSlots) break;
      const opts = optionsFor(slot, owned, level).filter((e) => !used.has(e.id) && safeFor(e.id, limits, exclude));
      if (!opts.length) continue;
      // Préfère l'option la moins utilisée cette semaine, puis l'ordre de préférence.
      const ranked = [...opts].sort((a, b) => (usage.get(a.id) ?? 0) - (usage.get(b.id) ?? 0) || opts.indexOf(a) - opts.indexOf(b));
      const ex = ranked[Math.min(shift, ranked.length - 1)] ?? ranked[0];
      used.add(ex.id);
      usage.set(ex.id, (usage.get(ex.id) ?? 0) + 1);
      const d = dose(goal, level, ex);
      // Intensité basse (récupération faible, débutant réel) : une série de moins, un peu plus de repos.
      if (soft) {
        d.sets = Math.max(2, d.sets - 1);
        d.restSeconds += 15;
      }
      if (coach?.minutes === 75 && !coach.medical) d.sets += 1;
      // Avis médical conseillé : pas de séries lourdes, charges modérées et répétitions plus hautes.
      if (coach?.medical && ex.heavy) {
        if (d.reps === "max") d.reps = "8";
        else if (/^\d+$/.test(d.reps) && Number(d.reps) < 12) d.reps = "12";
      }
      mainBlock.push({ exerciseId: ex.id, name: ex.name, slot, ...d });
    }
    if (cardioFinisher) {
      const cardio = ["rowing_machine", "bike", "stair_climber", "treadmill", "elliptical"].find((c) => owned.has(c));
      if (cardio) mainBlock.push({ exerciseId: `cardio-${cardio}`, name: `${EQUIPMENT_BY_ID.get(cardio)!.name} en intervalles`, sets: 1, reps: "10 min", restSeconds: 0, notes: "30 s rapide, 30 s lent" });
    }
    const isLower = key === "legs" || key === "lower";
    const minutes = Math.round(
      10 + mainBlock.reduce((s, it) => s + it.sets * (0.8 + it.restSeconds / 60), 0),
    );
    return {
      sessionId: `w${input.weekNumber}-s${i + 1}`,
      dayLabel: DAYS[n][i],
      focus: t.focus,
      warmup: warmup(owned, mainBlock[0]),
      mainBlock,
      cooldown: mobility ? [...COOLDOWN[isLower ? "lower" : "upper"], ...COOLDOWN[isLower ? "upper" : "lower"]] : COOLDOWN[isLower ? "lower" : "upper"],
      coachMessage:
        coach && i === 0
          ? `${coach.message}${coach.medical ? " Fais valider ce programme par un professionnel de santé avant de commencer." : ""} ${t.message}`
          : t.message,
      estimatedMinutes: coach ? coach.minutes : Math.min(90, Math.max(30, Math.round(minutes / 5) * 5)),
      figureBlock: null,
    } satisfies ProgramSession;
  });

  return {
    source: "web",
    weekNumber: input.weekNumber,
    generatedAt: new Date().toISOString(),
    goal,
    ...(goals.length > 1 ? { goals } : {}),
    level,
    equipment: [...owned],
    weeklyProgressionNote: [
      (DOSE[goal] ?? DOSE.default).note,
      ...goals.slice(1).map((g) => EXTRA_NOTE[g]).filter(Boolean),
    ].join(" "),
    sessions,
    ...(coach ? { coach: { realLevel: coach.realLevel, score: coach.score, intensity: coach.intensity, limitations: limits, ...(exclude.length ? { exclude } : {}), ...(coach.medical ? { medical: true } : {}) } } : {}),
  };
}

/** Autres exercices possibles pour remplacer un exercice du programme. */
export function alternativesFor(item: ProgramItem, equipment: string[], level: string | null, avoid?: { limitations?: string[]; exclude?: string[] } | null) {
  const slot = item.slot ?? EXERCISE_BY_ID.get(item.exerciseId)?.slot;
  if (!slot) return [];
  return optionsFor(slot, new Set(equipment), level).filter(
    (e) => e.id !== item.exerciseId && safeFor(e.id, avoid?.limitations ?? [], avoid?.exclude ?? []),
  );
}

/** Lit un program_json (web ou natif) de façon tolérante. */
export function readProgram(raw: unknown): { sessions: ProgramSession[]; web: boolean; note?: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.sessions)) return null;
  const item = (x: unknown): ProgramItem | null => {
    if (!x || typeof x !== "object") return null;
    const o = x as Record<string, unknown>;
    const id = typeof o.exerciseId === "string" ? o.exerciseId : "";
    const name =
      (typeof o.name === "string" && o.name) ||
      EXERCISE_BY_ID.get(id)?.name ||
      id.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());
    if (!name) return null;
    return {
      exerciseId: id,
      name,
      slot: (o.slot as Slot | undefined) ?? EXERCISE_BY_ID.get(id)?.slot,
      sets: Number(o.sets) || 3,
      reps: String(o.reps ?? "10"),
      restSeconds: Number(o.restSeconds) || 60,
      notes: typeof o.notes === "string" && !o.notes.includes("sanitized") ? o.notes : undefined,
      ...(typeof o.superset === "string" && o.superset ? { superset: o.superset.slice(0, 2) } : {}),
    };
  };
  const list = (v: unknown) => (Array.isArray(v) ? v.map(item).filter((x): x is ProgramItem => Boolean(x)) : []);
  const sessions = (r.sessions as Record<string, unknown>[]).map((s, i) => ({
    sessionId: String(s.sessionId ?? `s${i + 1}`),
    dayLabel: String(s.dayLabel ?? `Séance ${i + 1}`),
    focus: String(s.focus ?? ""),
    warmup: list(s.warmup),
    mainBlock: list(s.mainBlock ?? s.exercises),
    cooldown: list(s.cooldown),
    coachMessage: String(s.coachMessage ?? ""),
    estimatedMinutes: Number(s.estimatedMinutes) || 45,
    figureBlock: null,
  }));
  return { sessions, web: r.source === "web", note: typeof r.weeklyProgressionNote === "string" ? r.weeklyProgressionNote : undefined };
}
