import type { SupabaseClient } from "@supabase/supabase-js";
import { isoWeek, parisDate, weekBounds } from "@/lib/game/competition";
import { PATTERNS, PICKS, POOL, rewardOf, type Cadence, type Flavor, type Metric, type PoolItem } from "@/lib/challenges/pool";

/**
 * Défis tournants : 3 du jour + 3 de la semaine tirés dans la banque (lib/challenges/pool.ts).
 * Le tirage est fixe pour un athlète et une période (même résultat sur tous ses appareils),
 * change à minuit et le lundi, et écarte ce qui est sorti les jours ou la semaine d'avant.
 * La progression est lue sur les séances enregistrées ; la base revérifie tout à la validation.
 */

export type RotatingMission = {
  key: string;
  cadence: Cadence;
  title: string;
  description: string;
  unit: string;
  target: number;
  progress: number;
  xp: number;
  tier: number;
  periodKey: string;
  claimed: boolean;
};

export type Rotation = {
  daily: RotatingMission[];
  weekly: RotatingMission[];
  /** Heures avant les prochains défis du jour. */
  hoursToReset: number;
  /** Jours avant les prochains défis de la semaine. */
  daysToReset: number;
};

type Athlete = {
  userId: string;
  level: string | null;
  goal: string | null;
  /** Tous les objectifs (3 au maximum) ; à défaut, l'objectif principal seul. */
  goals?: string[];
  equipment: string[];
  /** Matériel de tous les lieux choisis (voir gearFor) ; à défaut, equipment. */
  gear?: string[];
  workoutsCompleted: number;
};

const goalsOf = (a: Athlete) => (a.goals?.length ? a.goals : a.goal ? [a.goal] : []);

// ---------- Palier de l'athlète ----------

const LEVEL_ORDER: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2, expert: 3 };

export function rotationTier(level: string | null, lifetimeSessions: number) {
  let t = LEVEL_ORDER[level ?? ""] ?? 0;
  if (lifetimeSessions >= 100) t += 1;
  else if (lifetimeSessions < 8) t -= 1;
  return Math.max(0, Math.min(3, t));
}

// ---------- Tirage ----------

/** FNV-1a : nombre stable entre 0 et 1 pour une graine donnée. */
function hash01(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) + 1) / 4294967297;
}

const GOAL_FLAVOR: Record<string, Partial<Record<Flavor, number>>> = {
  calisthenics_skills: { street: 2.5, core: 1.3 },
  strength: { muscu: 2, street: 1.3 },
  muscle_gain: { muscu: 2.2 },
  endurance: { cardio: 2.2, any: 1.3 },
  fat_loss: { cardio: 2, any: 1.3 },
  mobility: { core: 2.5, any: 1.2 },
};

const METRIC_GROUP: Partial<Record<Metric, string>> = {
  minutes: "time",
  best_minutes: "time",
  sets: "sets",
  best_sets: "sets",
  variety: "variety",
  best_exercises: "variety",
  workouts: "sessions",
  days: "sessions",
};
/** Deux défis d'une même famille ne sortent pas ensemble (ex. deux défis pompes). */
const familyOf = (p: PoolItem) => p.pattern ?? METRIC_GROUP[p.metric] ?? p.metric;

function eligible(a: Athlete, cadence: Cadence) {
  const has = new Set(a.gear ?? a.equipment);
  return POOL.filter((p) => p.cadence === cadence && (!p.needs || has.size === 0 || p.needs.some((n) => has.has(n))));
}

function weightOf(p: PoolItem, a: Athlete) {
  // Plusieurs objectifs : chaque famille de défis prend le meilleur coup de pouce parmi eux.
  const boost = Math.max(1, ...goalsOf(a).map((g) => GOAL_FLAVOR[g]?.[p.flavor] ?? 1));
  return p.flavor === "any" ? Math.max(1, boost) : boost;
}

/** Tirage pondéré sans remise (méthode u^(1/poids)), une seule fois par famille. */
function draw(a: Athlete, cadence: Cadence, period: string, avoid: Set<string>) {
  const ranked = eligible(a, cadence)
    .map((p) => ({ p, score: Math.pow(hash01(`${a.userId}|${period}|${p.key}`), 1 / weightOf(p, a)) }))
    .sort((x, y) => y.score - x.score);
  const out: PoolItem[] = [];
  const families = new Set<string>();
  for (const pass of [true, false]) {
    for (const { p } of ranked) {
      if (out.length >= PICKS[cadence]) break;
      if (out.includes(p) || families.has(familyOf(p))) continue;
      if (pass && avoid.has(p.key)) continue;
      out.push(p);
      families.add(familyOf(p));
    }
  }
  return out;
}

