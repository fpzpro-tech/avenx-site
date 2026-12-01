import type { SupabaseClient } from "@supabase/supabase-js";
import { parisDate } from "@/lib/game/competition";
import { readProgram, type ProgramSession } from "@/lib/training/generate";
import { estimateMinutes } from "@/lib/training/session";

/** Jours et dates à l'heure de Paris (le serveur tourne en UTC). */

const DAY_NAMES = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

/** 0 = lundi … 6 = dimanche, à Paris. */
export function parisWeekday(now = new Date()) {
  return (new Date(`${parisDate(now)}T12:00:00Z`).getUTCDay() + 6) % 7;
}

/** « Mardi 1er décembre », à Paris. */
export function parisTodayLabel(now = new Date()) {
  const key = parisDate(now);
  const d = new Date(`${key}T12:00:00Z`);
  const day = d.getUTCDate();
  const month = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(d);
  return `${DAY_NAMES[parisWeekday(now)]} ${day === 1 ? "1er" : day} ${month}`;
}

/** Séance du programme à faire : celle prévue aujourd'hui si elle n'est pas déjà faite, sinon la suivante de la dernière faite. */
export function chooseSessionIndex(sessions: ProgramSession[], lastSessionId: string | null, now = new Date()) {
  const today = DAY_NAMES[parisWeekday(now)];
  const planned = sessions.findIndex((x) => norm(x.dayLabel).startsWith(norm(today).slice(0, 3)));
  if (planned >= 0 && sessions[planned].sessionId !== lastSessionId) return planned;
  const last = sessions.findIndex((x) => x.sessionId === lastSessionId);
  return last >= 0 ? (last + 1) % sessions.length : Math.max(0, planned);
}

export type CoachToday = { programId: string; session: ProgramSession; minutes: number; href: string };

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
  const { data: last } = await supabase
    .from("xp_events")
    .select("metadata")
    .eq("user_id", userId)
    .eq("source", "workout_completed")
    .eq("metadata->>program_id", String(program.id))
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const lastId = (last?.metadata as { session_id?: string } | null)?.session_id ?? null;
  const session = parsed.sessions[chooseSessionIndex(parsed.sessions, lastId)];
  return {
    programId: String(program.id),
    session,
    minutes: session.estimatedMinutes || estimateMinutes(session),
    href: `/app/seance?p=${program.id}&s=${encodeURIComponent(session.sessionId)}`,
  };
}
