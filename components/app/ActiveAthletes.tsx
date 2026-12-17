import Link from "next/link";
import { Reactions } from "@/components/app/Reactions";
import { activeLabel, type ActiveAthlete } from "@/lib/social/active";
import { prem } from "@/lib/premium/members";
import { activityVerb } from "@/lib/social/reactions";
import { XpTicker } from "@/components/app/XpTicker";

const nf = new Intl.NumberFormat("fr-FR");

/**
 * Carrousel des athlètes actifs de la communauté (défilement horizontal, profil public au toucher).
 * Chaque carte montre l'XP de l'athlète, sa dernière activité et les réactions emoji.
 */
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
        {athletes.map((x) => {
          const act = x.activity;
          const fresh = act?.fresh ?? false;
          return (
            <li key={x.id}>
              <div className="g-panel athlete-card" style={{ ["--rank" as string]: x.rank.color }}>
                <Link href={`/app/athlete/${encodeURIComponent(x.username)}`} className="athlete-head">
                  <span className={prem("athlete-pic", x.premium)}>
                    {x.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={x.avatarUrl} alt="" loading="lazy" />
                    ) : (
                      <span aria-hidden>{x.username.slice(0, 1).toUpperCase()}</span>
                    )}
                    {fresh && <i className="athlete-live" aria-hidden />}
                  </span>
                  <b className={x.premium ? "prem-name" : undefined}>{x.username}</b>
                  <small className="g-mono">
                    {x.rank.name} · Niv. {x.level}
                  </small>
                  <small className="athlete-xp">
                    <XpTicker id={x.id} xp={x.xp} gained={act?.xp ?? 0} at={act?.at ?? null} />
                  </small>
                </Link>
                {act?.eventId ? (
                  <p className="athlete-act">
                    <span>{activityVerb(act.kind, fresh)}</span>
                    {act.label && <em>{act.label}</em>}
                    <small>
                      {act.xp > 0 && <b>+{nf.format(act.xp)} XP</b>}
                      {act.xp > 0 ? " · " : ""}
                      {act.ago}
                    </small>
                  </p>
                ) : (
                  <small className="athlete-meta">
                    {x.streak > 0 ? `Série ${x.streak} j · ` : ""}
                    {act ? "Pas de séance récente : envoie-lui un encouragement" : activeLabel(x.lastActive)}
                  </small>
                )}
                {act && <Reactions eventId={act.eventId} targetId={x.id} name={x.username} counts={act.counts} mine={act.mine} />}
              </div>
            </li>
          );
        })}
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