const shiftDate = (date: string, days: number) => new Date(new Date(`${date}T12:00:00Z`).getTime() + days * 86400e3).toISOString().slice(0, 10);

/**
 * Tirage d'une période en écartant ce qui est sorti aux 2 périodes d'avant (elles-mêmes calculées
 * de la même façon, sur quelques niveaux : au-delà, l'écart éventuel est sans importance).
 */
function drawWithHistory(a: Athlete, cadence: Cadence, date: string, depth: number): PoolItem[] {
  const step = cadence === "daily" ? 1 : 7;
  const period = (d: string) => (cadence === "daily" ? d : isoWeek(d));
  const avoid =
    depth <= 0
      ? new Set<string>()
      : new Set([1, 2].flatMap((n) => drawWithHistory(a, cadence, shiftDate(date, -n * step), depth - 1).map((p) => p.key)));
  return draw(a, cadence, period(date), avoid);
}

export function pickRotation(a: Athlete, today = parisDate()) {
  return { daily: drawWithHistory(a, "daily", today, 3), weekly: drawWithHistory(a, "weekly", today, 3) };
}

// ---------- Progression ----------

type XpRow = { source: string; source_id: string | null; xp_amount: number | null; created_at: string; metadata: Record<string, unknown> | null };
type LogEntry = { id?: string; n?: string; s?: [number | null, number][] };

export type PeriodData = {
  workouts: { date: string; hour: number; minutes: number; place: string | null; records: number; log: LogEntry[] }[];
  feedbacks: string[];
  xp: { date: string; amount: number }[];
};

const hourFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" });
const regexCache = new Map<string, RegExp>();
const matcher = (key: keyof typeof PATTERNS) => {
  if (!regexCache.has(key)) regexCache.set(key, new RegExp(PATTERNS[key], "i"));
  return regexCache.get(key)!;
};
const repsOf = (s: [number | null, number]) => Math.min(100, Math.max(0, Math.round(Number(s?.[1]) || 0)));
const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());

/** Même calcul que avenx_claim_rotation côté base. */
export function measure(p: PoolItem, data: PeriodData, start: string, end: string) {
  const inRange = (date: string) => date >= start && date <= end;
  const ws = data.workouts.filter((x) => inRange(x.date));
  const sets = (x: (typeof ws)[number]) => x.log.flatMap((e) => (Array.isArray(e.s) ? e.s : []));
  const re = p.pattern ? matcher(p.pattern) : null;
  const matching = (x: (typeof ws)[number]) =>
    x.log.filter((e) => re?.test(`${e.id ?? ""} ${e.n ?? ""}`.toLowerCase())).flatMap((e) => (Array.isArray(e.s) ? e.s : []));
  const max = (xs: number[]) => xs.reduce((m, v) => Math.max(m, v), 0);
  const sum = (xs: number[]) => xs.reduce((m, v) => m + v, 0);

  switch (p.metric) {
    case "workouts":
      return ws.length;
    case "days":
      return new Set(ws.map((x) => x.date)).size;
    case "reps":
      return sum(ws.flatMap(sets).map(repsOf));
    case "sets":
      return ws.flatMap(sets).length;
    case "minutes":
      return sum(ws.map((x) => x.minutes));
    case "best_minutes":
      return max(ws.map((x) => x.minutes));
    case "best_sets":
      return max(ws.map((x) => sets(x).length));
    case "best_exercises":
      return max(ws.map((x) => x.log.filter((e) => Array.isArray(e.s) && e.s.length > 0).length));
    case "variety":
      return new Set(ws.flatMap((x) => x.log.map((e) => e.id ?? e.n ?? ""))).size;
    case "ex_reps":
      return sum(ws.flatMap(matching).map(repsOf));
    case "ex_sets":
      return ws.flatMap(matching).length;
    case "best_ex_reps":
      return max(ws.flatMap(matching).map(repsOf));
    case "places":
      return new Set(ws.map((x) => x.place).filter(Boolean)).size;
    case "morning":
      return ws.filter((x) => x.hour < 10).length;
    case "evening":
      return ws.filter((x) => x.hour >= 19).length;
    case "weekend":
      return ws.filter((x) => isWeekend(x.date)).length;
    case "feedback":
      return data.feedbacks.filter(inRange).length;
    case "xp":
      return sum(data.xp.filter((x) => inRange(x.date)).map((x) => x.amount));
    case "records":
      return sum(ws.map((x) => x.records));
  }
}

