import { progressFromXp } from "@/lib/game/levels";
import { getAthlete } from "@/lib/game/profile";
import { createClient } from "@/lib/supabase/server";

const nf = new Intl.NumberFormat("fr-FR");

export default async function SocialPage() {
  const me = (await getAthlete())!;
  const supabase = await createClient();
  const { data } = await supabase
    .from("public_profiles")
    .select("user_id, username, total_xp")
    .eq("is_public", true)
    .not("username", "is", null)
    .order("total_xp", { ascending: false })
    .limit(20);

  const rows = data ?? [];

  return (
    <>
      <h1 className="ax-page-title">Social</h1>
      <section className="ax-section">
        <p className="ax-kicker">Classement général · XP</p>
        <h2>Les athlètes AVENX</h2>
        {rows.length === 0 ? (
          <p className="ax-muted">Le classement se remplit avec les premières séances. Sois le premier.</p>
        ) : (
          <ol className="ax-board">
            {rows.map((r, i) => {
              const p = progressFromXp(r.total_xp ?? 0);
              return (
                <li key={r.user_id} className={r.user_id === me.userId ? "me" : ""} style={{ ["--rank" as string]: p.rank.color }}>
                  <span className="ax-pos">{i + 1}</span>
                  <span className="ax-name">{r.username}</span>
                  <span className="ax-chip">{p.rank.name} {p.level}</span>
                  <span className="ax-mono">{nf.format(r.total_xp ?? 0)} XP</span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
      <section className="ax-card ax-empty">
        <h2>Bientôt</h2>
        <p className="ax-muted">Fil d&apos;activité, King &amp; Queen de ta salle, partenaires d&apos;entraînement et équipes.</p>
      </section>
    </>
  );
}
