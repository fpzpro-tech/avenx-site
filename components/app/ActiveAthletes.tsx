import Link from "next/link";
import { activeLabel, type ActiveAthlete } from "@/lib/social/active";

/** Carrousel des athlètes actifs de la communauté (défilement horizontal, profil public au toucher). */
export function ActiveAthletes({ athletes, title = "Athlètes actifs" }: { athletes: ActiveAthlete[]; title?: string }) {
  return (
    <section className="rise" aria-label={title}>
      <div className="g-panel-head">
        <h2>{title}</h2>
        <Link href="/app/social/amis" className="g-link g-mono">
          Trouver des potes ›
        </Link>
      </div>
      <ul className="athletes-rail">
        {athletes.map((x) => (
          <li key={x.id}>
            <Link href={`/u/${encodeURIComponent(x.username)}`} className="g-panel athlete-card" style={{ ["--rank" as string]: x.rank.color }}>
              <span className="athlete-pic">
                {x.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={x.avatarUrl} alt="" loading="lazy" />
                ) : (
                  <span aria-hidden>{x.username.slice(0, 1).toUpperCase()}</span>
                )}
              </span>
              <b>{x.username}</b>
              <small className="g-mono">
                {x.rank.name} · Niv. {x.level}
              </small>
              <small className="athlete-meta">
                {x.streak > 0 ? `Série ${x.streak} j · ` : ""}
                {activeLabel(x.lastActive)}
              </small>
            </Link>
          </li>
        ))}
        <li>
          <Link href="/app/social/amis" className="g-panel athlete-card invite">
            <span className="athlete-pic">
              <span aria-hidden>+</span>
            </span>
            <b>Ta team ici</b>
            <small className="athlete-meta">Ajoute tes partenaires d’entraînement</small>
          </Link>
        </li>
      </ul>
    </section>
  );
}
