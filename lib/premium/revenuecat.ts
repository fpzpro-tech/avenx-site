import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Premium acheté dans l'app (App Store / Play Store), via RevenueCat.
 * L'app identifie l'acheteur par son id Supabase (appUserID), donc l'abonnement suit le compte AVENX,
 * comme celui pris sur le web avec Stripe.
 *
 * Variables Vercel :
 *   REVENUECAT_SECRET_KEY   clé secrète « v1 » du projet RevenueCat (sk_…), lue seulement par le serveur
 *   REVENUECAT_WEBHOOK_AUTH texte libre recopié dans le champ « Authorization » du webhook RevenueCat
 *   REVENUECAT_ENTITLEMENT  identifiant du droit (défaut « premium »)
 * Côté app : NEXT_PUBLIC_REVENUECAT_IOS_KEY (appl_…) et NEXT_PUBLIC_REVENUECAT_ANDROID_KEY (goog_…).
 */

type Entitlement = { expires_date: string | null; product_identifier: string };
type Subscription = { store: string; unsubscribe_detected_at: string | null; billing_issues_detected_at: string | null };
type Subscriber = {
  subscriber: { entitlements: Record<string, Entitlement>; subscriptions: Record<string, Subscription> };
};

export const revenueCatReady = () => Boolean(process.env.REVENUECAT_SECRET_KEY);

export function checkWebhookAuth(header: string | null) {
  const expected = process.env.REVENUECAT_WEBHOOK_AUTH;
  if (!expected || !header) return false;
  const a = Buffer.from(header.replace(/^Bearer\s+/i, ""));
  const b = Buffer.from(expected.replace(/^Bearer\s+/i, ""));
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Relit chez RevenueCat l'état du Premium de l'athlète et le recopie dans avenx_subscriptions.
 * Ne remplace jamais un Premium web (Stripe) ou offert encore valide par un état « store » inactif.
 */
export async function syncFromRevenueCat(userId: string): Promise<boolean> {
  const key = process.env.REVENUECAT_SECRET_KEY;
  const db = createAdminClient();
  if (!key || !db || !/^[0-9a-f-]{36}$/i.test(userId)) return false;

  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${userId}`, {
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  }).catch(() => null);
  if (!res?.ok) return false;
  const { subscriber } = (await res.json()) as Subscriber;

  const ent = subscriber.entitlements[process.env.REVENUECAT_ENTITLEMENT || "premium"];
  const sub = ent ? subscriber.subscriptions[ent.product_identifier] : undefined;
  const until = ent?.expires_date ?? null;
  const active = Boolean(ent) && (until === null || new Date(until) > new Date());
  const source = sub?.store === "play_store" ? "google" : "apple";

  const { data: current } = await db
    .from("avenx_subscriptions")
    .select("source, status, current_period_end")
    .eq("user_id", userId)
    .maybeSingle();
  const currentValid =
    current &&
    ["active", "trialing", "past_due", "gift"].includes(current.status) &&
    (!current.current_period_end || new Date(current.current_period_end) > new Date());

  // Rien acheté dans les stores : on ne touche pas à un Premium web ou offert.
  if (!ent) return false;
  if (!active && currentValid && current.source !== source) return false;

  const { error } = await db.from("avenx_subscriptions").upsert(
    {
      user_id: userId,
      status: active ? (sub?.billing_issues_detected_at ? "past_due" : "active") : "canceled",
      source,
      current_period_end: until,
      cancel_at_period_end: Boolean(sub?.unsubscribe_detected_at),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) console.error("revenuecat-sync", error.code, error.message);
  return !error && active;
}
