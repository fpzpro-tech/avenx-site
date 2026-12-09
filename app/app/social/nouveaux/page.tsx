import Link from "next/link";
import { FollowButton } from "@/components/app/FollowButton";
import { Reactions } from "@/components/app/Reactions";
import { getAthlete } from "@/lib/game/profile";
import { prem } from "@/lib/premium/members";
import { getGymNewcomers, joinedLabel } from "@/lib/social/newcomers";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Nouveaux dans ta salle · AVENX" };

const nf = new Intl.NumberFormat("fr-FR");

export default async function NewcomersPage() {
  const me = (await getAthlete())!;
  const supabase = await createClient();
  const data = me.gym ? await getGymNewcomers(supabase, { withActivity: true }) : null;
  const people = data?.people ?? [];

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Nouveaux</h1>
        {people.length > 0 && <span className="g-tag">{data!.count}</span>}
      </div>

      {!me.gym ? (
        <section className="g-panel pad rise">
          <p className="g-kicker gold">Pas encore de salle</p>
          <p className="g-muted" style={{ marginTop: 6 }}>Choisis ta salle principale pour voir qui la rejoint.</p>
          <Link href="/app/monde" className="g-btn gold" style={{ marginTop: 12 }}>
            Choisir ma salle
          </Link>
        </section>
      ) : people.length === 0 ? (
        <section className="g-panel pad rise">
          <p className="g-kicker gold">{me.gym.name}</p>
          <p className="g-muted" style={{ marginTop: 6 }}>
            Personne de nouveau ces {data?.days ?? 14} derniers jours. Dès qu’un athlète rejoint ta salle, il apparaît ici.
          </p>
        </section>
      ) : (
        <>
          <p className="g-muted rise" style={{ margin: "0 0 4px" }}>
            Ils ont rejoint <b>{me.gym.name}</b> ces {data!.days} derniers jours. Suis-les, ou envoie un emoji pour leur souhaiter la
            bienvenue : ils le reçoivent dans leurs réactions.
          </p>
          <ul className="newcomers-list rise">
            {people.map((p) => (
              <li key={p.id} className="g-panel athlete-card" style={{ ["--rank" as string]: p.rank.color }}>
                <Link href={`/app/athlete/${encodeURIComponent(p.username)}`} className="athlete-head">
                  <span className={prem("athlete-pic", p.premium)}>
                    {p.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.avatarUrl} alt="" loading="lazy" />
                    ) : (
                      <span aria-hidden>{p.username.slice(0, 1).toUpperCase()}</span>
                    )}
                  </span>
                  <b className={p.premium ? "prem-name" : undefined}>{p.username}</b>
                  <small className="g-mono">
                    {p.rank.name} · Niv. {p.level} · {nf.format(p.xp)} XP
                  </small>
                  <small className="athlete-meta">{joinedLabel(p)}</small>
                </Link>
                <FollowButton selfId={me.userId} targetId={p.id} initial={p.following} />
                <Link href={`/app/athlete/${encodeURIComponent(p.username)}#binome`} className="fr-follow newcomer-partner">
                  Deviens mon binôme
                </Link>
                <Reactions
                  eventId={p.activity?.eventId ?? null}
                  targetId={p.id}
                  name={p.username}
                  counts={p.activity?.counts ?? {}}
                  mine={p.activity?.mine ?? []}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
