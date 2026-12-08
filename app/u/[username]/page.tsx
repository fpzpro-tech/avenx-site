import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Character } from "@/components/game/Character";
import { RankEmblem } from "@/components/game/RankEmblem";
import { PublicNav } from "@/components/site/PublicNav";
import { progressFromXp } from "@/lib/game/levels";
import { getPublicCard } from "@/lib/game/publicCard";

type Props = { params: Promise<{ username: string }> };

const nf = new Intl.NumberFormat("fr-FR");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const card = await getPublicCard(decodeURIComponent((await params).username));
  if (!card) return { title: "Athlète introuvable · AVENX" };
  const p = progressFromXp(card.total_xp);
  return {
    title: `${card.username} · ${p.rank.name} niveau ${p.level} · AVENX`,
    description: `${card.username} : ${nf.format(card.total_xp)} XP, ${card.sessions_count} séances. Rejoins AVENX et entre dans le classement de ta salle.`,
    robots: { index: false },
  };
}

export default async function PublicProfilePage({ params }: Props) {
  const card = await getPublicCard(decodeURIComponent((await params).username));
  if (!card) notFound();
  const p = progressFromXp(card.total_xp);

  return (
    <div className="g-world landing">
      <PublicNav back="/" />
      <main className="screen pub-profile">
        <section className="g-panel locker-stage" style={{ ["--rank" as string]: p.rank.color }}>
          <div className="locker-id">
            <span className="g-tag" style={{ ["--rank" as string]: p.rank.color }}>
              {p.rank.name} · Niv. {p.level}
            </span>
            <h1 className={card.premium ? "prem-name" : undefined}>{card.username}</h1>
            {card.premium && <span className="g-tag prem-tag">★ Membre Premium</span>}
            <span className="g-mono g-muted">{nf.format(card.total_xp)} XP</span>
          </div>
          <div className="locker-emblem">
            {card.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={card.premium ? "pp-public prem" : "pp-public"} src={card.avatar_url} alt={`Photo de ${card.username}`} width={76} height={76} style={{ ["--rank" as string]: p.rank.color }} />
          ) : (
            <RankEmblem rank={p.rank} size={64} />
          )}
          </div>
          <Character rank={p.rank} level={p.level} />
        </section>

        <section className="tiles">
          <div className="g-panel tile gold">
            <span>Niveau</span>
            <b>{p.level}</b>
          </div>
          <div className="g-panel tile orange">
            <span>Série</span>
            <b>
              {card.current_streak}
              <small>j</small>
            </b>
          </div>
          <div className="g-panel tile green">
            <span>Séances</span>
            <b>{card.sessions_count}</b>
          </div>
        </section>

        <section className="g-panel pad crown-card">
          <p className="g-kicker gold">Ta salle. Ton territoire. Ta légende.</p>
          <h2>Défie {card.username}</h2>
          <p>Crée ton personnage, choisis ta salle et grimpe jusqu&apos;au titre de King ou Queen.</p>
          <Link href="/inscription" className="g-btn gold">
            Rejoindre AVENX
          </Link>
        </section>
      </main>
    </div>
  );
}
