/**
 * Calendrier d'entraînement, repris de l'app iPhone (trainingCalendarService) : la semaine du programme
 * jour par jour, séances faites ou manquées, report conseillé, prochaine séance, encouragement de série.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { parisDate, weekBounds } from "@/lib/game/competition";
import { readProgram, type ProgramSession } from "@/lib/training/generate";

export type DayStatus = "rest" | "planned_upcoming" | "planned_today" | "completed" | "missed" | "extra";

export type CalendarDay = {
  weekdayIndex: number;
  dateKey: string;
  dayLabel: string;
  status: DayStatus;
  workoutTitle: string | null;
  workoutDetail: string | null;
  sessionId: string | null;
  xpDayTotal: number;
  adapted: boolean;
};

export type CalendarWeek = {
  start: string;
  weekRangeLabel: string;
  days: CalendarDay[];
  streakDays: number;
  sessionsPerWeek: number;
  doneCount: number;
  lightenNextSessionHint: boolean;
  deferSuggestion: string | null;
  streakEncouragementLine: string | null;
  nextSession: { dateKey: string; dayLabel: string; title: string | null; sessionId: string | null } | null;
  programId: string | null;
  isCurrent: boolean;
};

const DAY_NAMES = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
export const addDays = (key: string, n: number) => new Date(new Date(`${key}T12:00:00Z`).getTime() + n * 86400e3).toISOString().slice(0, 10);

function weekRangeLabel(start: string, end: string) {
  const f = (k: string, year = false) =>
    new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(`${k}T12:00:00Z`));
  return `${f(start)} – ${f(end, true)}`;
}

/** Place chaque séance du programme sur son jour (« Lundi », « Jeudi »…), sinon dans l'ordre sur les jours libres. */
export function placeSessions(sessions: ProgramSession[]): (ProgramSession | null)[] {
  const slots: (ProgramSession | null)[] = Array(7).fill(null);
  const rest: ProgramSession[] = [];
  for (const s of sessions) {
    const i = DAY_NAMES.findIndex((d) => norm(s.dayLabel).startsWith(norm(d).slice(0, 3)));
    if (i >= 0 && !slots[i]) slots[i] = s;
    else rest.push(s);
  }
  for (const s of rest) {
    const free = slots.findIndex((x, i) => !x && i % 2 === 0) >= 0 ? slots.findIndex((x, i) => !x && i % 2 === 0) : slots.findIndex((x) => !x);
    if (free >= 0) slots[free] = s;
  }
  return slots;
}

function buildDeferSuggestion(days: CalendarDay[]) {
  const missedIdx = days.findIndex((d) => d.status === "missed");
  if (missedIdx < 0) return null;
  const next = days.find((d, i) => i > missedIdx && (d.status === "planned_today" || d.status === "planned_upcoming") && d.workoutTitle);
  if (!next) return "Séance manquée : calme le rythme cette semaine et reprends sur le prochain créneau prévu.";
  return `Séance manquée (${days[missedIdx].dayLabel.toLowerCase()}) : reporte-la vers ${next.dayLabel.toLowerCase()} pour garder une progression propre sans doubler le volume.`;
}

function buildStreakLine(streakDays: number, hasMissed: boolean) {
  if (hasMissed || streakDays < 2) return null;
  if (streakDays >= 14) return `Série solide : ${streakDays} jours. Garde la régularité, pas le forcing.`;
  if (streakDays >= 7) return `Série de ${streakDays} jours : continue sur le même tempo.`;
  return `Série de ${streakDays} jours : une séance courte vaut mieux que zéro.`;
}

type XpRow = { xp_amount: number | null; created_at: string; metadata: Record<string, unknown> | null };

