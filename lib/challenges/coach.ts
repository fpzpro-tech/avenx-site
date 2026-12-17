import type { SupabaseClient } from "@supabase/supabase-js";
import { parisDate, weekBounds } from "@/lib/game/competition";
import type { ProgressContext } from "@/lib/challenges/community";

/**
 * Défis du coach (« défis IA » de l'app iPhone, aiChallengeEngine) : générés selon le niveau,
 * l'objectif, la fréquence et la récupération, progression lue sur les vraies séances du serveur.
 * Les défis qui reposaient sur des estimations (pompes, endurance, fatigue) ne sont pas repris.
 */

export type CoachChallenge = {
  id: string;
  cadence: "daily" | "weekly" | "ai_progression";
  title: string;
  description: string;
  target: number;
  unit: string;
  difficulty: "accessible" | "standard" | "ambitious";
  progress: number;
};

export type CoachContext = {
  level: string | null;
  goal: string | null;
  sessionsPerWeek: number | null;
  recovery: string | null;
  streak: number;
  lifetimeSessions: number;
  weekSessions: number;
  workedOutToday: boolean;
  xpToday: number;
  focusThisWeek: string[];
  adaptedThisWeek: boolean;
  hardThisWeek: boolean;
  /** Séances de la semaine sans trou de 3 jours entre elles. */
  regularRun: number;
};

const LEVEL_ORDER: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2, expert: 3 };
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
type Tier = 0 | 1 | 2 | 3;

export function tierOf(ctx: CoachContext): Tier {
  let t = LEVEL_ORDER[ctx.level ?? ""] ?? 0;
  if (ctx.lifetimeSessions >= 100) t += 1;
  else if (ctx.lifetimeSessions < 8) t -= 1;
  if (ctx.recovery === "poor") t -= 1;
  return clamp(t, 0, 3) as Tier;
}

function muscleHint(goal: string | null): "push" | "pull" | "legs" | "core" {
  if (goal === "strength" || goal === "muscle_gain") return "push";
  if (goal === "calisthenics_skills") return "pull";
  if (goal === "endurance" || goal === "fat_loss") return "legs";
  if (goal === "mobility") return "core";
  return "push";
}

const MUSCLE_LABEL = { push: "poussée", pull: "tirage", legs: "jambes", core: "gainage" } as const;
const MUSCLE_KEYS = {
  push: ["push", "pec", "épaule", "shoulder", "chest", "triceps", "dip", "pompe", "haut du corps"],
  pull: ["pull", "dos", "back", "biceps", "traction", "row", "tirage", "haut du corps"],
  legs: ["leg", "jambe", "squat", "quad", "ischio", "fessier", "bas du corps"],
  core: ["core", "abdo", "gainage", "plank"],
};

export function coachChallenges(ctx: CoachContext): CoachChallenge[] {
  const tier = tierOf(ctx);
  const m = muscleHint(ctx.goal);
  const target = clamp(ctx.sessionsPerWeek ?? 3, 2, 6);
  const weeklySessions = clamp(target + (tier >= 2 ? 1 : 0) - 1, 2, 5);
  const xpGoal = [70, 110, 150, 200][tier];
  const streakGoal = [3, 4, 5, 5][tier];
  const regular = clamp(target, 2, 5);
  const focusHit = MUSCLE_KEYS[m].some((k) => ctx.focusThisWeek.join(" ").toLowerCase().includes(k));

  const list: CoachChallenge[] = [];
  const add = (c: Omit<CoachChallenge, "progress">, progress: number) => list.push({ ...c, progress: clamp(progress, 0, c.target) });

  add({ id: "daily_session", cadence: "daily", title: "Séance du jour", description: "Valide une séance aujourd'hui.", target: 1, unit: "séance", difficulty: "accessible" }, ctx.workedOutToday ? 1 : 0);
  add({ id: "daily_xp", cadence: "daily", title: "Pulse XP", description: `Gagne ${xpGoal} XP aujourd'hui.`, target: xpGoal, unit: "XP", difficulty: tier >= 2 ? "standard" : "accessible" }, ctx.xpToday);
  add({ id: `daily_${m}`, cadence: "daily", title: "Focus muscle", description: `Place un bloc ${MUSCLE_LABEL[m]} dans ta semaine.`, target: 1, unit: "bloc", difficulty: "standard" }, focusHit ? 1 : 0);
  add({ id: "weekly_sessions", cadence: "weekly", title: "Rythme hebdo", description: `Fais ${weeklySessions} séances cette semaine.`, target: weeklySessions, unit: "séances", difficulty: "standard" }, ctx.weekSessions);
  add({ id: "weekly_streak", cadence: "weekly", title: "Série solide", description: `Tiens au moins ${streakGoal} jours de série.`, target: streakGoal, unit: "jours", difficulty: tier >= 3 ? "ambitious" : "standard" }, ctx.streak);
  add({ id: "weekly_adapt", cadence: "weekly", title: "Écoute le coach", description: "Donne ton ressenti après une séance pour que le coach adapte ta semaine.", target: 1, unit: "adaptation", difficulty: "standard" }, ctx.adaptedThisWeek ? 1 : 0);
  add({ id: "ai_harder", cadence: "ai_progression", title: "Monte d'un cran", description: "Termine une séance que tu as trouvée dure, puis une autre dans la semaine.", target: 1, unit: "bloc", difficulty: "ambitious" }, ctx.hardThisWeek && ctx.weekSessions >= 2 ? 1 : 0);
  add({ id: "ai_regularity", cadence: "ai_progression", title: "Régularité élite", description: `Enchaîne ${regular} séances sans trou de 3 jours.`, target: regular, unit: "séances", difficulty: "ambitious" }, ctx.regularRun);

  return list;
}

