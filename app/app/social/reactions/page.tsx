import Link from "next/link";
import { MarkReactionsSeen } from "@/components/app/MarkReactionsSeen";
import { activityNoun, getReactionsInbox } from "@/lib/social/reactions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Réactions · AVENX" };

const nf = new Intl.NumberFormat("fr-FR");

export default async function ReactionsPage() {
  const items = await getReactionsInbox(await createClient());
  const fresh = items.filter((i) => !i.seen).length;

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Réactions</h1>
        {fresh > 0 && <span className="g-tag">{fresh} nouvelle{fresh > 1 ? "s" : ""}</span>}
      </div>
      {fresh > 0 && <MarkReactionsSeen />}

      {items.length === 0 ? (
        <section className="g-panel pad rise">
          <p className="g-kicker gold">Rien pour l’instant</p>
          <p className="g-muted" style={{ marginTop: 6 }}>
            Valide une séance : elle apparaît sur ta carte dans « La communauté bouge » et les autres athlètes peuvent y réagir.
          </p>
          <Link href="/app/training" className="g-btn gold" style={{ marginTop: 12 }}>
            Lancer une séance
          </Link>
        </section>
      ) : (
        <ul className="react-inbox rise">
          {items.map((r) => (
            <li key={r.id} className={`g-panel${r.seen ? "" : " new"}`}>
              <span className="ri-emoji" aria-hidden>
                {r.emoji}
              </span>
              <p>
                {r.actor ? (
                  <Link href={`/app/athlete/${encodeURIComponent(r.actor)}`} className="g-link">
                    <b>{r.actor}</b>
                  </Link>
                ) : (
                  <b>Un athlète</b>
                )}{" "}
                a réagi {activityNoun(r.kind)}
                {r.label ? ` (${r.label})` : ""}
                <small>
                  {r.xp > 0 ? `+${nf.format(r.xp)} XP · ` : ""}
                  {r.ago}
                </small>
              </p>
              {r.seen ? (
                r.actorAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="ri-pic" src={r.actorAvatar} alt="" loading="lazy" />
                ) : (
                  <span />
                )
              ) : (
                <span className="ri-new">Nouveau</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
