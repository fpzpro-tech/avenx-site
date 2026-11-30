import Link from "next/link";
import { PLANS } from "@/lib/premium/plans";

export default function PremiumPage() {
  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Premium</h1>
        <span className="g-tag" style={{ ["--rank" as string]: "var(--gold-2)" }}>
          Bêta ouverte
        </span>
      </div>

      <section className="g-panel pad g-bracket pr-hero rise">
        <p className="g-kicker gold">Pendant la bêta</p>
        <h2>Tout est débloqué</h2>
        <p className="g-muted">
          Coach adaptatif, bilans, figures, défis, communauté : toutes les fonctions sont ouvertes pendant la bêta. Les
          offres ci-dessous arriveront à la sortie officielle.
        </p>
      </section>

      <ul className="pr-plans">
        {PLANS.map((p) => (
          <li key={p.tier} className={`g-panel pr-plan rise${p.popular ? " pop" : ""}`}>
            {p.popular && <span className="pr-pop">Le plus choisi</span>}
            <p className="g-kicker">{p.label}</p>
            <p className="pr-price">{p.price}</p>
            <p className="pr-tag">{p.tagline}</p>
            <ul>
              {p.highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
            <span className={`g-btn ${p.popular ? "gold" : "ghost"} block pr-cta`} aria-disabled="true">
              {p.tier === "free" ? "Ton offre actuelle" : "Bientôt disponible"}
            </span>
          </li>
        ))}
      </ul>

      <p className="g-muted fr-help" style={{ textAlign: "center" }}>
        Un seul compte pour l&apos;app iPhone et le web.{" "}
        <Link href="/app/profil" className="g-link">
          Retour au profil
        </Link>
      </p>
    </main>
  );
}
