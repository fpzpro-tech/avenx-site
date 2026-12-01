import type { SupabaseClient } from "@supabase/supabase-js";
import type { TodayItem } from "@/components/app/TodaySession";
import { parisDate } from "@/lib/game/competition";
import { addDays, placeSessions } from "@/lib/training/calendar";
import { readProgram, type ProgramSession } from "@/lib/training/generate";
import { DAY_NAMES, customToSession, daysLabel, estimateMinutes, type CustomSession } from "@/lib/training/session";

/** Jours et dates à l'heure de Paris (le serveur tourne en UTC). */

/** 0 = lundi … 6 = dimanche, à Paris. */
export function parisWeekday(now = new Date()) {
  return (new Date(`${parisDate(now)}T12:00:00Z`).getUTCDay() + 6) % 7;
}

const month = (d: Date) => new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(d);

/** « Mardi 1er décembre » pour une date AAAA-MM-JJ. */
export function dayLabelOf(key: string) {
  const d = new Date(`${key}T12:00:00Z`);
  const day = d.getUTCDate();
  return `${DAY_NAMES[(d.getUTCDay() + 6) % 7]} ${day === 1 ? "1er" : day} ${month(d)}`;
}

/** « Mardi 1er décembre », à Paris. */
export function parisTodayLabel(now = new Date()) {
  return dayLabelOf(parisDate(now));
}

/** La semaine en cours à Paris, du lundi au dimanche : numéro du jour et libellé complet. */
export function parisWeek(now = new Date()) {
  const today = parisDate(now);
  const monday = addDays(today, -parisWeekday(now));
  const keys = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return {
    today: parisWeekday(now),
    dom: keys.map((k) => Number(k.slice(8, 10))),
    labels: keys.map(dayLabelOf),
  };
}

export type WeekInfo = ReturnType<typeof parisWeek>;

/** Jour de la semaine (0 = lundi) de chaque séance du programme, comme dans le calendrier. */
export function sessionWeekdays(sessions: ProgramSession[]) {
  const slots = placeSessions(sessions);
  return sessions.map((s) => slots.indexOf(s));
}

/**
 * Séance du programme à faire : celle prévue aujourd'hui si elle n'est pas déjà faite aujourd'hui,
 * sinon la suivante de la dernière faite, sinon la prochaine prévue dans la semaine.
 */
export function chooseSessionIndex(sessions: ProgramSession[], last: { id: string | null; today: boolean }, now = new Date()) {
  if (!sessions.length) return 0;
  const wd = sessionWeekdays(sessions);
  const today = parisWeekday(now);
  const planned = wd.indexOf(today);
  if (planned >= 0 && !(last.today && sessions[planned].sessionId === last.id)) return planned;
  const at = sessions.findIndex((x) => x.sessionId === last.id);
  if (at >= 0) return (at + 1) % sessions.length;
  const next = wd.map((d, i) => ({ d: (d - today + 7) % 7, i })).filter((x) => x.d > 0).sort((a, b) => a.d - b.d)[0];
  return next ? next.i : 0;
}

/** Dernière séance terminée qui correspond au filtre, et si elle a été faite aujourd'hui (Paris). */
async function lastDone(supabase: SupabaseClient, userId: string, filter: { programId?: string; perso?: boolean }, now = new Date()) {
  let q = supabase.from("xp_events").select("metadata, created_at").eq("user_id", userId).eq("source", "workout_completed");
  if (filter.programId) q = q.eq("metadata->>program_id", filter.programId);
  if (filter.perso) q = q.like("metadata->>session_id", "perso-%");
  const { data } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle();
  const id = (data?.metadata as { session_id?: string } | null)?.session_id ?? null;
  return { id, today: !!data?.created_at && parisDate(new Date(data.created_at)) === parisDate(now) };
}

export type CoachToday = { programId: string; session: ProgramSession; minutes: number; href: string; weekday: number };

/** Séance du coach du jour (dernier programme), pour l'accueil. */
export async function getCoachToday(supabase: SupabaseClient, userId: string): Promise<CoachToday | null> {
  const { data: program } = await supabase
    .from("ai_weekly_programs")
    .select("id, program_json")
    .eq("user_id", userId)
    .order("week_number", { ascending: false })
    .order("generated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const parsed = program ? readProgram(program.program_json) : null;
  if (!program || !parsed?.sessions.length) return null;
  const i = chooseSessionIndex(parsed.sessions, await lastDone(supabase, userId, { programId: String(program.id) }));
  const session = parsed.sessions[i];
  return {
    programId: String(program.id),
    session,
    weekday: sessionWeekdays(parsed.sessions)[i],
    minutes: session.estimatedMinutes || estimateMinutes(session),
    href: `/app/seance?p=${program.id}&s=${encodeURIComponent(session.sessionId)}`,
  };
}

/** Index de la séance du programme à ouvrir dans Training. */
export async function getProgramStart(supabase: SupabaseClient, userId: string, programId: string, sessions: ProgramSession[]) {
  return chooseSessionIndex(sessions, await lastDone(supabase, userId, { programId }));
}

/**
 * Séances perso pour la carte « Séance du jour » : celle prévue aujourd'hui (jour choisi à la création)
 * si elle n'est pas déjà faite aujourd'hui, sinon la suivante de la dernière faite.
 */
export async function getPersoToday(supabase: SupabaseClient, userId: string, custom: CustomSession[], now = new Date()) {
  const last = await lastDone(supabase, userId, { perso: true }, now);
  const lastId = String(last.id ?? "").replace(/^perso-/, "");
  const wd = parisWeekday(now);
  const planned = custom.findIndex((c) => (c.days ?? []).includes(wd) && !(last.today && c.id === lastId));
  const at = custom.findIndex((c) => c.id === lastId);
  const start = planned >= 0 ? planned : at >= 0 ? (at + 1) % custom.length : 0;
  const items: TodayItem[] = custom.map((c) => ({
    id: c.id,
    name: c.name || "Ma séance",
    exercises: c.items.length,
    sets: c.items.reduce((n, it) => n + it.sets, 0),
    minutes: estimateMinutes(customToSession(c)),
    days: daysLabel(c.days),
    planned: (c.days ?? []).includes(wd),
    preview: c.items
      .slice(0, 4)
      .map((it) => `${it.name} ${it.sets}×${it.reps}${it.kg ? ` · ${it.kg} kg` : ""}`)
      .join(" — "),
  }));
  return { items, start };
}
