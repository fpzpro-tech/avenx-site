import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Qui est Premium parmi une liste d'athlètes (fonction avenx_premium_members) :
 * sert uniquement à les faire ressortir en doré. Profils publics seulement.
 * Sans la migration en base, renvoie un ensemble vide : rien ne change à l'écran.
 */
export type PremiumMembers = { ids: Set<string>; names: Set<string> };

export const NO_PREMIUM: PremiumMembers = { ids: new Set(), names: new Set() };

export async function getPremiumMembers(
  supabase: SupabaseClient,
  { ids = [], usernames = [] }: { ids?: (string | null | undefined)[]; usernames?: (string | null | undefined)[] },
): Promise<PremiumMembers> {
  const u = [...new Set(ids.filter((x): x is string => !!x))];
  const n = [...new Set(usernames.filter((x): x is string => !!x?.trim()).map((x) => x.trim()))];
  if (!u.length && !n.length) return NO_PREMIUM;
  const { data, error } = await supabase.rpc("avenx_premium_members", { p_users: u, p_usernames: n });
  if (error || !Array.isArray(data)) return NO_PREMIUM;
  const rows = data as { user_id: string; username: string | null }[];
  return {
    ids: new Set(rows.map((r) => r.user_id)),
    names: new Set(rows.map((r) => r.username?.toLowerCase()).filter((x): x is string => !!x)),
  };
}

export const isPremiumName = (m: PremiumMembers, username: string | null | undefined) =>
  !!username && m.names.has(username.trim().toLowerCase());

/** Ajoute la classe dorée quand l'athlète est Premium. */
export const prem = (base: string, on: boolean | undefined) => (on ? `${base} prem` : base);
