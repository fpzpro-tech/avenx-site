import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProgramItem } from "./generate";

/**
 * Séance en direct : journal des séries, calcul de l'XP et enregistrement.
 * L'enregistrement passe par la fonction serveur avenx_record_workout ; à défaut, il reprend ce que
 * fait l'app native (xp_events, user_progress, public_profiles) pour que les deux apps restent synchronisées.
 */

export type SetLog = { kg: number | null; reps: number; done: boolean };
export type ExerciseLog = {
  exerciseId: string;
  name: string;
  sets: SetLog[];
  /** Consigne de l'exercice (posée quand l'athlète remplace un exercice pendant la séance). */
  plan?: ProgramItem;
};

export type WorkoutLog = {
  key: string;
  programId: string | null;
  sessionId: string;
  focus: string;
  startedAt: number;
  /** Faux tant que l'athlète n'a pas appuyé sur « Démarrer » (le chrono ne tourne pas). */
  started?: boolean;
  warmupDone: boolean;
  exercises: ExerciseLog[];
};

export type PreviousBest = Record<string, { kg: number | null; reps: number; date: string }>;

export const XP_COMPLETED = 50;
export const XP_PER_SET = 2;
export const XP_SETS_MAX = 30;
export const XP_RECORD = 10;

/** Estimation du 1RM (Epley), pour comparer des séries de charges et répétitions différentes. */
export const oneRm = (kg: number | null, reps: number) => (kg ? kg * (1 + reps / 30) : reps);

export function summarize(log: WorkoutLog, prev: PreviousBest) {
  const done = log.exercises.flatMap((e) => e.sets.filter((s) => s.done).map((s) => ({ ...s, e })));
  const volume = done.reduce((v, s) => v + (s.kg ?? 0) * s.reps, 0);
  const records: { name: string; kg: number | null; reps: number }[] = [];
  for (const e of log.exercises) {
    const best = e.sets.filter((s) => s.done).sort((a, b) => oneRm(b.kg, b.reps) - oneRm(a.kg, a.reps))[0];
    const before = prev[e.exerciseId];
    if (best && before && oneRm(best.kg, best.reps) > oneRm(before.kg, before.reps) + 0.01) {
      records.push({ name: e.name, kg: best.kg, reps: best.reps });
    }
  }
  const minutes = Math.max(1, Math.round((Date.now() - log.startedAt) / 60000));
  const xp = XP_COMPLETED + Math.min(XP_SETS_MAX, done.length * XP_PER_SET) + records.length * XP_RECORD;
  return { sets: done.length, volume: Math.round(volume), records, minutes, xp };
}

/** Meilleure série de chaque exercice dans un journal (pour la prochaine séance). */
export function bestOf(log: WorkoutLog): PreviousBest {
  const out: PreviousBest = {};
  const date = new Date(log.startedAt).toISOString().slice(0, 10);
  for (const e of log.exercises) {
    const best = e.sets.filter((s) => s.done).sort((a, b) => oneRm(b.kg, b.reps) - oneRm(a.kg, a.reps))[0];
    if (best) out[e.exerciseId] = { kg: best.kg, reps: best.reps, date };
  }
  return out;
}

const dayBefore = (d: string) => new Date(Date.parse(d) - 86400000).toISOString().slice(0, 10);

export type FinishInput = {
  userId: string;
  gymId: string | null;
  log: WorkoutLog;
  summary: ReturnType<typeof summarize>;
};

