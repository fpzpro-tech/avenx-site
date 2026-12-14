import Link from "next/link";
import { CookieSettingsLink } from "@/components/site/CookieConsent";
import { PublicNav } from "@/components/site/PublicNav";
import { Bar } from "@/components/game/Bar";
import { Character } from "@/components/game/Character";
import { Logo } from "@/components/game/Logo";
import { FEATURED_MACHINES, MachineIcon } from "@/components/game/MachineIcon";
import { DEMO_MARKERS, NeonMap } from "@/components/game/NeonMap";
import { RankEmblem } from "@/components/game/RankEmblem";
import { RANKS, rankForLevel } from "@/lib/game/levels";

const PILLARS = [
  { n: "01", k: "Training", t: "Chaque séance compte", d: "Charges, reps, records. Ta séance réelle fait gagner de l'XP à ton personnage." },
  { n: "02", k: "Personnage", t: "Ton avatar évolue", d: "Il prend du coffre avec ton niveau. Dix rangs, de Rookie à Immortal, puis le prestige." },
  { n: "03", k: "Monde", t: "Ta salle est un territoire", d: "Salles et spots sur une carte de nuit. Revendique ta salle et défends-la." },
  { n: "04", k: "Coach IA", t: "Un programme sur mesure", d: "Tu coches les appareils de ta salle, le coach construit ton programme avec." },
  { n: "05", k: "Social", t: "King & Queen of the Gym", d: "Classements par salle, couronnes remises en jeu chaque mois, binômes d'entraînement." },
];

export default function Home() {
  const demoRank = rankForLevel(42);
  return (
    <div className="g-world landing">
      <PublicNav />

      <section className="l-hero">
        <NeonMap seed={7} markers={DEMO_MARKERS} rotate={-16} title="Ville de nuit avec salles et spots" className="l-hero-map" />
        <div className="l-hero-inner">
          <div className="l-hero-copy">
            <p className="g-kicker pink">Saison 01 · Gratuit · Dans ton navigateur</p>
            <h1 className="g-title">
              Ta salle.
              <br />
              Ton territoire.
              <br />
              <span>Ta légende.</span>
            </h1>
            <p className="l-lede">
              AVENX transforme chaque séance de muscu en partie de jeu. Ton personnage monte en niveau, ta salle
              devient ton territoire, et le coach IA construit ton programme avec les appareils que tu as vraiment.
            </p>
            <div className="l-cta">
              <Link href="/inscription" className="g-btn xl">
                <span className="g-key">A</span>
                Nouvelle partie
              </Link>
              <Link href="/connexion" className="g-btn ghost xl">
                Continuer
              </Link>
            </div>
            <p className="g-mono g-muted">Téléphone, tablette ou ordi. Ajoute AVENX à ton écran d&apos;accueil comme une app.</p>
          </div>

          <div className="l-phone" aria-label="Aperçu de l'app">
            <div className="l-phone-screen">
              <p className="g-kicker pink">Saison 01</p>
              <div className="g-panel player" style={{ ["--rank" as string]: demoRank.color }}>
                <div className="player-portrait">
                  <Character rank={demoRank} level={42} platform={false} />
                </div>
                <div className="player-info">
                  <p className="g-kicker">Rang {demoRank.name}</p>
                  <p className="player-level">
                    <small>Lvl</small>42
                  </p>
                  <Bar ratio={0.72} label="XP" />
                  <p className="player-place">#3 dans ta salle</p>
                </div>
              </div>
              <div className="tiles">
                <div className="g-panel tile gold">
                  <span>Volume</span>
                  <b>
                    84<small>t</small>
                  </b>
                </div>
                <div className="g-panel tile orange">
                  <span>Série</span>
                  <b>
                    12<small>j</small>
                  </b>
                </div>
                <div className="g-panel tile green">
                  <span>Records</span>
                  <b>18</b>
                </div>
              </div>
              <span className="g-btn block">Démarrer ma séance</span>
              <p className="g-mono g-muted l-phone-note">Profil fictif</p>
            </div>
          </div>
        </div>
      </section>

      <section id="univers" className="l-section">
        <p className="g-kicker gold">Cinq univers, une seule partie</p>
        <h2 className="g-title l-h2">La muscu est le moteur. Le jeu est l&apos;expérience.</h2>
        <div className="l-pillars">
          {PILLARS.map((p) => (
            <article key={p.n} className="g-panel pad l-pillar">
              <span className="l-pillar-n">{p.n}</span>
              <p className="g-kicker">{p.k}</p>
              <h3 className="g-title">{p.t}</h3>
              <p className="g-muted">{p.d}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="arsenal" className="l-section l-split">
        <div>
          <p className="g-kicker gold">Arsenal</p>
          <h2 className="g-title l-h2">Coche tes machines. Le programme suit.</h2>
          <p className="g-muted l-p">
            Chest press, hack squat, poulies, Smith machine… Tu indiques ce qui existe dans ta salle et le coach IA
            ne te propose que des exercices faisables. Tu changes de salle ? Ton programme s&apos;adapte.
          </p>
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

      <section id="couronne" className="l-section l-split">
        <div className="g-panel crown-card">
          <p className="g-mono g-muted">Saison 01 · Hall of Fame · exemple</p>
          <svg className="crown" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 34 5 14l11 9 8-13 8 13 11-9-3 20z" />
            <path d="M8 40h32" strokeLinecap="round" />
          </svg>
          <h2>King of the Gym</h2>
          <p className="who">Titan84</p>
          <p className="g-mono g-muted">Ta salle, ta ville</p>
          <p className="xp">12 450 XP</p>
          <p className="motto">Champion du mois</p>
        </div>
        <div>
          <p className="g-kicker gold">Couronnes et rangs</p>
          <h2 className="g-title l-h2">Chaque mois, la couronne est remise en jeu.</h2>
          <p className="g-muted l-p">
            Progression, régularité, performance relative, challenges et entraide : le classement ne récompense pas
            que la force brute. Pas de pay-to-win, jamais.
          </p>
          <ol className="l-ranks">
            {RANKS.map((r) => (
              <li key={r.name} style={{ ["--rank" as string]: r.color }}>
                <RankEmblem rank={r} size={46} />
                <span>{r.name}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="l-final">
        <h2 className="g-title">Ton personnage est niveau 1.</h2>
        <p className="g-muted">Inscription gratuite. Première séance en moins de deux minutes.</p>
        <Link href="/inscription" className="g-btn gold xl">
          Lancer la partie
        </Link>
        <Link href="/tarifs" className="g-link g-mono">
          Gratuit ou Premium à 9,90 €/mois : voir les tarifs ›
        </Link>
      </section>

      <footer className="l-footer">
        <Logo small />
        <span className="g-mono g-muted">© {new Date().getFullYear()} AVENX</span>
        <Link className="g-mono g-muted" href="/tarifs">
          Tarifs
        </Link>
        <a className="g-mono g-muted" href="mailto:contact@avenx.app">
          contact@avenx.app
        </a>
        <Link className="g-mono g-muted" href="/confidentialite">
          Confidentialité
        </Link>
        <CookieSettingsLink />
      </footer>
    </div>
  );
}
