import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { stripe, verifyStripeSignature } from "@/lib/premium/stripe";

type Sub = {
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

/** Webhook Stripe : tient à jour avenx_subscriptions (la seule source du statut Premium payé). */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const db = createAdminClient();
  if (!secret || !db) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get("stripe-signature"), secret)) {
    return NextResponse.json({ error: "bad_signature" }, { status: 400 });
  }
  const event = JSON.parse(payload) as { type: string; data: { object: Record<string, unknown> } };
  const obj = event.data.object;

  let sub: Sub | null = null;
  let userId: string | null = null;
  if (event.type === "checkout.session.completed" && obj.subscription) {
    userId = (obj.client_reference_id as string) ?? (obj.metadata as { user_id?: string })?.user_id ?? null;
    sub = await stripe<Sub>(`subscriptions/${obj.subscription}`, undefined, "GET");
  } else if (event.type.startsWith("customer.subscription.")) {
    // Les événements Stripe peuvent arriver dans le désordre : on relit l'état actuel de l'abonnement.
    sub = event.type === "customer.subscription.deleted" ? (obj as unknown as Sub) : await stripe<Sub>(`subscriptions/${obj.id}`, undefined, "GET");
  } else {
    return NextResponse.json({ ignored: event.type });
  }

  userId ??= sub.metadata?.user_id ?? null;
  if (!userId) {
    const { data } = await db.from("avenx_subscriptions").select("user_id").eq("stripe_customer_id", sub.customer).maybeSingle();
    userId = data?.user_id ?? null;
  }
  if (!userId) return NextResponse.json({ error: "unknown_user" }, { status: 200 });

  const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  const { error } = await db.from("avenx_subscriptions").upsert(
    {
      user_id: userId,
      status: event.type === "customer.subscription.deleted" ? "canceled" : (STATUS[sub.status] ?? "inactive"),
      source: "stripe",
      current_period_end: end ? new Date(end * 1000).toISOString() : null,
      cancel_at_period_end: Boolean(sub.cancel_at_period_end),
      stripe_customer_id: sub.customer,
      stripe_subscription_id: sub.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) return NextResponse.json({ error: "db" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
