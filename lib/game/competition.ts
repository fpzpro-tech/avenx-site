import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Compétition : King & Queen of the Gym, missions et carrière (trophées).
 * Le classement d'une salle est calculé dans Supabase (fonction avenx_gym_board),
 * car un athlète ne peut pas lire les séances des autres (RLS).
 */

export type BoardEntry = {
  rank: number;
  username: string;
  avatar_url: string | null;
  total_xp: number;
  score: number;
  days: number;
  records: number;
  is_self: boolean;
  category: "king" | "queen" | null;
  parts: { progression: number; regularite: number; performance: number; challenges: number; communaute: number };
};

export type GymBoard = {
  month: string;
  count: number;
  entries: BoardEntry[];
  self: BoardEntry | null;
  king: BoardEntry | null;
  queen: BoardEntry | null;
};

export type HallEntry = { month: string; king: BoardEntry | null; queen: BoardEntry | null; leader: BoardEntry | null };

export const SCORE_PARTS: { key: keyof BoardEntry["parts"]; label: string; max: number }[] = [
  { key: "progression", label: "Progression", max: 300 },
  { key: "regularite", label: "Régularité", max: 250 },
  { key: "performance", label: "Performance", max: 200 },
  { key: "challenges", label: "Missions", max: 150 },
  { key: "communaute", label: "Communauté", max: 100 },
];

/** null : fonction pas encore installée dans Supabase (ou réseau indisponible). */
export async function getGymBoard(supabase: SupabaseClient, gymId: string, month?: string): Promise<GymBoard | null> {
  const { data, error } = await supabase.rpc("avenx_gym_board", { p_gym: gymId, p_month: month ?? null, p_limit: 50 });
  if (error || !data) return null;
  return data as GymBoard;
}

