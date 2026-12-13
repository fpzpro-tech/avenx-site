import { PremiumGate } from "@/components/app/PremiumGate";
import { getPremium } from "@/lib/premium/access";
import Link from "next/link";
import { CoachChat } from "@/components/app/CoachChat";
import { assess, fromProfileRow } from "@/lib/coach/assessment";
import type { AICoachChatContext, RecoveryLevel } from "@/lib/coach/chat";
import { loadWeeklyReview } from "@/lib/coach/review";
import { getAthlete } from "@/lib/game/profile";
import { readProgram } from "@/lib/training/generate";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Coach" };

type Props = { searchParams: Promise<{ vue?: string; s?: string }> };

const fmtDay = (key: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${key}T12:00:00Z`));

export default async function CoachPage({ searchParams }: Props) {
  const [{ premium }, a, sp] = await Promise.all([getPremium(), getAthlete().then((x) => x!), searchParams]);
  if (!premium) {
    return (
      <main className="screen">
        <div className="screen-title rise">
          <h1>Coach</h1>
        </div>
        <PremiumGate feature="coach" />
      </main>
    );
  }
  const chat = sp.vue === "chat";
  const weeksAgo = sp.s === "prev" ? 1 : 0;
  const supabase = await createClient();
  const [{ data: row }, { data: prog }, { data: fbs }] = await Promise.all([
    supabase.from("user_profile").select("*").eq("user_id", a.userId).maybeSingle(),
    supabase.from("ai_weekly_programs").select("program_json").eq("user_id", a.userId).order("week_number", { ascending: false }).order("generated_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("workout_feedbacks").select("coach_message, adaptation_summary").eq("user_id", a.userId).order("created_at", { ascending: false }).limit(4),
  ]);
  const r = row?.training_experience ? assess(fromProfileRow(row), a.workoutsCompleted) : null;
  const recovery: RecoveryLevel = row?.recovery_level === "poor" || row?.recovery_level === "good" ? row.recovery_level : "average";
  const review = await loadWeeklyReview(supabase, a, { weeksAgo, preparationScore: r?.score ?? 0, recovery: row?.recovery_level ?? null });

  const session = readProgram(prog?.program_json)?.sessions[0] ?? null;
  const adaptationLines = (fbs ?? []).flatMap((f) => {
    const bullets = (f.adaptation_summary as { bullets?: string[] } | null)?.bullets ?? [];
    return bullets.length ? [bullets.slice(0, 2).join(" ")] : f.coach_message ? [String(f.coach_message)] : [];
  });
  const context: AICoachChatContext = {
    workoutTitle: session?.focus ?? null,
    workoutFocusSummary: session ? session.mainBlock.slice(0, 3).map((x) => x.name).join(", ") : null,
    adaptationSummaryLines: adaptationLines,
    recoveryLevel: recovery,
    declaredLevel: a.level ?? "beginner",
    sessionsThisWeek: weeksAgo === 0 ? review.metrics.completedSessions : undefined,
    targetSessionsPerWeek: a.sessionsPerWeek ?? undefined,
    preparationBandLabel: r ? r.band : null,
    coachNoteSnippet: r?.coachMessage ?? null,
  };

  const m = review.metrics;
  const maxLoad = Math.max(1, ...review.muscleLoad.map((x) => x.loadScore));

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Coach</h1>
        <span className="g-tag">{chat ? "Discussion" : `Semaine du ${fmtDay(review.weekStartDateKey)}`}</span>
      </div>

      <nav className="g-panel seg rise" aria-label="Vue">
        <Link href="/app/training/coach" replace className={chat ? "" : "on"} prefetch>
          Bilan hebdo
        </Link>
        <Link href="/app/training/coach?vue=chat" replace className={chat ? "on" : ""} prefetch>
          Discussion
        </Link>
      </nav>

      {chat ? (
        <CoachChat context={context} />
      ) : (
        <>
          <section className="g-panel pad g-bracket wr-hero rise">
            <div className="bilan-ring" style={{ ["--p" as string]: review.weeklyPerformanceScore }}>
              <b>{review.weeklyPerformanceScore}</b>
              <small>/100</small>
            </div>
            <div>
              <p className="g-kicker gold">Score de la semaine</p>
              <h2>{review.headline}</h2>
              <p className="g-muted">{review.subhead}</p>
            </div>
          </section>

          <section className="g-panel pad rise">
            <div className="wr-strip" aria-label="Jours d'entraînement">
              {review.consistencyStrip.map((d) => (
                <span key={d.dateKey} className={`${d.trained ? "on" : ""}${d.today ? " today" : ""}`} title={d.dateKey}>
                  <i />
                  {d.label}
                </span>
              ))}
            </div>
            <div className="fr-stats">
              <p>
                <b>
                  {m.completedSessions}/{m.plannedSessions}
                </b>
                <small>séances</small>
              </p>
              <p>
                <b>{m.xpGainedWeek}</b>
                <small>XP gagnés</small>
              </p>
              <p>
                <b>{m.aiAdaptationsCount}</b>
                <small>adaptations</small>
              </p>
            </div>
          </section>

          <section className="g-panel pad rise">
            <p className="g-kicker">Ce que le coach retient</p>
            <ul className="sk-coach">
              {review.insights.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>

          {review.muscleLoad.length > 0 && (
            <section className="g-panel pad rise">
              <p className="g-kicker">Volume par muscle (séries)</p>
              <ul className="wr-load">
                {review.muscleLoad.slice(0, 7).map((x) => (
                  <li key={x.label}>
                    <span>{x.label}</span>
                    <div className="fig-bar thin">
                      <span style={{ width: `${Math.round((x.loadScore / maxLoad) * 100)}%` }} />
                    </div>
                    <em>{x.loadScore}</em>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rise">
            <div className="g-panel-head">
              <h2>Semaine prochaine</h2>
            </div>
            <ul className="meet-list">
              {review.nextWeekRecommendations.map((rec) => (
                <li key={rec.kind} className="g-panel wr-rec">
                  <b>{rec.title}</b>
                  <small>{rec.detail}</small>
                </li>
              ))}
            </ul>
          </section>

          <div className="gm-actions rise">
            <Link className="g-btn ghost" href={weeksAgo ? "/app/training/coach" : "/app/training/coach?s=prev"} replace>
              {weeksAgo ? "Cette semaine" : "Semaine dernière"}
            </Link>
            <Link className="g-btn gold" href="/app/training/coach?vue=chat" replace>
              Parler au coach
            </Link>
          </div>
        </>
      )}
    </main>
  );
}