/** Enregistre la séance. Renvoie false si le réseau ou Supabase a échoué (à réessayer). */
export async function saveWorkout(supabase: SupabaseClient, { userId, gymId, log, summary }: FinishInput) {
  const compact = log.exercises.map((e) => ({
    id: e.exerciseId,
    n: e.name,
    s: e.sets.filter((s) => s.done).map((s) => [s.kg, s.reps]),
  }));

  // 0. Calcul par le serveur (avenx_record_workout) : XP, records et plafonds anti-triche.
  const { data: rpc, error: rpcErr } = await supabase.rpc("avenx_record_workout", {
    p_session_id: log.sessionId,
    p_started_at: new Date(log.startedAt).toISOString(),
    p_minutes: summary.minutes,
    p_gym_id: gymId,
    p_program_id: log.programId,
    p_focus: log.focus,
    p_log: compact,
  });
  if (!rpcErr) return Boolean((rpc as { ok?: boolean } | null)?.ok) || (rpc as { reason?: string } | null)?.reason === "empty";
  // Fonction pas encore installée : on garde l'ancien enregistrement côté client.
  if (rpcErr.code !== "PGRST202" && rpcErr.code !== "42883") return false;

  const date = new Date(log.startedAt).toISOString().slice(0, 10);

  // 1. XP (clé unique : une même séance n'est jamais comptée deux fois).
  const sourceId = `workout:${userId}:${log.sessionId}:${log.startedAt}`;
  const { data: existing, error: readErr } = await supabase
    .from("xp_events")
    .select("id")
    .eq("user_id", userId)
    .eq("source_id", sourceId)
    .maybeSingle();
  if (readErr) return false;
  if (existing) return true;
  const { error: xpErr } = await supabase.from("xp_events").insert({
    user_id: userId,
    source: "workout_completed",
    source_id: sourceId,
    xp_amount: summary.xp,
    metadata: {
      app: "web",
      performed_date: date,
      session_id: log.sessionId,
      focus: log.focus,
      program_id: log.programId,
      gym_id: gymId,
      spot_id: gymId ? `gym:${gymId}` : null,
      was_completed: true,
      minutes: summary.minutes,
      sets: summary.sets,
      volume_kg: summary.volume,
      records: summary.records.length,
      log: compact,
    },
  });
  if (xpErr) return false;

  // workout_sessions n'est pas rempli : spot_id y est obligatoire et ne peut désigner qu'un spot, pas une salle.

  // 3. Progression : XP, nombre de séances et série de jours.
  const { data: prog } = await supabase
    .from("user_progress")
    .select("xp_total, workouts_completed, current_streak, last_workout_date")
    .eq("user_id", userId)
    .maybeSingle();
  const last = prog?.last_workout_date ?? null;
  const streak =
    last === date ? Math.max(1, prog?.current_streak ?? 1) : last === dayBefore(date) ? (prog?.current_streak ?? 0) + 1 : 1;
  const xpTotal = (prog?.xp_total ?? 0) + summary.xp;
  const workouts = (prog?.workouts_completed ?? 0) + 1;
  await supabase.from("user_progress").upsert(
    {
      user_id: userId,
      xp_total: xpTotal,
      workouts_completed: workouts,
      current_streak: streak,
      last_workout_date: date > (last ?? "") ? date : last,
      duration_seconds: summary.minutes * 60,
    },
    { onConflict: "user_id" },
  );
  await supabase
    .from("public_profiles")
    .update({ total_xp: xpTotal, sessions_count: workouts, current_streak: streak })
    .eq("user_id", userId);

  return true;
}

// ---------- Stockage local (hors ligne) ----------

const LIVE = "avenx_live";
const PENDING = "avenx_pending";
const BESTS = "avenx_bests";
const REST = "avenx_live_rest";

function read<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(k: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(v));
  } catch {
    // stockage plein ou bloqué : la séance reste en mémoire
  }
}

export const loadLive = () => read<WorkoutLog | null>(LIVE, null);
export const storeLive = (log: WorkoutLog | null) => write(LIVE, log);
export type LiveRest = { until: number; total: number };
export const loadRest = () => read<LiveRest | null>(REST, null);
export const storeRest = (r: LiveRest | null) => write(REST, r);

/** Séance en cours encore valable (lancée il y a moins de 6 h), pour la barre de reprise. */
export function activeLive(now: number) {
  const log = loadLive();
  if (!log || log.started === false || now - log.startedAt > 6 * 3600 * 1000) return null;
  return log;
}

/** Adresse qui rouvre la séance en plein écran. */
export function liveHref(log: WorkoutLog) {
  if (log.programId) return `/app/seance?p=${encodeURIComponent(log.programId)}&s=${encodeURIComponent(log.sessionId)}`;
  if (log.sessionId.startsWith("perso-")) return `/app/seance/perso/lancer?t=${encodeURIComponent(log.sessionId.slice(6))}`;
  return "/app/training";
}

export const loadPending = () => read<FinishInput[]>(PENDING, []);
export const storePending = (list: FinishInput[]) => write(PENDING, list.length ? list : null);
export const loadLocalBests = () => read<PreviousBest>(BESTS, {});
export function rememberBests(b: PreviousBest) {
  write(BESTS, { ...loadLocalBests(), ...b });
}

/** Renvoie les séances restées en attente (réseau coupé à la fin d'une séance). */
export async function flushPending(supabase: SupabaseClient) {
  const list = loadPending();
  if (!list.length) return 0;
  const left: FinishInput[] = [];
  for (const item of list) {
    const ok = await saveWorkout(supabase, item).catch(() => false);
    if (!ok) left.push(item);
  }
  storePending(left);
  return list.length - left.length;
}
