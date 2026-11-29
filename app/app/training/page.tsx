import { FEATURED_MACHINES, MachineIcon } from "@/components/game/MachineIcon";
import { getAthlete } from "@/lib/game/profile";
import { parseWeeklyProgram } from "@/lib/game/program";
import { createClient } from "@/lib/supabase/server";

export default async function TrainingPage() {
  const a = (await getAthlete())!;
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_weekly_programs")
    .select("week_number, program_json")
    .eq("user_id", a.userId)
    .order("week_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  const program = data ? parseWeeklyProgram(data.program_json) : null;
  const hasProgram = Boolean(program && program.days.length);

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Training</h1>
        <span className="g-tag">Coach IA</span>
      </div>

      {hasProgram ? (
        <section className="rise">
          <div className="g-panel-head">
            <h2>{program!.title ?? "Programme de la semaine"}</h2>
            <span className="g-mono g-muted">Semaine {data!.week_number}</span>
          </div>
          <ol className="days">
            {program!.days.map((d, i) => (
              <li key={i} className="g-panel day">
                <span className="day-n">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <strong>{d.title}</strong>
                  {d.focus && <span className="g-muted"> · {d.focus}</span>}
                  {d.exercises.length > 0 && <p>{d.exercises.slice(0, 6).join(" · ")}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section className="g-panel pad g-bracket rise">
          <p className="g-kicker gold">Quête principale</p>
          <h2 className="g-title" style={{ fontSize: 34, margin: "6px 0 8px" }}>
            Forge ton programme
          </h2>
          <p className="g-muted">
            Coche les appareils de ta salle. Le coach IA construit ton programme uniquement avec ce que tu as sous
            la main, puis l&apos;adapte à chaque séance. Si tu as déjà un programme dans l&apos;app iPhone, il
            s&apos;affiche ici.
          </p>
        </section>
      )}

      <section className="rise">
        <div className="g-panel-head">
          <h2>Arsenal de ta salle</h2>
          <span className="g-mono g-muted">60+ appareils bientôt</span>
        </div>
        <div className="machines">
          {FEATURED_MACHINES.map((m) => (
            <div key={m.id} className="g-panel machine">
              <MachineIcon id={m.id} />
              <span>{m.name}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="g-panel pad locked rise">
        <p className="g-kicker">Mode séance</p>
        <h2 className="g-title" style={{ fontSize: 30, margin: "6px 0 8px" }}>
          Suivi en direct
        </h2>
        <p className="g-muted">
          Charges, répétitions, RPE, minuteur de repos, records et XP gagnée à chaque série. Même sans réseau, rien
          n&apos;est perdu.
        </p>
      </section>
    </main>
  );
}
