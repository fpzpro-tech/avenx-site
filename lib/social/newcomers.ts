import type { SupabaseClient } from "@supabase/supabase-js";
import { progressFromXp } from "@/lib/game/levels";
import { getPremiumMembers } from "@/lib/premium/members";
import { agoLabel, getLatestActivity, type Activity } from "@/lib/social/reactions";

export type Newcomer = {
  id: string;
  username: string;
  avatarUrl: string | null;
  xp: number;
  level: number;
  rank: ReturnType<typeof progressFromXp>["rank"];
  joinedAt: string;
  /** true : compte créé récemment ; false : membre qui vient de choisir cette salle. */
  newAccount: boolean;
  following: boolean;
  activity: Activity | null;
  premium: boolean;
};

export type GymNewcomers = { count: number; days: number; people: Newcomer[] };

/**
 * Athlètes inscrits récemment (ou arrivés récemment) dans la salle principale de l'utilisateur.
 * Profils publics seulement, comptes bloqués exclus (fonction avenx_gym_newcomers).
 * Sans la migration en base, renvoie une liste vide : la carte ne s'affiche pas.
 */
export async function getGymNewcomers(
  supabase: SupabaseClient,
  { withActivity = false, limit = 30 }: { withActivity?: boolean; limit?: number } = {},
): Promise<GymNewcomers> {
  const { data, error } = await supabase.rpc("avenx_gym_newcomers", { p_days: 14, p_limit: limit });
  const d = data as {
    count?: number;
    days?: number;
    entries?: { user_id: string; username: string; avatar_url: string | null; total_xp: number; joined_at: string; new_account: boolean; following: boolean }[];
  } | null;
  if (error || !d || !Array.isArray(d.entries)) return { count: 0, days: 14, people: [] };
  const ids = d.entries.map((e) => e.user_id);
  const [acts, prem] = await Promise.all([
    withActivity ? getLatestActivity(supabase, ids) : Promise.resolve(new Map<string, Activity>()),
    getPremiumMembers(supabase, { ids }),
  ]);
  return {
    count: d.count ?? d.entries.length,
    days: d.days ?? 14,
    people: d.entries.map((e) => {
      const p = progressFromXp(e.total_xp ?? 0);
      return {
        id: e.user_id,
        username: e.username,
        avatarUrl: e.avatar_url ?? null,
        xp: e.total_xp ?? 0,
        level: p.level,
        rank: p.rank,
        joinedAt: e.joined_at,
        newAccount: !!e.new_account,
        following: !!e.following,
        activity: acts.get(e.user_id) ?? null,
        premium: prem.ids.has(e.user_id),
      };
    }),
  };
}

/** « Inscrit il y a 3 j », « A rejoint ta salle hier ». */
export function joinedLabel(n: Pick<Newcomer, "joinedAt" | "newAccount">) {
  const ago = agoLabel(n.joinedAt);
  return n.newAccount ? `Inscrit ${ago}` : `A rejoint ta salle ${ago}`;
}
