/**
 * Bilan de la semaine, repris de l'app iPhone (weeklyReviewEngine) : score hebdo, constats du coach,
 * recommandations pour la semaine suivante. Fonctions pures, données chargées par loadWeeklyReview.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { parisDate, weekBounds } from "@/lib/game/competition";
import { EXERCISE_BY_ID, SLOT_LABEL } from "@/lib/training/exercises";

export type WeeklyReviewFeedbackAgg = { wellDosed: number; tooEasy: number; veryHard: number };
export type WeeklyReviewReadinessDay = { dateKey: string; score0to100: number | null };
export type DayPoint = { dateKey: string; label: string; trained: boolean; today: boolean };
export type MuscleSlice = { label: string; loadScore: number };
export type RecoveryLevel = "poor" | "average" | "good";

export type WeeklyReviewEngineInput = {
  weekStartDateKey: string;
  weekEndDateKey: string;
  plannedSessions: number;
  completedSessions: number;
  missedSessions: number;
  readinessAvg0to100: number | null;
  readinessDaily: readonly WeeklyReviewReadinessDay[];
  consistencyStrip: readonly DayPoint[];
  muscleLoad: readonly MuscleSlice[];
  preparationScore: number;
  preparationTrendDelta: number | null;
  preparationTrendLabel: "up" | "down" | "stable" | "unknown";
  feedbackAgg: WeeklyReviewFeedbackAgg;
  aiAdaptationsCount: number;
  xpGainedWeek: number;
  streakDays: number;
  recoveryLevel: RecoveryLevel;
};

export type NextWeekRecommendation = {
  kind: "increase_volume" | "maintain" | "reduce_explosive" | "focus_mobility" | "focus_recovery";
  title: string;
  detail: string;
};

export type WeeklyAIReview = {
  weekStartDateKey: string;
  weekEndDateKey: string;
  weeklyPerformanceScore: number;
  headline: string;
  subhead: string;
  insights: string[];
  nextWeekRecommendations: NextWeekRecommendation[];
  consistencyStrip: readonly DayPoint[];
  recoveryTrend: readonly WeeklyReviewReadinessDay[];
  muscleLoad: readonly MuscleSlice[];
  metrics: {
    completedSessions: number;
    plannedSessions: number;
    missedSessions: number;
    readinessAvg0to100: number | null;
    preparationScore: number;
    preparationTrendDelta: number | null;
    aiAdaptationsCount: number;
    xpGainedWeek: number;
    streakDays: number;
  };
};

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

function feedbackCoherenceScore(agg: WeeklyReviewFeedbackAgg): number {
  const t = agg.wellDosed + agg.tooEasy + agg.veryHard;
  if (t <= 0) return 72;
  const good = agg.wellDosed + agg.tooEasy * 0.85;
  const bad = agg.veryHard * 1.15;
  return clamp(Math.round((good / (good + bad)) * 100), 35, 100);
}

function preparationProgressScore(
  trendLabel: WeeklyReviewEngineInput["preparationTrendLabel"],
  delta: number | null
): number {
  if (trendLabel === "up") return clamp(68 + (delta != null && delta > 0 ? Math.min(20, delta * 2) : 8), 55, 100);
  if (trendLabel === "down") return clamp(52 - (delta != null && delta < 0 ? Math.min(18, Math.abs(delta) * 2) : 6), 28, 62);
  if (trendLabel === "stable") return 68;
  return 62;
}

function computeWeeklyPerformanceScore(input: WeeklyReviewEngineInput): number {
  const planned = Math.max(1, input.plannedSessions);
  const regularity = clamp((input.completedSessions / planned) * 100, 0, 100);

  const avgR = input.readinessAvg0to100 ?? 70;
  const readinessBand = clamp(38 + avgR * 0.62, 30, 100);
  const recoveryPenalty = input.recoveryLevel === "poor" ? 8 : input.recoveryLevel === "average" ? 3 : 0;
  const recovery = clamp(readinessBand - recoveryPenalty, 0, 100);

  const coherence = feedbackCoherenceScore(input.feedbackAgg);
  const progression = preparationProgressScore(input.preparationTrendLabel, input.preparationTrendDelta);

  const score = Math.round(
    regularity * 0.36 + recovery * 0.26 + coherence * 0.22 + progression * 0.16
  );
  return clamp(score, 0, 100);
}

function weekdayIndexFromDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map((x) => parseInt(x, 10));
  const dt = new Date(y, m - 1, d);
  return dt.getDay();
}

function buildInsights(input: WeeklyReviewEngineInput): string[] {
  const out: string[] = [];
  const { plannedSessions, completedSessions } = input;

  out.push(`Tu as terminé ${completedSessions}/${plannedSessions} séances prévues.`);

  const ratio = plannedSessions > 0 ? completedSessions / plannedSessions : 0;
  if (ratio >= 0.9) out.push("Très bonne régularité cette semaine.");
  else if (ratio < 0.45) out.push("Semaine chargée — on réduit la pression pour la suite.");

  const upper = input.muscleLoad
    .filter((s) => /pec|torax|dos|pull|push|épau|epau|haut|bras|biceps|triceps/i.test(s.label))
    .reduce((a, s) => a + s.loadScore, 0);
  const lower = input.muscleLoad
    .filter((s) => /jambe|leg|squat|fess|mollet|lower|bas/i.test(s.label))
    .reduce((a, s) => a + s.loadScore, 0);
  if (upper > 0 && lower > 0 && upper > lower * 1.35) {
    out.push("Le haut du corps a pris plus de volume que le bas cette semaine.");
  } else if (lower > 0 && upper > 0 && lower > upper * 1.35) {
    out.push("Les jambes ont dominé — bon équilibre si c’était ton objectif split.");
  }

  const lowDays = input.readinessDaily.filter((d) => d.score0to100 != null && d.score0to100 < 55);
  const thuFri = lowDays.filter((d) => {
    const wd = weekdayIndexFromDateKey(d.dateKey);
    return wd === 4 || wd === 5;
  });
  if (thuFri.length >= 2) {
    out.push("Fatigue détectée jeudi et vendredi — anticipe plus de marge.");
  } else if (lowDays.length >= 3) {
    out.push("Plusieurs jours avec un readiness bas : priorise sommeil et hydratation.");
  }

  const hard = input.feedbackAgg.veryHard;
  const totalFb = input.feedbackAgg.wellDosed + input.feedbackAgg.tooEasy + hard;
  if (totalFb >= 3 && hard >= Math.ceil(totalFb * 0.45)) {
    out.push("Plusieurs séances « très dures » : le coach recommande une récupération plus agressive.");
  }

  if (input.preparationTrendLabel === "up" && (input.preparationTrendDelta ?? 0) > 0) {
    out.push("Ton score de préparation monte — la semaine a été cohérente avec ton niveau.");
  } else if (input.preparationTrendLabel === "down") {
    out.push("Le score de préparation recule légèrement — on sécurise la charge la semaine prochaine.");
  }

  if (input.aiAdaptationsCount >= 3) {
    out.push("Le coach IA a ajusté plusieurs fois : tu progresses, mais on surveille la fatigue.");
  }

  const uniq = Array.from(new Set(out));
  return uniq.slice(0, 6);
}

function pickNextWeek(input: WeeklyReviewEngineInput): NextWeekRecommendation[] {
  const recs: NextWeekRecommendation[] = [];
  const avgR = input.readinessAvg0to100 ?? 70;
  const ratio = input.plannedSessions > 0 ? input.completedSessions / input.plannedSessions : 0;
  const hard = input.feedbackAgg.veryHard;
  const totalFb = input.feedbackAgg.wellDosed + input.feedbackAgg.tooEasy + hard;
  const hardRatio = totalFb > 0 ? hard / totalFb : 0;

  const wantsRecovery =
    avgR < 58 || input.recoveryLevel === "poor" || hardRatio >= 0.42 || input.preparationTrendLabel === "down";

  if (wantsRecovery) {
    recs.push({
      kind: "focus_recovery",
      title: "Récupération",
      detail: "Repos, sommeil et séances plus courtes avant de remonter le volume.",
    });
  }

  if (avgR < 62 && !wantsRecovery) {
    recs.push({
      kind: "focus_mobility",
      title: "Mobilité",
      detail: "10–15 minutes quotidiennes pour débloquer les zones sollicitées.",
    });
  }

  if (hardRatio >= 0.35 && input.aiAdaptationsCount >= 1) {
    recs.push({
      kind: "reduce_explosive",
      title: "Moins d’explosif",
      detail: "Priorité contrôle et qualité de mouvement sur la fin de semaine.",
    });
  }

  if (!wantsRecovery && ratio >= 0.85 && hardRatio < 0.2 && input.preparationTrendLabel !== "down") {
    recs.push({
      kind: "increase_volume",
      title: "Volume léger +",
      detail: "Ajoute une série ou 5 % de reps sur un bloc clé si tout reste propre.",
    });
  }

  if (recs.length === 0 || (!wantsRecovery && recs.every((r) => r.kind !== "maintain"))) {
    recs.push({
      kind: "maintain",
      title: "Stabilité",
      detail: "Garde le même rythme : la progression vient de la constance.",
    });
  }

  if (wantsRecovery && recs.some((r) => r.kind === "increase_volume")) {
    return recs.filter((r) => r.kind !== "increase_volume").slice(0, 3);
  }

  return recs.slice(0, 3);
}

/**
 * Bilan hebdomadaire AVENX : score performance, insights coach, recommandations.
 * Fonctions pures — aucun I/O.
 */
