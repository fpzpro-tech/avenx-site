import type { SupabaseClient } from "@supabase/supabase-js";

/** Admin = présent dans admin_users (même règle que l'app native, fonction is_admin). */
export async function isAdmin(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc("is_admin");
  return !error && data === true;
}

export type BetaFeedback = {
  id: string;
  created_at: string;
  feedback_type: string | null;
  message: string | null;
  screen_context: string | null;
  app_version: string | null;
  status: string | null;
  priority: string | null;
  platform: string | null;
  admin_notes: string | null;
};
