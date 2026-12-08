import { createAdminClient } from "@/lib/supabase/admin";
import { stripe } from "@/lib/premium/stripe";

export type StripeSub = {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end?: boolean;
  current_period_end?: number;
  items?: { data?: { current_period_end?: number }[] };
  metadata?: { user_id?: string };
};

const STATUS: Record<string, string> = {
  active: "active",
  trialing: "trialing",
  past_due: "past_due",
  canceled: "canceled",
  unpaid: "canceled",
  incomplete: "inactive",
  incomplete_expired: "inactive",
  paused: "inactive",
};

type Db = NonNullable<ReturnType<typeof createAdminClient>>;

/** Recopie l'état d'un abonnement Stripe dans avenx_subscriptions. */
export async function saveSubscription(db: Db, userId: string, sub: StripeSub, deleted = false) {
  const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  const { error } = await db.from("avenx_subscriptions").upsert(
    {
      user_id: userId,
      status: deleted ? "canceled" : (STATUS[sub.status] ?? "inactive"),
      source: "stripe",
      current_period_end: end ? new Date(end * 1000).toISOString() : null,
      cancel_at_period_end: Boolean(sub.cancel_at_period_end),
      stripe_customer_id: sub.customer,
      stripe_subscription_id: sub.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  return !error;
}

/**
 * Au retour du paiement : relit la session Stripe et active le Premium tout de suite,
 * sans attendre le webhook (qui peut arriver en retard, ou pas du tout s'il est mal réglé).
 * Ne fait rien si la session n'appartient pas à l'athlète connecté.
 */
export async function activateFromCheckout(sessionId: string, userId: string) {
  const db = createAdminClient();
  if (!db || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return false;
  try {
    const session = await stripe<{ status?: string; client_reference_id?: string | null; subscription?: string | null }>(
      `checkout/sessions/${sessionId}`,
      undefined,
      "GET",
    );
    if (session.status !== "complete" || session.client_reference_id !== userId || !session.subscription) return false;
    const sub = await stripe<StripeSub>(`subscriptions/${session.subscription}`, undefined, "GET");
    return await saveSubscription(db, userId, sub);
  } catch {
    return false;
  }
}

/**
 * Rattrapage : l'athlète a déjà souscrit (ex. code promo à 100 %) mais le statut n'est jamais arrivé.
 * On cherche ses abonnements Stripe par e-mail, en ne gardant que ceux créés pour CE compte.
 */
export async function recoverFromStripe(userId: string, email: string | undefined) {
  const db = createAdminClient();
  if (!db || !email) return false;
  try {
    const customers = await stripe<{ data: { id: string }[] }>("customers", { email, limit: 5 }, "GET");
    for (const c of customers.data) {
      const subs = await stripe<{ data: StripeSub[] }>("subscriptions", { customer: c.id, status: "all", limit: 10 }, "GET");
      const sub = subs.data.find((s) => s.metadata?.user_id === userId && ["active", "trialing", "past_due"].includes(s.status));
      if (sub) return await saveSubscription(db, userId, sub);
    }
  } catch {
    /* Stripe indisponible : on reste sur l'état actuel. */
  }
  return false;
}