/** Plus longue suite de séances de la semaine sans écart de 3 jours ou plus. */
export function regularRun(dates: string[]) {
  const ds = [...new Set(dates)].sort();
  let best = ds.length ? 1 : 0;
  let run = best;
  for (let i = 1; i < ds.length; i++) {
    const gap = (new Date(ds[i]).getTime() - new Date(ds[i - 1]).getTime()) / 86400e3;
    run = gap < 3 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}


type XpRow = { source: string; xp_amount: number | null; created_at: string; metadata: Record<string, unknown> | null };

/** Charge en une fois ce qu'il faut pour les défis du coach et la progression des défis communauté. */
export async function loadChallengeContext(
  supabase: SupabaseClient,
  a: { userId: string; level: string | null; goal: string | null; sessionsPerWeek: number | null; streak: number; workoutsCompleted: number },
  now = new Date(),
) {
  const since = new Date(now.getTime() - 120 * 86400e3).toISOString();
  const today = parisDate(now);
  const week = weekBounds(today);
  const [xp, prof, fb] = await Promise.all([
    supabase.from("xp_events").select("source, xp_amount, created_at, metadata").eq("user_id", a.userId).gte("created_at", since).order("created_at", { ascending: false }).limit(2000),
    supabase.from("user_profile").select("recovery_level, max_dips, max_pullups, plank_seconds").eq("user_id", a.userId).maybeSingle(),
    supabase.from("workout_feedbacks").select("effort_rating, created_at").eq("user_id", a.userId).gte("created_at", `${week.start}T00:00:00Z`),
  ]);
  const rows = (xp.data ?? []) as XpRow[];
  const workouts = rows.filter((r) => r.source === "workout_completed");
  const dateOf = (r: XpRow) => String(r.metadata?.performed_date ?? parisDate(new Date(r.created_at)));
  const weekW = workouts.filter((r) => dateOf(r) >= week.start && dateOf(r) <= week.end);
  const feedbacks = fb.data ?? [];

  const coach: CoachContext = {
    level: a.level,
    goal: a.goal,
    sessionsPerWeek: a.sessionsPerWeek,
    recovery: prof.data?.recovery_level ?? null,
    streak: a.streak,
    lifetimeSessions: a.workoutsCompleted,
    weekSessions: new Set(weekW.map(dateOf)).size,
    workedOutToday: workouts.some((r) => dateOf(r) === today),
    xpToday: rows.filter((r) => parisDate(new Date(r.created_at)) === today).reduce((n, r) => n + (r.xp_amount ?? 0), 0),
    focusThisWeek: weekW.map((r) => String(r.metadata?.focus ?? "")).filter(Boolean),
    adaptedThisWeek: feedbacks.length > 0,
    hardThisWeek: feedbacks.some((f) => f.effort_rating === "a_bit_hard" || f.effort_rating === "really_too_hard"),
    regularRun: regularRun(weekW.map(dateOf)),
  };

  // Fenêtre [début, fin] : ce qui compte après la fin d'un défi communauté n'est plus pris en compte.
  const within = (from: string, to?: string) => (r: XpRow) => {
    const t = new Date(r.created_at).getTime();
    return t >= new Date(from).getTime() && (!to || t <= new Date(to).getTime());
  };
  const progress: ProgressContext = {
    xpSince: (from, to) => rows.filter(within(from, to)).filter((r) => r.source !== "challenge_completed").reduce((n, r) => n + (r.xp_amount ?? 0), 0),
    workoutsSince: (from, to) => workouts.filter(within(from, to)).length,
    spotsSince: (from, to) => new Set(workouts.filter(within(from, to)).map((r) => String(r.metadata?.spot_id ?? "")).filter(Boolean)).size,
    streak: a.streak,
    maxDips: prof.data?.max_dips ?? 0,
    maxPullups: prof.data?.max_pullups ?? 0,
    plankSeconds: prof.data?.plank_seconds ?? 0,
  };
  return { coach, progress };
}
