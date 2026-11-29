import { RankEmblem } from "@/components/game/RankEmblem";
import { progressFromXp } from "@/lib/game/levels";
import { getAthlete } from "@/lib/game/profile";
import { createClient } from "@/lib/supabase/server";

const nf = new Intl.NumberFormat("fr-FR");

function Crown() {
  return (
    <svg className="crown" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 34 5 14l11 9 8-13 8 13 11-9-3 20z" />
      <path d="M8 40h32" strokeLinecap="round" />
    </svg>
  );
}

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
  const king = rows[0];

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Social</h1>
        <span className="g-tag" style={{ ["--rank" as string]: "var(--gold-2)" }}>
          Saison 01
        </span>
      </div>

      <section className="g-panel crown-card rise">
        <p className="g-mono g-muted">Saison 01 · Hall of Fame</p>
        <Crown />
        <h2>King of AVENX</h2>
        {king ? (
          <>
            <p className="who">{king.username}</p>
            <p className="xp">{nf.format(king.total_xp ?? 0)} XP</p>
            <p className="g-mono g-muted">Numéro 1 du classement général</p>
          </>
        ) : (
          <p className="g-muted">Le trône est libre. Termine des séances pour le prendre.</p>
        )}
        <p className="motto">Ta salle. Ton territoire. Ta légende.</p>
      </section>

      <section className="rise">
        <div className="g-panel-head">
          <h2>Classement</h2>
          <span className="g-mono g-muted">France · XP</span>
        </div>
        {rows.length === 0 ? (
          <p className="g-muted">Le classement se remplit avec les premières séances.</p>
        ) : (
          <ol className="board">
            {rows.map((r, i) => {
              const p = progressFromXp(r.total_xp ?? 0);
              return (
                <li key={r.user_id} className={`${i === 0 ? "top" : ""}${r.user_id === me.userId ? " me" : ""}`}>
                  <span className="board-pos">{String(i + 1).padStart(2, "0")}</span>
                  <RankEmblem rank={p.rank} size={32} />
                  <span className="board-name">{r.username}</span>
                  <span className="board-xp">{nf.format(r.total_xp ?? 0)}</span>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section className="g-panel pad locked rise">
        <p className="g-kicker pink">Training partners</p>
        <h2 className="g-title" style={{ fontSize: 30, margin: "6px 0 8px" }}>
          Trouve ton binôme
        </h2>
        <p className="g-muted">
          Swipe des athlètes de ta salle selon le niveau, l&apos;objectif et les horaires. King &amp; Queen de ta salle,
          Gym Wars entre salles et équipes arrivent ensuite.
        </p>
      </section>
    </main>
  );
}