export async function getHallOfFame(supabase: SupabaseClient, gymId: string): Promise<HallEntry[] | null> {
  const { data, error } = await supabase.rpc("avenx_gym_hall_of_fame", { p_gym: gymId, p_months: 6 });
  if (error || !Array.isArray(data)) return null;
  return data as HallEntry[];
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[(m || 1) - 1]} ${y}`;
};

/** Jours restants avant la remise en jeu des titres (fin du mois, heure de Paris). */
export function daysLeftInMonth(now = new Date()) {
  const d = parisDate(now);
  const [y, m, day] = d.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return last - day + 1;
}

// ---------- Dates (heure de Paris) ----------

export function parisDate(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
}

/** Semaine ISO au format de l'app native : 2026-W48. */
export function isoWeek(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const year = d.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week = 1 + Math.round(((d.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

export function weekBounds(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  const start = new Date(d.getTime() - day * 86400000).toISOString().slice(0, 10);
  const end = new Date(d.getTime() + (6 - day) * 86400000).toISOString().slice(0, 10);
  return { start, end };
}

// ---------- Carrière : tout l'historique de séances de l'athlète ----------

type WorkoutMeta = {
  performed_date?: string;
  session_id?: string;
  program_id?: string;
  gym_id?: string | null;
  spot_id?: string | null;
  records?: number;
  log?: { id: string; s: [number | null, number][] }[];
};

export type Career = {
  workouts: { date: string; records: number; reps: number; place: string | null; sessionId: string | null; programId: string | null }[];
  challengesDone: Set<string>;
};

export async function getCareer(supabase: SupabaseClient, userId: string): Promise<Career> {
  const { data } = await supabase
    .from("xp_events")
    .select("source, source_id, metadata, created_at")
    .eq("user_id", userId)
    .in("source", ["workout_completed", "challenge_completed"])
    .order("created_at", { ascending: false })
    .limit(1000);
  const workouts: Career["workouts"] = [];
  const challengesDone = new Set<string>();
  for (const row of data ?? []) {
    if (row.source === "challenge_completed") {
      if (row.source_id) challengesDone.add(String(row.source_id));
      continue;
    }
    const m = (row.metadata ?? {}) as WorkoutMeta;
    const reps = (Array.isArray(m.log) ? m.log : []).reduce(
      (n, e) => n + (Array.isArray(e.s) ? e.s.reduce((k, s) => k + (Number(s?.[1]) || 0), 0) : 0),
      0,
    );
    workouts.push({
      date: m.performed_date ?? parisDate(new Date(String(row.created_at))),
      records: Number(m.records) || 0,
      reps,
      place: m.gym_id ? `gym:${m.gym_id}` : (m.spot_id ?? null),
      sessionId: m.session_id ?? null,
      programId: m.program_id ?? null,
    });
  }
  return { workouts, challengesDone };
}

// ---------- Missions (table challenges, partagée avec l'app native) ----------

export type Mission = {
  id: string;
  type: "daily" | "weekly";
  title: string;
  description: string;
  metric: string;
  target: number;
  progress: number;
  rewardXp: number;
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  claimed: boolean;
};

type ChallengeRow = {
  id: string;
  type: string;
  title: string;
  description: string | null;
  metric: string;
  target_value: number;
  reward_xp: number;
};

export async function getMissions(supabase: SupabaseClient, career: Career): Promise<Mission[]> {
  const { data } = await supabase
    .from("challenges")
    .select("id, type, title, description, metric, target_value, reward_xp")
    .eq("active", true)
    .in("type", ["daily", "weekly"]);
  const today = parisDate();
  const week = weekBounds(today);
  return ((data ?? []) as ChallengeRow[])
    .filter((c) => c.metric === "workouts" || c.metric === "reps")
    .map((c) => {
      const daily = c.type === "daily";
      const periodKey = daily ? today : isoWeek(today);
      const inPeriod = career.workouts.filter((w) => (daily ? w.date === today : w.date >= week.start && w.date <= week.end));
      const progress = c.metric === "workouts" ? inPeriod.length : inPeriod.reduce((n, w) => n + w.reps, 0);
      return {
        id: c.id,
        type: daily ? "daily" : "weekly",
        title: c.title,
        description: c.description ?? "",
        metric: c.metric,
        target: c.target_value,
        progress: Math.min(progress, c.target_value),
        rewardXp: c.reward_xp,
        periodKey,
        periodStart: daily ? today : week.start,
        periodEnd: daily ? today : week.end,
        claimed: career.challengesDone.has(`challenge:${c.id}:${periodKey}`),
      } satisfies Mission;
    })
    .sort((a, b) => (a.type === b.type ? a.target - b.target : a.type === "daily" ? -1 : 1));
}

/** Récupère la récompense d'une mission réussie (même format que l'app native). */
export async function claimMission(supabase: SupabaseClient, userId: string, m: Mission) {
  // La base vérifie elle-même la progression (avenx_claim_challenge).
  const { data: rpc, error: rpcErr } = await supabase.rpc("avenx_claim_challenge", { p_challenge_id: m.id });
  if (!rpcErr) return Boolean((rpc as { ok?: boolean } | null)?.ok);
  if (rpcErr.code !== "PGRST202" && rpcErr.code !== "42883") return false;

  const sourceId = `challenge:${m.id}:${m.periodKey}`;
  const { error } = await supabase.from("xp_events").insert({
    user_id: userId,
    source: "challenge_completed",
    source_id: sourceId,
    xp_amount: m.rewardXp,
    metadata: { app: "web", challenge_id: m.id, period_key: m.periodKey },
  });
  // 23505 : déjà récupérée (autre appareil), on considère que c'est bon.
  if (error && error.code !== "23505") return false;
  if (error) return true;

  await supabase.from("user_challenges").upsert(
    {
      user_id: userId,
      challenge_id: m.id,
      progress: m.progress,
      completed: true,
      completed_at: new Date().toISOString(),
      period_key: m.periodKey,
      period_start: m.periodStart,
      period_end: m.periodEnd,
    },
    { onConflict: "user_id,challenge_id" },
  );
  const { data: prog } = await supabase.from("user_progress").select("xp_total").eq("user_id", userId).maybeSingle();
  const xp = (prog?.xp_total ?? 0) + m.rewardXp;
  await supabase.from("user_progress").upsert({ user_id: userId, xp_total: xp }, { onConflict: "user_id" });
  await supabase.from("public_profiles").update({ total_xp: xp }).eq("user_id", userId);
  return true;
}

// ---------- Trophées ----------

export type Rarity = "commun" | "rare" | "épique" | "légendaire" | "mythique";
export type Trophy = { name: string; desc: string; rarity: Rarity; unlocked: boolean; progress?: string };

export function computeTrophies(input: {
  career: Career;
  level: number;
  streak: number;
  sessionsPerWeek: number | null;
  programSessions: { programId: string; count: number } | null;
  wasChampion: boolean;
}): Trophy[] {
  const { career, level, streak } = input;
  const w = career.workouts;
  const total = w.length;
  const records = w.reduce((n, x) => n + x.records, 0);
  const places = new Set(w.map((x) => x.place).filter(Boolean)).size;
  const byMonth = new Map<string, { n: number; rec: number }>();
  for (const x of w) {
    const k = x.date.slice(0, 7);
    const v = byMonth.get(k) ?? { n: 0, rec: 0 };
    v.n += 1;
    v.rec += x.records;
    byMonth.set(k, v);
  }
  const monthlyGoal = Math.max(4, (input.sessionsPerWeek ?? 3) * 4);
  const bestMonth = Math.max(0, ...[...byMonth.values()].map((v) => v.n));
  const bestRecMonth = Math.max(0, ...[...byMonth.values()].map((v) => v.rec));
  const p = input.programSessions;
  const programDone = p
    ? new Set(w.filter((x) => x.programId === p.programId).map((x) => x.sessionId)).size
    : 0;

  return [
    { name: "Premier pas", desc: "Termine ta première séance", rarity: "commun", unlocked: total >= 1 },
    { name: "En feu", desc: "3 jours d'affilée", rarity: "commun", unlocked: streak >= 3, progress: `${Math.min(streak, 3)}/3` },
    { name: "Iron Beast", desc: "Bats un record personnel", rarity: "rare", unlocked: records >= 1 },
    {
      name: "Unstoppable",
      desc: `Atteins ton objectif du mois (${monthlyGoal} séances)`,
      rarity: "rare",
      unlocked: bestMonth >= monthlyGoal,
      progress: `${Math.min(bestMonth, monthlyGoal)}/${monthlyGoal}`,
    },
    {
      name: "Sniper",
      desc: "Fais toutes les séances d'une semaine de programme",
      rarity: "épique",
      unlocked: !!p && p.count > 0 && programDone >= p.count,
      progress: p ? `${Math.min(programDone, p.count)}/${p.count}` : undefined,
    },
    { name: "Rising Star", desc: "5 records en un mois", rarity: "épique", unlocked: bestRecMonth >= 5, progress: `${Math.min(bestRecMonth, 5)}/5` },
    { name: "Explorer", desc: "Entraîne-toi dans 10 salles ou spots", rarity: "épique", unlocked: places >= 10, progress: `${Math.min(places, 10)}/10` },
    { name: "Gym King", desc: "Termine un mois numéro 1 de ta salle", rarity: "légendaire", unlocked: input.wasChampion },
    { name: "Legend", desc: "100 séances terminées", rarity: "légendaire", unlocked: total >= 100, progress: `${Math.min(total, 100)}/100` },
    { name: "Immortal", desc: "Atteins le niveau 100", rarity: "mythique", unlocked: level >= 100, progress: `${Math.min(level, 100)}/100` },
  ];
}
