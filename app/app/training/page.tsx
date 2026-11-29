import { getAthlete } from "@/lib/game/profile";
import { parseWeeklyProgram } from "@/lib/game/program";
import { createClient } from "@/lib/supabase/server";

export default async function TrainingPage() {
  const a = (await getAthlete())!;
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_weekly_programs")
    .select("week_number, program_json, generated_at")
    .eq("user_id", a.userId)
    .order("week_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  const program = data ? parseWeeklyProgram(data.program_json) : null;

  return (
    <>
      <h1 className="ax-page-title">Training</h1>

      {program && program.days.length > 0 ? (
        <section className="ax-section">
          <p className="ax-kicker">Programme IA · semaine {data!.week_number}</p>
          <h2>{program.title ?? "Ton programme de la semaine"}</h2>
          <ol className="ax-days">
            {program.days.map((d, i) => (
              <li key={i} className="ax-card">
                <strong>{d.title}</strong>
                {d.focus && <span className="ax-muted"> · {d.focus}</span>}
                {d.exercises.length > 0 && <p className="ax-muted ax-ex">{d.exercises.slice(0, 6).join(" · ")}</p>}
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section className="ax-card ax-empty">
          <h2>Ton programme arrive</h2>
          <p className="ax-muted">
            Bientôt, tu cocheras les appareils de ta salle et le coach IA d&apos;AVENX construira un programme qui
            n&apos;utilise que ce que tu as sous la main. Si tu as déjà un programme dans l&apos;app iPhone, il
            s&apos;affichera ici automatiquement.
          </p>
        </section>
      )}

      <section className="ax-card ax-empty">
        <h2>Suivi de séance</h2>
        <p className="ax-muted">
          Charges, répétitions, RPE, minuteur de repos et records, avec sauvegarde même sans réseau. C&apos;est une
          des prochaines étapes.
        </p>
      </section>
    </>
  );
}
