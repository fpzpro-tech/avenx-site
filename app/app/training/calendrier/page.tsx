import { PremiumGate } from "@/components/app/PremiumGate";
import { getPremium } from "@/lib/premium/access";
import Link from "next/link";
import { getAthlete } from "@/lib/game/profile";
import { loadCalendarWeek, type DayStatus } from "@/lib/training/calendar";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Calendrier" };

type Props = { searchParams: Promise<{ w?: string }> };

const STATUS: Record<DayStatus, { label: string; tone: string }> = {
  rest: { label: "Repos", tone: "rest" },
  planned_upcoming: { label: "Prévue", tone: "up" },
  planned_today: { label: "Aujourd'hui", tone: "today" },
  completed: { label: "Faite", tone: "done" },
  missed: { label: "Manquée", tone: "missed" },
  extra: { label: "Bonus", tone: "done" },
};

const fmt = (k: string) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${k}T12:00:00Z`));

export default async function CalendrierPage({ searchParams }: Props) {
  const [{ premium }, a, sp] = await Promise.all([getPremium(), getAthlete().then((x) => x!), searchParams]);
  if (!premium) {
    return (
      <main className="screen">
        <div className="screen-title rise">
          <h1>Calendrier</h1>
        </div>
        <PremiumGate feature="calendar" />
      </main>
    );
  }
  const w = Math.max(-12, Math.min(4, Math.trunc(Number(sp.w) || 0)));
  const week = await loadCalendarWeek(await createClient(), a, w);
  const href = (n: number) => (n === 0 ? "/app/training/calendrier" : `/app/training/calendrier?w=${n}`);
  const planned = week.days.filter((d) => d.status !== "rest" && d.status !== "extra").length;

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Calendrier</h1>
        <span className="g-tag">
          {week.doneCount}/{planned || week.sessionsPerWeek} séances
        </span>
      </div>

      <section className="g-panel pad cal-head rise">
        <Link href={href(w - 1)} replace className="cal-nav" aria-label="Semaine précédente" prefetch>
          ‹
        </Link>
        <div>
          <p className="g-kicker gold">{week.isCurrent ? "Semaine en cours" : w < 0 ? `Il y a ${-w} semaine${w < -1 ? "s" : ""}` : `Dans ${w} semaine${w > 1 ? "s" : ""}`}</p>
          <h2>{week.weekRangeLabel}</h2>
        </div>
        <Link href={href(w + 1)} replace className="cal-nav" aria-label="Semaine suivante" prefetch>
          ›
        </Link>
      </section>

      {week.isCurrent && (
        <section className="g-panel pad cal-streak rise">
          <div>
            <b>{week.streakDays}</b>
            <small>j · série</small>
          </div>
          <p>{week.streakEncouragementLine ?? (week.streakDays ? "Chaque séance prolonge ta série." : "Démarre ta série aujourd'hui.")}</p>
        </section>
      )}

      {week.nextSession && week.isCurrent && (
        <Link
          href={week.programId && week.nextSession.sessionId ? `/app/seance?p=${week.programId}&s=${encodeURIComponent(week.nextSession.sessionId)}` : "/app/training"}
          className="g-panel pad fig-cta rise"
        >
          <span>
            <span className="g-kicker gold">Prochaine séance · {week.nextSession.dayLabel.toLowerCase()} {fmt(week.nextSession.dateKey)}</span>
            <b>{week.nextSession.title}</b>
          </span>
          <span aria-hidden>›</span>
        </Link>
      )}

      {week.lightenNextSessionHint && (
        <p className="fr-notice">Ta dernière séance était dure : le coach allège la prochaine. Garde des répétitions propres.</p>
      )}
      {week.deferSuggestion && <p className="fr-notice cal-defer">{week.deferSuggestion}</p>}

      <ol className="cal-days rise">
        {week.days.map((d) => {
          const st = STATUS[d.status];
          return (
            <li key={d.dateKey} className={`g-panel cal-day ${st.tone}`}>
              <span className="cal-date">
                <b>{d.dayLabel.slice(0, 3)}</b>
                <small>{fmt(d.dateKey)}</small>
              </span>
              <div className="cal-body">
                <strong>{d.workoutTitle ?? (d.status === "rest" ? "Récupération et mobilité" : "Séance")}</strong>
                {d.workoutDetail && <small>{d.workoutDetail}</small>}
              </div>
              <div className="cal-side">
                <span className="cal-badge">{st.label}</span>
                {d.xpDayTotal > 0 ? <em>+{d.xpDayTotal} XP</em> : d.adapted && d.status !== "rest" ? <em className="ad">Adaptée</em> : null}
              </div>
            </li>
          );
        })}
      </ol>

      {!week.programId && (
        <section className="g-panel pad g-bracket rise">
          <p className="g-kicker gold">Pas encore de programme</p>
          <p className="g-muted" style={{ margin: "6px 0 12px" }}>
            Fais ton bilan et crée ta semaine : tes séances apparaîtront ici, jour par jour.
          </p>
          <Link className="g-btn gold" href="/app/training">
            Créer ma semaine
          </Link>
        </section>
      )}
    </main>
  );
}
