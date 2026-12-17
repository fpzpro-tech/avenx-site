import { PremiumGate } from "@/components/app/PremiumGate";
import { getPremium } from "@/lib/premium/access";
import { Challenges } from "@/components/app/Challenges";
import { coachChallenges, loadChallengeContext } from "@/lib/challenges/coach";
import { getRotation } from "@/lib/challenges/rotation";
import { getCommunityChallenges, isOver, progressOf, timeLeft } from "@/lib/challenges/community";
import { getAthlete } from "@/lib/game/profile";
import { publicLabel } from "@/lib/spots/community";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Défis" };

type Props = { searchParams: Promise<{ vue?: string }> };

export default async function DefisPage({ searchParams }: Props) {
  if (!(await getPremium()).premium) {
    return (
      <main className="screen">
        <div className="screen-title rise">
          <h1>Défis</h1>
        </div>
        <PremiumGate feature="defis" />
      </main>
    );
  }
  const vue = (await searchParams).vue === "communaute" ? "communaute" : "coach";
  const a = (await getAthlete())!;
  const supabase = await createClient();
  const [ctx, community, label, rotation] = await Promise.all([
    loadChallengeContext(supabase, a),
    getCommunityChallenges(supabase, a.userId),
    publicLabel(supabase, a.userId, a.username),
    getRotation(supabase, a),
  ]);
  // Avec les défis tournants, le coach garde seulement ses défis de progression.
  const coach = coachChallenges(ctx.coach).filter((c) => !rotation || c.cadence === "ai_progression");
  const rotating = rotation ? [...rotation.daily, ...rotation.weekly] : [];
  const withMine = community.map((c) => ({
    ...c,
    myProgress: c.mine ? Math.min(c.target, c.mine.completed ? c.target : progressOf(c, c.mine.joinedAt, c.mine.endsAt, ctx.progress)) : 0,
    left: c.mine ? timeLeft(c.mine.endsAt) : null,
    expired: c.mine ? isOver(c.mine.endsAt) : false,
  }));
  const done = coach.filter((c) => c.progress >= c.target).length + rotating.filter((m) => m.claimed).length;
  const total = coach.length + rotating.length;

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Défis</h1>
        <span className="g-tag">
          {done}/{total} {rotation ? "réussis" : "du coach"}
        </span>
      </div>
      <Challenges userId={a.userId} label={label} coach={coach} rotation={rotation} community={withMine} tab={vue} />
    </main>
  );
}
