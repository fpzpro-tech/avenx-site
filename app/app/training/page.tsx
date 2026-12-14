import Link from "next/link";
import { ProgramEditor } from "@/components/app/ProgramEditor";
import { MachineIcon } from "@/components/game/MachineIcon";
import { PremiumGate } from "@/components/app/PremiumGate";
import { getAthlete } from "@/lib/game/profile";
import { getPremium } from "@/lib/premium/access";
import { EQUIPMENT_BY_ID } from "@/lib/training/equipment";
import { readProgram, type CoachInput } from "@/lib/training/generate";
import { assess, fromProfileRow } from "@/lib/coach/assessment";
import { HEALTH_KEY, readHealth } from "@/lib/coach/health";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { TodaySession } from "@/components/app/TodaySession";
import { getPersoToday, getProgramStart, parisTodayLabel, parisWeek } from "@/lib/training/today";
import { CUSTOM_KEY, parseCustom } from "@/lib/training/session";

export const metadata = { title: "Training" };

export default async function TrainingPage() {
  // Toutes les lectures indépendantes partent en même temps : avant, elles s'enchaînaient une par une.
  const [a, { premium }, supabase, user] = await Promise.all([getAthlete().then((x) => x!), getPremium(), createClient(), getAuthUser()]);
  const custom = parseCustom(user?.user_metadata?.[CUSTOM_KEY]).filter((c) => c.items.length > 0);
  const [{ data }, { data: row }, perso] = await Promise.all([
    supabase
      .from("ai_weekly_programs")
      .select("id, week_number, program_json")
      .eq("user_id", a.userId)
      .order("week_number", { ascending: false })
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Bilan fait (sur le web ou l'iPhone) : l'historique sportif est renseigné.
    supabase.from("user_profile").select("*").eq("user_id", a.userId).maybeSingle(),
    custom.length ? getPersoToday(supabase, a.userId, custom) : Promise.resolve(null),
  ]);
  const r = row?.training_experience ? assess(fromProfileRow(row), a.workoutsCompleted) : null;
  // Gêne décrite librement dans le bilan (« Autre ») : exclusions et avis médical.
  const health = r?.limitations.includes("other") ? readHealth(user?.user_metadata?.[HEALTH_KEY]) : null;
  const coach: CoachInput | null =
    r && premium
      ? {
          realLevel: r.realLevel,
          score: r.score,
          frequency: r.frequency,
          intensity: r.intensity,
          minutes: r.minutes,
          limitations: [...new Set([...r.limitations, ...(health?.zones ?? [])])],
          message: r.coachMessage,
          exclude: health?.exclude ?? [],
          medical: health?.medical ?? false,
          advice: health?.advice,
        }
      : null;
  const parsed = data ? readProgram(data.program_json) : null;
  const current =
    data && parsed && parsed.sessions.length
      ? {
          id: String(data.id),
          weekNumber: data.week_number ?? 1,
          raw: data.program_json,
          ...parsed,
        }
      : null;
  // Ouvre le programme sur la séance du jour (Paris), et montre en premier la séance perso du jour.
  const startDay = current ? await getProgramStart(supabase, a.userId, current.id, current.sessions) : 0;
  const today = parisTodayLabel();
  const arsenal = a.equipment.map((id) => EQUIPMENT_BY_ID.get(id)).filter((e) => e !== undefined);

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Training</h1>
        <span className="g-tag">Coach</span>
      </div>

      {perso && <TodaySession items={perso.items} start={perso.start} coach={null} today={today} inTraining />}

      <ProgramEditor
        key={current?.id ?? "none"}
        userId={a.userId}
        goal={a.goal}
        goals={a.goals}
        level={a.level}
        sessionsPerWeek={a.sessionsPerWeek}
        equipment={a.gear}
        coach={coach}
        current={current}
        premium={premium}
        week={parisWeek()}
        startDay={startDay}
      />

      <Link href="/app/seance/perso" className="g-panel pad fig-cta rise">
        <span>
          <span className="g-kicker gold">Mes séances perso</span>
          <b>Tu as déjà ta séance ? Rentre tes exercices, séries, reps, charges, repos et tempo</b>
        </span>
        <span aria-hidden>›</span>
      </Link>

      {premium ? (
        <>
          <Link href="/app/training/coach" prefetch className="g-panel pad fig-cta rise">
            <span>
              <span className="g-kicker gold">Bilan de la semaine &amp; coach</span>
              <b>Ton score hebdo, ce que le coach retient, et ses réponses à tes questions</b>
            </span>
            <span aria-hidden>›</span>
          </Link>

          <Link href="/app/training/figures" prefetch className="g-panel pad fig-cta rise">
            <span>
              <span className="g-kicker gold">Figures &amp; compétences</span>
              <b>Human flag, planche, muscle-up, front lever…</b>
            </span>
            <span aria-hidden>›</span>
          </Link>
        </>
      ) : (
        <>
          <PremiumGate feature="coach" compact />
          <PremiumGate feature="figures" compact />
        </>
      )}

      <section className="rise">
        <div className="g-panel-head">
          <h2>Arsenal de ta salle</h2>
          {arsenal.length > 0 && (
            <Link href="/app/training/arsenal" className="g-link g-mono">
              {arsenal.length} appareils · modifier
            </Link>
          )}
        </div>
        {arsenal.length ? (
          <div className="machines">
            {arsenal.slice(0, 9).map((m) => (
              <div key={m.id} className="g-panel machine">
                <MachineIcon id={m.icon} />
                <span>{m.name}</span>
              </div>
            ))}
          </div>
        ) : (
          <Link href="/app/training/arsenal" className="g-panel pad empty-arsenal">
            <span className="g-kicker">0 appareil</span>
            <span>Touche pour cocher les machines, haltères et barres de ta salle.</span>
          </Link>
        )}
      </section>

      <section className="g-panel pad rise">
        <p className="g-kicker">Mode séance</p>
        <p className="g-muted" style={{ marginTop: 6 }}>
          Pendant la séance, note tes charges et répétitions à chaque série. Le minuteur de repos se lance tout seul, ta charge de la
          dernière fois s&apos;affiche, et chaque record rapporte de l&apos;XP. Sans réseau, la séance est gardée sur ton téléphone et
          envoyée au retour de la connexion.
        </p>
      </section>
    </main>
  );
}
