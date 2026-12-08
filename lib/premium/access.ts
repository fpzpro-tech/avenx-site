import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type PremiumState = {
  premium: boolean;
  /** stripe | gift | apple | admin | beta (table pas encore installée) */
  source: string | null;
  status: string | null;
  until: string | null;
  cancelAtPeriodEnd: boolean;
  hasStripe: boolean;
};

/** Statut Premium de l'athlète connecté (une seule lecture par requête). */
export const getPremium = cache(getPremiumFresh);

/** Même lecture, sans le cache de la requête (après une activation). */
export async function getPremiumFresh(): Promise<PremiumState> {
  const supabase = await createClient();
  const [{ data: ok, error }, { data: row }] = await Promise.all([
    supabase.rpc("avenx_is_premium"),
    supabase
      .from("avenx_subscriptions")
      .select("status, source, current_period_end, cancel_at_period_end, stripe_customer_id")
      .maybeSingle(),
  ]);
  // Fonction pas encore installée : on garde tout ouvert comme pendant la bêta.
  if (error && (error.code === "PGRST202" || error.code === "42883")) {
    return { premium: true, source: "beta", status: null, until: null, cancelAtPeriodEnd: false, hasStripe: false };
  }
  return {
    premium: ok === true,
    source: row?.source ?? (ok === true ? "admin" : null),
    status: row?.status ?? null,
    until: row?.current_period_end ?? null,
    cancelAtPeriodEnd: Boolean(row?.cancel_at_period_end),
    hasStripe: Boolean(row?.stripe_customer_id),
  };
}