// ---------- Chargement ----------

/** null tant que la banque n'est pas en base (migration pas encore appliquée). */
export async function getRotation(supabase: SupabaseClient, a: Athlete, now = new Date()): Promise<Rotation | null> {
  const today = parisDate(now);
  const week = weekBounds(today);
  const since = new Date(`${week.start}T00:00:00Z`).getTime() - 86400e3;
  const [pool, xp, fb] = await Promise.all([
    supabase.from("avenx_challenge_pool").select("key").limit(1),
    supabase
      .from("xp_events")
      .select("source, source_id, xp_amount, created_at, metadata")
      .eq("user_id", a.userId)
      .gte("created_at", new Date(since).toISOString())
      .order("created_at", { ascending: false })
      .limit(500),
    supabase.from("workout_feedbacks").select("created_at").eq("user_id", a.userId).gte("created_at", new Date(since).toISOString()),
  ]);
  if (pool.error) return null;

  const rows = (xp.data ?? []) as XpRow[];
  const claimed = new Set(rows.filter((r) => r.source === "challenge_completed" && r.source_id).map((r) => String(r.source_id)));
  const data: PeriodData = {
    workouts: rows
      .filter((r) => r.source === "workout_completed")
      .map((r) => {
        const m = r.metadata ?? {};
        return {
          date: String(m.performed_date ?? parisDate(new Date(r.created_at))),
          hour: Number(hourFmt.format(new Date(r.created_at))),
          minutes: Math.min(600, Math.max(0, Number(m.minutes) || 0)),
          place: (m.gym_id as string) || (m.spot_id as string) || null,
          records: Number(m.records) || 0,
          log: Array.isArray(m.log) ? (m.log as LogEntry[]) : [],
        };
      }),
    feedbacks: (fb.data ?? []).map((f) => parisDate(new Date(f.created_at))),
    xp: rows.filter((r) => r.source !== "challenge_completed").map((r) => ({ date: parisDate(new Date(r.created_at)), amount: r.xp_amount ?? 0 })),
  };

  const tier = rotationTier(a.level, a.workoutsCompleted);
  const picks = pickRotation(a, today);
  const build = (p: PoolItem): RotatingMission => {
    const daily = p.cadence === "daily";
    const periodKey = daily ? today : isoWeek(today);
    const target = p.targets[tier];
    const progress = measure(p, data, daily ? today : week.start, daily ? today : week.end);
    return {
      key: p.key,
      cadence: p.cadence,
      title: p.title,
      description: p.description.replace("{n}", String(target)),
      unit: p.unit,
      target,
      progress: Math.min(progress, target),
      xp: rewardOf(p, tier),
      tier,
      periodKey,
      claimed: claimed.has(`rotation:${p.key}:${periodKey}`),
    };
  };

  const parisHour = Number(hourFmt.format(now));
  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
  return {
    daily: picks.daily.map(build),
    weekly: picks.weekly.map(build),
    hoursToReset: Math.max(1, 24 - parisHour),
    daysToReset: 7 - weekday,
  };
}

/** Validation : la base recalcule la progression et crédite l'XP (avenx_claim_rotation). */
export async function claimRotation(supabase: SupabaseClient, m: Pick<RotatingMission, "key" | "tier">) {
  const { data, error } = await supabase.rpc("avenx_claim_rotation", { p_key: m.key, p_tier: m.tier });
  if (error) return { ok: false, xp: 0, reason: error.code === "PGRST202" || error.code === "42883" ? "pending" : "error" };
  const r = (data ?? {}) as { ok?: boolean; xp?: number; reason?: string; duplicate?: boolean };
  return { ok: Boolean(r.ok), xp: r.xp ?? 0, reason: r.reason };
}