export function buildWeeklyAIReview(input: WeeklyReviewEngineInput): WeeklyAIReview {
  const weeklyPerformanceScore = computeWeeklyPerformanceScore(input);
  const insights = buildInsights(input);
  const nextWeekRecommendations = pickNextWeek(input);

  let headline = "Semaine solide";
  let subhead = "Rythme et récupération restent alignés.";
  if (weeklyPerformanceScore >= 82) {
    headline = "Excellente semaine";
    subhead = "Régularité, récupération et progression vont dans le même sens.";
  } else if (weeklyPerformanceScore >= 68) {
    headline = "Belle dynamique";
    subhead = "Quelques leviers pour verrouiller la semaine prochaine.";
  } else if (weeklyPerformanceScore >= 52) {
    headline = "Semaine à équilibrer";
    subhead = "On sécurise la charge avant de pousser plus fort.";
  } else {
    headline = "Pause stratégique";
    subhead = "Priorité récupération pour rebondir proprement.";
  }

  return {
    weekStartDateKey: input.weekStartDateKey,
    weekEndDateKey: input.weekEndDateKey,
    weeklyPerformanceScore,
    headline,
    subhead,
    insights,
    nextWeekRecommendations,
    consistencyStrip: input.consistencyStrip,
    recoveryTrend: input.readinessDaily,
    muscleLoad: input.muscleLoad,
    metrics: {
      completedSessions: input.completedSessions,
      plannedSessions: input.plannedSessions,
      missedSessions: input.missedSessions,
      readinessAvg0to100: input.readinessAvg0to100,
      preparationScore: input.preparationScore,
      preparationTrendDelta: input.preparationTrendDelta,
      aiAdaptationsCount: input.aiAdaptationsCount,
      xpGainedWeek: input.xpGainedWeek,
      streakDays: input.streakDays,
    },
  };
}

