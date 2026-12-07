import { PremiumGate } from "@/components/app/PremiumGate";
import { getPremium } from "@/lib/premium/access";
import { CoachAssessment } from "@/components/app/CoachAssessment";
import { BASIC_EQUIPMENT, fromProfileRow } from "@/lib/coach/assessment";
import { HEALTH_KEY, readHealth } from "@/lib/coach/health";
import { getAthlete } from "@/lib/game/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Bilan de forme · AVENX" };

const BASIC = new Set(BASIC_EQUIPMENT.map((e) => e.value));

export default async function BilanPage() {
  if (!(await getPremium()).premium) {
    return (
      <main className="screen">
        <div className="screen-title rise">
          <h1>Bilan de forme</h1>
        </div>
        <PremiumGate feature="bilan" />
      </main>
    );
  }
  const a = (await getAthlete())!;
  const supabase = await createClient();
  const [{ data: row }, { data: last }, { data: auth }] = await Promise.all([
    supabase.from("user_profile").select("*").eq("user_id", a.userId).maybeSingle(),
    supabase.from("ai_weekly_programs").select("week_number").eq("user_id", a.userId).order("week_number", { ascending: false }).limit(1).maybeSingle(),
    supabase.auth.getUser(),
  ]);
  const health = readHealth(auth.user?.user_metadata?.[HEALTH_KEY]);
  const initial = fromProfileRow(row, { trainingLocation: a.trainingLocation ?? "gym", limitationNote: health?.note ?? "" });

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Bilan de forme</h1>
        <span className="g-tag" style={{ ["--rank" as string]: "var(--gold-2)" }}>
          Coach
        </span>
      </div>
      <p className="g-muted rise" style={{ fontSize: 14 }}>
        Onze questions pour que le coach connaisse ton niveau réel, ta récupération et tes zones sensibles avant de
        construire ta semaine.
      </p>
      <CoachAssessment
        userId={a.userId}
        initial={initial}
        arsenalCount={a.equipment.filter((e) => !BASIC.has(e)).length}
        completedSessions={a.workoutsCompleted}
        lastWeek={last?.week_number ?? 0}
        initialHealth={health}
      />
    </main>
  );
}
