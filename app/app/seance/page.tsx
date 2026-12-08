import { redirect } from "next/navigation";
import { LiveSession } from "@/components/app/LiveSession";
import { getAthlete } from "@/lib/game/profile";
import { getPremium } from "@/lib/premium/access";
import { readProgram } from "@/lib/training/generate";
import { chooseSessionIndex, parisTodayLabel } from "@/lib/training/today";
import { parisDate } from "@/lib/game/competition";
import { oneRm, type PreviousBest } from "@/lib/training/live";
import { createClient } from "@/lib/supabase/server";
import { swapAvoid } from "@/lib/training/swap";

export const metadata = { title: "Séance en cours" };

type Compact = { id: string; n?: string; s: [number | null, number][] };

export default async function SeancePage({ searchParams }: { searchParams: Promise<{ p?: string; s?: string }> }) {
  const premiumP = getPremium();
  const [{ p, s }, a] = await Promise.all([searchParams, getAthlete().then((x) => x!)]);
  const supabase = await createClient();

  let query = supabase.from("ai_weekly_programs").select("id, program_json").eq("user_id", a.userId);
  query = p
    ? query.eq("id", p)
    : query.order("week_number", { ascending: false }).order("generated_at", { ascending: false });
  // Programme, dernières séances (records, prochaine séance) et zones sensibles du bilan
  // (pour remplacer un exercice) lus en même temps.
  const [{ data: program }, { data: history }, { data: profileRow }] = await Promise.all([
    query.limit(1).maybeSingle(),
    supabase
      .from("xp_events")
      .select("metadata, created_at")
      .eq("user_id", a.userId)
      .eq("source", "workout_completed")
      .order("created_at", { ascending: false })
      .limit(40),
    supabase.from("user_profile").select("*").eq("user_id", a.userId).maybeSingle(),
  ]);
  const parsed = program ? readProgram(program.program_json) : null;
  if (!program || !parsed?.sessions.length) redirect("/app/training");

  const previous: PreviousBest = {};
  let lastSession: { id: string | null; today: boolean } = { id: null, today: false };
  for (const row of history ?? []) {
    const m = (row.metadata ?? {}) as { log?: Compact[]; performed_date?: string; session_id?: string; program_id?: string };
    if (!lastSession.id && m.program_id === String(program.id) && m.session_id)
      lastSession = { id: m.session_id, today: parisDate(new Date(row.created_at)) === parisDate() };
    const date = m.performed_date ?? String(row.created_at).slice(0, 10);
    for (const e of Array.isArray(m.log) ? m.log : []) {
      for (const [kg, reps] of Array.isArray(e.s) ? e.s : []) {
        const cur = previous[e.id];
        // On garde la série la plus récente comme référence, et la meilleure de ce jour-là.
        if (!cur || (cur.date === date && oneRm(kg, reps) > oneRm(cur.kg, cur.reps))) previous[e.id] = { kg, reps, date };
      }
    }
  }

  const avoid = swapAvoid(profileRow, a.healthRaw, program.program_json);

  const sessions = parsed.sessions;
  let index = s ? sessions.findIndex((x) => x.sessionId === s) : -1;
  if (index < 0) index = chooseSessionIndex(sessions, lastSession);

  return (
    <main className="screen">
      <LiveSession
        userId={a.userId}
        gymId={a.gym?.id ?? null}
        programId={String(program.id)}
        session={sessions[index]}
        previous={previous}
        equipment={a.equipment}
        level={a.level}
        avoid={avoid}
        premium={(await premiumP).premium}
        today={parisTodayLabel()}
      />
    </main>
  );
}
