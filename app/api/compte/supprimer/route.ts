import { stripe, stripeReady } from "@/lib/premium/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Suppression définitive du compte, depuis l'app (exigée par Apple et Google).
 * Efface le compte Supabase : toutes les tables liées au compte suivent (on delete cascade).
 * Un abonnement Stripe en cours est arrêté tout de suite. Un abonnement App Store / Google Play
 * ne peut être arrêté que par l'athlète dans son compte Apple / Google : l'écran le lui rappelle.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ ok: false, reason: "not_authenticated" }, { status: 401 });

  const input = (await req.json().catch(() => null)) as { confirm?: unknown } | null;
  if (input?.confirm !== "SUPPRIMER") return Response.json({ ok: false, reason: "confirm" }, { status: 400 });

  const db = createAdminClient();
  if (!db) return Response.json({ ok: false, reason: "not_configured" }, { status: 503 });

  const { data: sub } = await db
    .from("avenx_subscriptions")
    .select("source, status, stripe_subscription_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (sub?.stripe_subscription_id && stripeReady() && ["active", "trialing", "past_due"].includes(sub.status)) {
    try {
      await stripe(`subscriptions/${sub.stripe_subscription_id}`, undefined, "DELETE");
    } catch (e) {
      console.error("delete-account stripe", e instanceof Error ? e.message : e);
    }
  }

  // Seule référence au compte sans suppression en cascade : la photo de spot reste, sans auteur.
  await db.from("spots").update({ photo_by: null }).eq("photo_by", user.id);

  const { error } = await db.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("delete-account", error.message);
    return Response.json({ ok: false, reason: "error" }, { status: 500 });
  }
  await supabase.auth.signOut().catch(() => {});
  return Response.json({ ok: true, store: sub?.source === "apple" || sub?.source === "google" ? sub.source : null });
}
