import Link from "next/link";
import { GATE_COPY, PREMIUM_PRICE, type PremiumFeature } from "@/lib/premium/plans";

/** Écran affiché à la place d'une fonction Premium pour un compte gratuit. */
export function PremiumGate({ feature, compact = false }: { feature: PremiumFeature; compact?: boolean }) {
  const c = GATE_COPY[feature];
  if (compact) {
    return (
      <Link href={`/app/premium?f=${feature}`} className="g-panel pad fig-cta rise pg-compact">
        <span>
          <span className="g-kicker gold">★ Premium · {c.title}</span>
          <b>{c.pitch}</b>
        </span>
        <span aria-hidden>›</span>
      </Link>
    );
  }
  return (
    <section className="g-panel pad g-bracket pg rise">
      <p className="g-kicker gold">★ Premium</p>
      <h2>{c.title}</h2>
      <p className="g-muted">{c.pitch}</p>
      <Link href={`/app/premium?f=${feature}`} className="g-btn gold block">
        Passer Premium · {PREMIUM_PRICE} / mois
      </Link>
      <p className="g-muted pg-help">Sans engagement, résiliable en un clic.</p>
    </section>
  );
}