export async function loadCalendarWeek(
  supabase: SupabaseClient,
  a: { userId: string; streak: number; sessionsPerWeek: number | null },
  offsetWeeks: number,
  now = new Date(),
): Promise<CalendarWeek> {
  const today = parisDate(now);
  const start = addDays(weekBounds(today).start, offsetWeeks * 7);
  const end = addDays(start, 6);
  const [prog, xp, fb] = await Promise.all([
    supabase
      .from("ai_weekly_programs")
      .select("id, program_json")
      .eq("user_id", a.userId)
      .order("week_number", { ascending: false })
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("xp_events")
      .select("xp_amount, created_at, metadata")
      .eq("user_id", a.userId)
      .eq("source", "workout_completed")
      .gte("created_at", `${addDays(start, -1)}T00:00:00Z`)
      .lte("created_at", `${addDays(end, 1)}T23:59:59Z`),
    supabase.from("workout_feedbacks").select("effort_rating").eq("user_id", a.userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const parsed = readProgram(prog.data?.program_json);
  const slots = placeSessions(parsed?.sessions ?? []);
  const adaptations = ((prog.data?.program_json as { adaptations?: { at?: string; after?: string }[] } | null)?.adaptations ?? []).filter(
    (x) => x.at && parisDate(new Date(x.at)) <= end,
  );

  const byDate = new Map<string, { xp: number; title: string | null; sessionId: string | null }>();
  for (const r of (xp.data ?? []) as XpRow[]) {
    const k = String(r.metadata?.performed_date ?? parisDate(new Date(r.created_at)));
    if (k < start || k > end) continue;
    const prev = byDate.get(k);
    byDate.set(k, {
      xp: (prev?.xp ?? 0) + Math.max(0, r.xp_amount ?? 0),
      title: prev?.title ?? (r.metadata?.focus ? String(r.metadata.focus) : null),
      sessionId: prev?.sessionId ?? (r.metadata?.session_id ? String(r.metadata.session_id) : null),
    });
  }

  const days: CalendarDay[] = slots.map((s, i) => {
    const dateKey = addDays(start, i);
    const done = byDate.get(dateKey);
    let status: DayStatus;
    if (!s) status = done ? "extra" : "rest";
    else if (done) status = "completed";
    else if (dateKey < today) status = "missed";
    else if (dateKey === today) status = "planned_today";
    else status = "planned_upcoming";
    return {
      weekdayIndex: i,
      dateKey,
      dayLabel: DAY_NAMES[i],
      status,
      workoutTitle: s ? s.focus || `Séance ${i + 1}` : done?.title ?? null,
      workoutDetail: s ? s.mainBlock.slice(0, 3).map((x) => x.name).join(" · ") : null,
      sessionId: s?.sessionId ?? null,
      xpDayTotal: done?.xp ?? 0,
      adapted: Boolean(s && adaptations.some((x) => x.after !== s.sessionId)),
    };
  });

  const next = days.find((d) => d.status === "planned_today") ?? days.find((d) => d.status === "planned_upcoming") ?? null;
  const rating = fb.data?.effort_rating ?? null;
  return {
    start,
    weekRangeLabel: weekRangeLabel(start, end),
    days,
    streakDays: Math.max(0, a.streak),
    sessionsPerWeek: Math.max(1, a.sessionsPerWeek ?? (slots.filter(Boolean).length || 3)),
    doneCount: days.filter((d) => d.status === "completed" || d.status === "extra").length,
    lightenNextSessionHint: offsetWeeks === 0 && (rating === "a_bit_hard" || rating === "really_too_hard"),
    deferSuggestion: offsetWeeks <= 0 ? buildDeferSuggestion(days) : null,
    streakEncouragementLine: offsetWeeks === 0 ? buildStreakLine(a.streak, days.some((d) => d.status === "missed")) : null,
    nextSession: next ? { dateKey: next.dateKey, dayLabel: next.dayLabel, title: next.workoutTitle, sessionId: next.sessionId } : null,
    programId: prog.data?.id ? String(prog.data.id) : null,
    isCurrent: offsetWeeks === 0,
  };
}
