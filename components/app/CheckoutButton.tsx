"use client";

import { trackEvent } from "@/lib/analytics/consent";

/** Bouton « Passer Premium » : mesure l'ouverture du paiement (sans bloquer l'envoi du formulaire). */
export function CheckoutButton() {
  return (
    <form action="/api/stripe/checkout" method="post" onSubmit={() => trackEvent("premium_paiement_ouvert", { value: 4.99, currency: "EUR" })}>
      <button className="g-btn gold block">Passer Premium</button>
    </form>
  );
}