const DAY_LABELS = ["L", "M", "M", "J", "V", "S", "D"];
const addDays = (key: string, n: number) => new Date(new Date(`${key}T12:00:00Z`).getTime() + n * 86400e3).toISOString().slice(0, 10);

type XpRow = { source: string; xp_amount: number | null; created_at: string; metadata: Record<string, unknown> | null };

/** Bilan d'une semaine (0 = cette semaine, 1 = la précédente), depuis les données serveur. */
export async function loadWeeklyReview(
  supabase: SupabaseClient,
  a: { userId: string; sessionsPerWeek: number | null; streak: number },
  opts: { weeksAgo: number; preparationScore: number; recovery: string | null },
  now = new Date(),
): Promise<WeeklyAIReview> {
  const today = parisDate(now);
  const cur = weekBounds(today);
  const start = addDays(cur.start, -7 * opts.weeksAgo);
  const end = addDays(start, 6);
  const [xp, fb] = await Promise.all([
    supabase
      .from("xp_events")
      .select("source, xp_amount, created_at, metadata")
      .eq("user_id", a.userId)
      .gte("created_at", `${addDays(start, -1)}T00:00:00Z`)
      .lte("created_at", `${addDays(end, 1)}T23:59:59Z`)
      .limit(1000),
    supabase
      .from("workout_feedbacks")
      .select("effort_rating, created_at")
      .eq("user_id", a.userId)
      .gte("created_at", `${addDays(start, -1)}T00:00:00Z`)
      .lte("created_at", `${addDays(end, 1)}T23:59:59Z`),
  ]);
  const inWeek = (d: string) => d >= start && d <= end;
  const rows = ((xp.data ?? []) as XpRow[]).filter((r) => inWeek(parisDate(new Date(r.created_at))));
  const workouts = rows.filter((r) => r.source === "workout_completed");
  const dates = new Set(workouts.map((r) => String(r.metadata?.performed_date ?? parisDate(new Date(r.created_at)))));
  const feedbacks = (fb.data ?? []).filter((f) => inWeek(parisDate(new Date(f.created_at))));

  // Volume par groupe musculaire : séries réellement notées pendant les séances.
  const load = new Map<string, number>();
  for (const w of workouts) {
    const log = Array.isArray(w.metadata?.log) ? (w.metadata!.log as { id: string; s?: unknown[] }[]) : [];
    for (const e of log) {
      const ex = EXERCISE_BY_ID.get(e.id);
      if (!ex) continue;
      const label = SLOT_LABEL[ex.slot];
      load.set(label, (load.get(label) ?? 0) + (Array.isArray(e.s) ? e.s.length : 0));
    }
  }

  const planned = Math.max(1, a.sessionsPerWeek ?? 3);
  const completed = dates.size;
  // Semaine en cours : on juge sur les séances prévues jusqu'à aujourd'hui, pas sur la semaine entière.
  const elapsed = opts.weeksAgo === 0 ? Math.min(7, Math.round((new Date(`${today}T12:00:00Z`).getTime() - new Date(`${start}T12:00:00Z`).getTime()) / 86400e3) + 1) : 7;
  const due = Math.max(1, Math.ceil((planned * elapsed) / 7));
  const recovery: RecoveryLevel = opts.recovery === "poor" || opts.recovery === "good" ? opts.recovery : "average";
  const review = buildWeeklyAIReview({
    weekStartDateKey: start,
    weekEndDateKey: end,
    plannedSessions: due,
    completedSessions: completed,
    missedSessions: Math.max(0, due - completed),
    readinessAvg0to100: null,
    readinessDaily: [],
    consistencyStrip: DAY_LABELS.map((label, i) => {
      const key = addDays(start, i);
      return { dateKey: key, label, trained: dates.has(key), today: key === today };
    }),
    muscleLoad: [...load.entries()].map(([label, loadScore]) => ({ label, loadScore })).sort((x, y) => y.loadScore - x.loadScore),
    preparationScore: opts.preparationScore,
    preparationTrendDelta: null,
    preparationTrendLabel: "unknown",
    feedbackAgg: {
      wellDosed: feedbacks.filter((f) => f.effort_rating === "well_dosed").length,
      tooEasy: feedbacks.filter((f) => f.effort_rating === "too_easy" || f.effort_rating === "really_too_easy").length,
      veryHard: feedbacks.filter((f) => f.effort_rating === "a_bit_hard" || f.effort_rating === "really_too_hard").length,
    },
    aiAdaptationsCount: feedbacks.length,
    xpGainedWeek: rows.reduce((n, r) => n + (r.xp_amount ?? 0), 0),
    streakDays: a.streak,
    recoveryLevel: recovery,
  });
  if (elapsed < 7) {
    review.insights[0] = `Semaine en cours : ${completed} séance${completed > 1 ? "s" : ""} sur les ${planned} prévues, ${7 - elapsed} jour${7 - elapsed > 1 ? "s" : ""} pour compléter.`;
  }
  review.metrics.plannedSessions = planned;
  review.metrics.missedSessions = Math.max(0, planned - completed);
  return review;
}
