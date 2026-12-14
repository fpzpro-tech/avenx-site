import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { siteUrl, stripe, stripeReady } from "@/lib/premium/stripe";

/** Ouvre le paiement Stripe de l'abonnement Premium (9,90 €/mois). */
export async function POST(req: Request) {
  const base = siteUrl(req);
  if (!stripeReady()) return NextResponse.redirect(`${base}/app/premium?err=bientot`, 303);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${base}/connexion`, 303);

  const { data: sub } = await supabase.from("avenx_subscriptions").select("stripe_customer_id").maybeSingle();
  try {
    const session = await stripe<{ url: string }>("checkout/sessions", {
      mode: "subscription",
      "line_items[0][price]": process.env.STRIPE_PRICE_ID,
      "line_items[0][quantity]": 1,
      client_reference_id: user.id,
      "metadata[user_id]": user.id,
      "subscription_data[metadata][user_id]": user.id,
      customer: sub?.stripe_customer_id ?? undefined,
      customer_email: sub?.stripe_customer_id ? undefined : user.email,
      allow_promotion_codes: true,
      // Code promo à 100 % : pas de carte demandée.
      payment_method_collection: "if_required",
      locale: "fr",
      success_url: `${base}/app/premium?ok=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/app/premium`,
    });
    return NextResponse.redirect(session.url, 303);
  } catch (e) {
    // Sans ce message, un prix Stripe absent ou archivé ne laisse aucune trace dans les logs Vercel.
    console.error("stripe-checkout", e instanceof Error ? e.message : e);
    return NextResponse.redirect(`${base}/app/premium?err=paiement`, 303);
  }
}
