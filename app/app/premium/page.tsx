import Link from "next/link";
import { CheckoutButton } from "@/components/app/CheckoutButton";
import { TrackOnce } from "@/components/site/AnalyticsTracker";
import { getPremium, getPremiumFresh } from "@/lib/premium/access";
import { FREE_FEATURES, GATE_COPY, PREMIUM_FEATURES, PREMIUM_PRICE, type PremiumFeature } from "@/lib/premium/plans";
import { stripeReady } from "@/lib/premium/stripe";
import { activateFromCheckout, recoverFromStripe } from "@/lib/premium/sync";
import { getAuthUser } from "@/lib/supabase/server";

export const metadata = { title: "Premium" };

const ERRORS: Record<string, string> = {
  bientot: "Le paiement en ligne ouvre très bientôt. Reviens dans quelques jours.",
  paiement: "Le paiement n'a pas pu s'ouvrir. Réessaie dans un instant.",
  portail: "Ton espace abonnement n'a pas pu s'ouvrir. Réessaie dans un instant.",
};

const dateFr = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

export default async function PremiumPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; f?: string; session_id?: string }> }) {
  const sp = await searchParams;
  let p = await getPremium();
  if (!p.premium && stripeReady()) {
    // Le Premium payé (ou à 0 € avec un code promo) arrive normalement par le webhook Stripe.
    // S'il tarde ou s'est perdu, on va le chercher directement chez Stripe.
    const user = await getAuthUser();
    if (user) {
      const done = sp.session_id
        ? (await activateFromCheckout(sp.session_id, user.id)) || (await recoverFromStripe(user.id, user.email))
        : await recoverFromStripe(user.id, user.email);
      if (done) p = await getPremiumFresh();
    }
  }
  const ready = stripeReady();
  const from = sp.f && sp.f in GATE_COPY ? GATE_COPY[sp.f as PremiumFeature] : null;

  let status: string | null = null;
  if (p.premium) {
    if (p.source === "gift") status = p.until ? `Premium offert jusqu'au ${dateFr(p.until)}.` : "Premium offert.";
    else if (p.source === "admin") status = "Premium inclus avec ton compte admin.";
    else if (p.source === "beta") status = "Toutes les fonctions sont ouvertes pendant la bêta.";
    else if (p.cancelAtPeriodEnd && p.until) status = `Abonnement résilié : Premium actif jusqu'au ${dateFr(p.until)}.`;
    else if (p.until) status = `Abonnement actif, renouvelé le ${dateFr(p.until)}.`;
    else status = "Abonnement actif.";
  }

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Premium</h1>
        <span className="g-tag" style={{ ["--rank" as string]: "var(--gold-2)" }}>
          {p.premium ? "Actif" : `${PREMIUM_PRICE} / mois`}
        </span>
      </div>

      {p.premium && p.source === "stripe" && (sp.ok || sp.session_id) && (
        // Retour de Stripe avec l'abonnement actif : compté une seule fois par paiement.
        <TrackOnce name="premium_active" params={{ formule: "mensuelle" }} onceKey={`premium:${sp.session_id ?? "ok"}`} />
      )}
      {sp.ok && (
        <p className="g-panel pad fr-notice rise" role="status">
          Bienvenue en Premium ! L&apos;activation prend quelques secondes : recharge la page si besoin.
        </p>
      )}
      {sp.err && ERRORS[sp.err] && (
        <p className="g-panel pad fr-notice rise" role="alert">
          {ERRORS[sp.err]}
        </p>
      )}

      {from && !p.premium && (
        <section className="g-panel pad g-bracket pr-hero rise">
          <p className="g-kicker gold">★ Fonction Premium</p>
          <h2>{from.title}</h2>
          <p className="g-muted">{from.pitch}</p>
        </section>
      )}

      {status && (
        <section className="g-panel pad g-bracket pr-hero rise">
          <p className="g-kicker gold">Ta formule</p>
          <h2>AVENX Premium</h2>
          <p className="g-muted">{status}</p>
          {p.hasStripe && (
            <form action="/api/stripe/portal" method="post" style={{ marginTop: 12 }}>
              <button className="g-btn ghost block">Gérer mon abonnement</button>
            </form>
          )}
        </section>
      )}

      <ul className="pr-plans">
        <li className="g-panel pr-plan rise">
          <p className="g-kicker">Gratuit</p>
          <p className="pr-price">0 €</p>
          <p className="pr-tag">Pour trouver ton spot et t&apos;y mettre.</p>
          <ul>
            {FREE_FEATURES.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          {!p.premium && (
            <span className="g-btn ghost block pr-cta" aria-disabled="true">
              Ta formule actuelle
            </span>
          )}
        </li>
        <li className="g-panel pr-plan pop rise">
          <span className="pr-pop">Tout débloqué</span>
          <p className="g-kicker gold">Premium</p>
          <p className="pr-price">
            {PREMIUM_PRICE} <small>/ mois</small>
          </p>
          <p className="pr-tag">Tout le gratuit, plus le coach, la progression et la compétition.</p>
          <ul>
            {PREMIUM_FEATURES.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          {p.premium ? (
            <span className="g-btn gold block pr-cta" aria-disabled="true">
              Ta formule actuelle
            </span>
          ) : ready ? (
            <CheckoutButton />
          ) : (
            <span className="g-btn gold block pr-cta" aria-disabled="true">
              Paiement bientôt disponible
            </span>
          )}
          <p className="g-muted pr-small">Sans engagement, résiliable en un clic. Paiement sécurisé par Stripe.</p>
        </li>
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
