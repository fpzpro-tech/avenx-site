import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./config";

/** Client « service » (contourne RLS) : uniquement côté serveur, pour le webhook Stripe. */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
