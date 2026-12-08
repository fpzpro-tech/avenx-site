import type { SupabaseClient } from "@supabase/supabase-js";
import { getPremiumMembers } from "@/lib/premium/members";

/**
 * Amis, fil et sécurité, sur les mêmes tables et fonctions que l'app iPhone :
 * user_follows, avenx_block_user / avenx_unblock_user / avenx_list_my_blocked_users,
 * avenx_report_user, avenx_search_users_by_display_name, avenx_official_leaderboard_friends.
 */

export type Athlete = {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  xp: number;
  streak: number;
  sessions: number;
  updatedAt: string | null;
  isPublic: boolean;
  /** Membre Premium : contour et pseudo dorés. */
  premium: boolean;
};

export type Blocked = { id: string; name: string; blockedAt: string | null };
export type RankRow = { rank: number; name: string; score: number; self: boolean; id: string; premium: boolean };

export type FriendsData = {
  following: Athlete[];
  followers: Athlete[];
  blocked: Blocked[];
  week: RankRow[];
};

export const REPORT_REASONS = [
  { value: "harassment", label: "Harcèlement" },
  { value: "spam", label: "Spam" },
  { value: "inappropriate", label: "Contenu inapproprié" },
  { value: "fake_profile", label: "Faux profil" },
  { value: "other", label: "Autre" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

type ProfileRow = {
  user_id: string;
  username: string | null;
  avatar_url: string | null;
  total_xp: number | null;
  current_streak: number | null;
  sessions_count: number | null;
  updated_at: string | null;
  is_public: boolean | null;
};

/** Profils publics + pseudo de l'app iPhone (contributor_scores) pour une liste d'ids. */
export async function athletesByIds(supabase: SupabaseClient, ids: string[]): Promise<Map<string, Athlete>> {
  const out = new Map<string, Athlete>();
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return out;
  const [pub, cs, prem] = await Promise.all([
    supabase
      .from("public_profiles")
      .select("user_id, username, avatar_url, total_xp, current_streak, sessions_count, updated_at, is_public")
      .in("user_id", uniq),
    supabase.from("contributor_scores").select("user_id, display_name").in("user_id", uniq),
    getPremiumMembers(supabase, { ids: uniq }),
  ]);
  const names = new Map<string, string>();
  for (const r of (cs.data ?? []) as { user_id: string; display_name: string | null }[]) {
    if (r.display_name?.trim()) names.set(r.user_id, r.display_name.trim());
  }
  const rows = new Map(((pub.data ?? []) as ProfileRow[]).map((r) => [r.user_id, r]));
  for (const id of uniq) {
    const r = rows.get(id);
    out.set(id, {
      id,
      name: r?.username?.trim() || names.get(id) || "Athlète AVENX",
      username: r?.is_public && r.username ? r.username : null,
      avatarUrl: r?.avatar_url ?? null,
      xp: r?.total_xp ?? 0,
      streak: r?.current_streak ?? 0,
      sessions: r?.sessions_count ?? 0,
      updatedAt: r?.updated_at ?? null,
      isPublic: Boolean(r?.is_public),
      premium: prem.ids.has(id),
    });
  }
  return out;
}

export async function getFriendsData(supabase: SupabaseClient, userId: string): Promise<FriendsData> {
  const [fing, fers, blk, lb] = await Promise.all([
    supabase.from("user_follows").select("following_id, created_at").eq("follower_id", userId).order("created_at", { ascending: false }),
    supabase.from("user_follows").select("follower_id, created_at").eq("following_id", userId).order("created_at", { ascending: false }),
    supabase.rpc("avenx_list_my_blocked_users"),
    supabase.rpc("avenx_official_leaderboard_friends", { p_metric: "xp_week", p_limit: 20 }),
  ]);
  const blocked: Blocked[] = (Array.isArray(blk.data) ? blk.data : []).map((b: { user_id: string; display_label?: string; blocked_at?: string }) => ({
    id: b.user_id,
    name: b.display_label?.trim() || "Athlète AVENX",
    blockedAt: b.blocked_at ?? null,
  }));
  const blockedIds = new Set(blocked.map((b) => b.id));
  const followingIds = ((fing.data ?? []) as { following_id: string }[]).map((r) => r.following_id).filter((id) => !blockedIds.has(id));
  const followerIds = ((fers.data ?? []) as { follower_id: string }[]).map((r) => r.follower_id).filter((id) => !blockedIds.has(id));
  const entries = (lb.data as { entries?: { rank: number; display_label: string; score: number; is_self: boolean; profile_id: string }[] } | null)?.entries ?? [];
  const [people, prem] = await Promise.all([
    athletesByIds(supabase, [...followingIds, ...followerIds]),
    getPremiumMembers(supabase, { ids: entries.map((e) => e.profile_id) }),
  ]);
  return {
    following: followingIds.map((id) => people.get(id)!).filter(Boolean),
    followers: followerIds.map((id) => people.get(id)!).filter(Boolean),
    blocked,
    week: entries
      .filter((e) => !blockedIds.has(e.profile_id))
      .map((e) => ({ rank: e.rank, name: e.display_label, score: e.score, self: e.is_self, id: e.profile_id, premium: prem.ids.has(e.profile_id) })),
  };
}

/** Recherche par pseudo : pseudos de l'app iPhone et pseudos web publics. */
export async function searchAthletes(supabase: SupabaseClient, q: string, selfId: string, blocked: Set<string>) {
  const term = q.trim().replace(/[%_,()]/g, "");
  if (term.length < 2) return [];
  const [rpc, pub] = await Promise.all([
    supabase.rpc("avenx_search_users_by_display_name", { p_search: term, p_limit: 20 }),
    supabase.from("public_profiles").select("user_id").eq("is_public", true).ilike("username", `%${term}%`).limit(20),
  ]);
  const ids = [
    ...((rpc.data ?? []) as { user_id: string }[]).map((r) => r.user_id),
    ...((pub.data ?? []) as { user_id: string }[]).map((r) => r.user_id),
  ].filter((id) => id && id !== selfId && !blocked.has(id));
  const people = await athletesByIds(supabase, ids);
  return [...people.values()].slice(0, 20);
}

export async function follow(supabase: SupabaseClient, selfId: string, targetId: string) {
  if (!targetId || targetId === selfId) return { ok: false };
  const { error } = await supabase.from("user_follows").insert({ follower_id: selfId, following_id: targetId });
  return { ok: !error || error.code === "23505" };
}

export async function unfollow(supabase: SupabaseClient, selfId: string, targetId: string) {
  const { error } = await supabase.from("user_follows").delete().eq("follower_id", selfId).eq("following_id", targetId);
  return { ok: !error };
}

const okOf = (data: unknown, error: unknown) => !error && Boolean((data as { ok?: boolean } | null)?.ok);

export async function block(supabase: SupabaseClient, targetId: string) {
  const { data, error } = await supabase.rpc("avenx_block_user", { p_blocked_id: targetId });
  return { ok: okOf(data, error) };
}

export async function unblock(supabase: SupabaseClient, targetId: string) {
  const { data, error } = await supabase.rpc("avenx_unblock_user", { p_blocked_id: targetId });
  return { ok: okOf(data, error) };
}

export async function report(supabase: SupabaseClient, targetId: string, reason: ReportReason, details: string) {
  const { data, error } = await supabase.rpc("avenx_report_user", {
    p_reported_user_id: targetId,
    p_reason: reason,
    p_details: details.trim().slice(0, 500),
  });
  return { ok: okOf(data, error) };
}

/** Fil : les athlètes suivis, du plus récemment actif au moins récent. */
export function feedOf(following: Athlete[], now = Date.now()) {
  return following
    .filter((a) => a.updatedAt)
    .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
    .map((a) => {
      const min = Math.max(0, Math.round((now - new Date(a.updatedAt!).getTime()) / 60000));
      const ago =
        min < 60 ? `il y a ${Math.max(1, min)} min` : min < 1440 ? `il y a ${Math.round(min / 60)} h` : min < 2880 ? "hier" : `il y a ${Math.round(min / 1440)} j`;
      return { ...a, ago, fresh: min < 2880 };
    });
}
