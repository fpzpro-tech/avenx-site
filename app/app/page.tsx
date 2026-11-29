import Link from "next/link";
import { Character } from "@/components/app/Character";
import { XpBar } from "@/components/app/XpBar";
import { GOAL_LABELS, getAthlete } from "@/lib/game/profile";

const nf = new Intl.NumberFormat("fr-FR");

export default async function AccueilPage() {
  const a = (await getAthlete())!;
  const p = a.progress;
  const firstSession = a.workoutsCompleted === 0;

  return (
    <>
      <section className="ax-hero" style={{ ["--rank" as string]: p.rank.color }}>
        <div className="ax-hero-text">
          <p className="ax-kicker">Saison 01 · Premier hiver</p>
          <h1>{a.username}</h1>
          <p className="ax-rank">
            Rang {p.rank.name} · Niveau {p.level}
          </p>
          <XpBar ratio={p.ratio} label="Progression vers le niveau suivant" />
          <p className="ax-mono ax-muted">
            {nf.format(p.xp)} / {nf.format(p.nextLevelXp)} XP · encore {nf.format(p.remaining)}
          </p>
        </div>
        <Character rank={p.rank} level={p.level} />
      </section>

      <Link href="/app/training" className="ax-btn ax-btn-xl">
        {firstSession ? "Démarrer ma première séance" : "Démarrer ma séance"}
      </Link>

      <section className="ax-stats" aria-label="Tes chiffres">
        <div>
          <span className="ax-mono ax-muted">Séances</span>
          <strong>{nf.format(a.workoutsCompleted)}</strong>
        </div>
        <div>
          <span className="ax-mono ax-muted">Série</span>
          <strong>{a.streak} j</strong>
        </div>
        <div>
          <span className="ax-mono ax-muted">Objectif</span>
          <strong className="small">{GOAL_LABELS[a.goal ?? ""] ?? "À définir"}</strong>
        </div>
      </section>

      <section className="ax-section">
        <h2>Missions</h2>
        <ul className="ax-missions">
          <li>
            <Link href="/app/monde">
              <span className="ax-mission-xp">+50 XP</span>
              <span>
                <strong>Choisis ta salle</strong>
                <span className="ax-muted">Rejoins ton territoire et représente-le au classement.</span>
              </span>
            </Link>
          </li>
          <li>
            <Link href="/app/training">
              <span className="ax-mission-xp">{firstSession ? "+200 XP" : "+100 XP"}</span>
              <span>
                <strong>{firstSession ? "Termine ta première séance" : "Termine une séance"}</strong>
                <span className="ax-muted">
                  {firstSession ? "Et débloque ton premier trophée." : "Chaque séance fait monter ton personnage."}
                </span>
              </span>
            </Link>
          </li>
        </ul>
      </section>
    </>
  );
}
