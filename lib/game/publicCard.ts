import { createClient } from "@supabase/supabase-js";
import { cache } from "react";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export type PublicCard = {
  username: string;
  avatar_url: string | null;
  total_xp: number;
  current_streak: number;
  sessions_count: number;
  since: string | null;
};

/** Profil public par pseudo (fonction avenx_public_card : profils publics uniquement). */
export const getPublicCard = cache(async (username: string): Promise<PublicCard | null> => {
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("avenx_public_card", { p_username: username });
  if (error || !data) return null;
  return data as PublicCard;
});
