import { redirect } from "next/navigation";
import { LiveSession } from "@/components/app/LiveSession";
import { getAthlete } from "@/lib/game/profile";
import { getPremium } from "@/lib/premium/access";
import { parisTodayLabel } from "@/lib/training/today";
import { oneRm, type PreviousBest } from "@/lib/training/live";
import { CUSTOM_KEY, customToSession, parseCustom } from "@/lib/training/session";
import { createClient } from "@/lib/supabase/server";
import { swapAvoid } from "@/lib/training/swap";

export const metadata = { title: "Séance en cours" };

type Compact = { id: string; s: [number | null, number][] };

export default async function LancerPersoPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const a = (await getAthlete())!;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const custom = parseCustom(user?.user_metadata?.[CUSTOM_KEY]).find((c) => c.id === t);
  if (!custom || custom.items.length === 0) redirect("/app/seance/perso");

  const [{ data: history }, { data: profileRow }] = await Promise.all([
    supabase
      .from("xp_events")
      .select("metadata, created_at")
      .eq("user_id", a.userId)
      .eq("source", "workout_completed")
      .order("created_at", { ascending: false })
      .limit(40),
    supabase.from("user_profile").select("*").eq("user_id", a.userId).maybeSingle(),
  ]);
  const previous: PreviousBest = {};
  for (const row of history ?? []) {
    const m = (row.metadata ?? {}) as { log?: Compact[]; performed_date?: string };
    const date = m.performed_date ?? String(row.created_at).slice(0, 10);
    for (const e of Array.isArray(m.log) ? m.log : []) {
      for (const [kg, reps] of Array.isArray(e.s) ? e.s : []) {
        const cur = previous[e.id];
        if (!cur || (cur.date === date && oneRm(kg, reps) > oneRm(cur.kg, cur.reps))) previous[e.id] = { kg, reps, date };
      }
    }
  }

  return (
    <main className="screen">
      <LiveSession
        userId={a.userId}
        gymId={a.gym?.id ?? null}
        programId={null}
        session={customToSession(custom)}
        previous={previous}
        equipment={a.equipment}
        level={a.level}
        avoid={swapAvoid(profileRow, a.healthRaw)}
        premium={(await getPremium()).premium}
        today={parisTodayLabel()}
      />
    </main>
  );
}
