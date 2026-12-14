import type { Metadata } from "next";
import Link from "next/link";
import { CookieSettingsLink } from "@/components/site/CookieConsent";
import { Logo } from "@/components/game/Logo";
import { PublicNav } from "@/components/site/PublicNav";
import { FREE_FEATURES, PREMIUM_FEATURES, PREMIUM_PRICE } from "@/lib/premium/plans";

export const metadata: Metadata = {
  title: "Tarifs · Gratuit ou Premium à 4,99 €/mois · AVENX",
  description:
    "AVENX est gratuit : carte des salles et spots, programme standard, mode séance, amis. AVENX Premium à 4,99 € par mois débloque le coach, les programmes personnalisés, les statistiques, les classements et l'avatar IA.",
  alternates: { canonical: "/tarifs" },
};

const FAQ = [
  {
    q: "Comment fonctionne l'abonnement ?",
    a: `AVENX Premium coûte ${PREMIUM_PRICE} TTC par mois. Le paiement se fait par carte bancaire via Stripe, au moment de l'abonnement puis chaque mois à la même date. Le même compte fonctionne sur le web et sur l'app iPhone.`,
  },
  {
    q: "Puis-je résilier quand je veux ?",
    a: "Oui, sans engagement. Tu résilies en un clic depuis ta page Premium (Gérer mon abonnement). Premium reste actif jusqu'à la fin du mois déjà payé, puis ton compte repasse en formule gratuite sans perdre tes séances ni ton XP.",
  },
  {
    q: "Remboursement",
    a: "Si tu n'es pas satisfait, écris-nous dans les 14 jours qui suivent ton premier paiement : nous te remboursons ce premier mois. Les mois suivants ne sont pas remboursés, mais tu peux résilier à tout moment pour ne plus être prélevé.",
  },
  {
    q: "Que garde-t-on en formule gratuite ?",
    a: "Tout ce qui sert à s'entraîner au quotidien : la carte, ta salle, un programme standard, le mode séance avec chrono et repos, tes séances perso, tes amis et ton profil.",
  },
];

export default function TarifsPage() {
  return (
    <div className="g-world landing">
      <PublicNav back="/" />
      <main className="tf">
        <header className="tf-head">
          <p className="g-kicker pink">Tarifs</p>
          <h1 className="g-title">Gratuit, ou Premium à {PREMIUM_PRICE} par mois</h1>
          <p className="g-muted">Une seule formule payante, sans engagement. Inscription gratuite, sans carte bancaire.</p>
        </header>

        <ul className="pr-plans tf-plans">
          <li className="g-panel pr-plan">
            <p className="g-kicker">Gratuit</p>
            <p className="pr-price">0 €</p>
            <p className="pr-tag">Pour trouver ton spot et t&apos;y mettre.</p>
            <ul>
              {FREE_FEATURES.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
            <Link href="/inscription" className="g-btn ghost block">
              Créer mon compte
            </Link>
          </li>
          <li className="g-panel pr-plan pop">
            <span className="pr-pop">Tout débloqué</span>
            <p className="g-kicker gold">AVENX Premium</p>
            <p className="pr-price">
              {PREMIUM_PRICE} <small>TTC / mois</small>
            </p>
            <p className="pr-tag">Tout le gratuit, plus le coach, la progression et la compétition.</p>
            <ul>
              {PREMIUM_FEATURES.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
            <Link href="/inscription" className="g-btn gold block">
              Commencer
            </Link>
            <p className="g-muted pr-small">Abonnement mensuel sans engagement, résiliable en un clic. Paiement sécurisé par Stripe.</p>
          </li>
        </ul>

        <section className="tf-faq" aria-label="Questions fréquentes">
          <h2>Abonnement, résiliation et remboursement</h2>
          {FAQ.map((f) => (
            <div key={f.q} className="g-panel pad">
              <h3>{f.q}</h3>
              <p className="g-muted">{f.a}</p>
            </div>
          ))}
          <div className="g-panel pad">
            <h3>Contact</h3>
            <p className="g-muted">
              Une question sur ton abonnement ou un remboursement :{" "}
              <a className="g-link" href="mailto:contact@avenx.app">
                contact@avenx.app
              </a>
              . Nous répondons sous 48 h.
            </p>
          </div>
        </section>
      </main>
      <footer className="l-footer">
        <Logo small />
        <span className="g-mono g-muted">© {new Date().getFullYear()} AVENX</span>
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
