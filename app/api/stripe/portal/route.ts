import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { siteUrl, stripe, stripeReady } from "@/lib/premium/stripe";

/** Espace client Stripe : carte bancaire, factures, résiliation. */
export async function POST(req: Request) {
  const base = siteUrl(req);
  if (!stripeReady()) return NextResponse.redirect(`${base}/app/premium?err=bientot`, 303);
  const supabase = await createClient();
  const { data: sub } = await supabase.from("avenx_subscriptions").select("stripe_customer_id").maybeSingle();
  if (!sub?.stripe_customer_id) return NextResponse.redirect(`${base}/app/premium`, 303);
  try {
    const portal = await stripe<{ url: string }>("billing_portal/sessions", { customer: sub.stripe_customer_id, return_url: `${base}/app/premium`, locale: "fr" });
    return NextResponse.redirect(portal.url, 303);
  } catch {
    return NextResponse.redirect(`${base}/app/premium?err=portail`, 303);
  }
}
