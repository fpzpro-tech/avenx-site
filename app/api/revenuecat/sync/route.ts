import { syncFromRevenueCat } from "@/lib/premium/revenuecat";
import { createClient } from "@/lib/supabase/server";

/** Juste après un achat (ou « Restaurer mes achats ») dans l'app : active le Premium sans attendre le webhook. */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ ok: false }, { status: 401 });
  return Response.json({ ok: await syncFromRevenueCat(user.id) });
}
