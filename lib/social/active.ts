import type { SupabaseClient } from "@supabase/supabase-js";
import { progressFromXp } from "@/lib/game/levels";
import { getPremiumMembers } from "@/lib/premium/members";
import { getLatestActivityOrNull, type Activity } from "@/lib/social/reactions";

export type ActiveAthlete = {
  id: string;
  username: string;
  avatarUrl: string | null;
  level: number;
  xp: number;
  rank: ReturnType<typeof progressFromXp>["rank"];
  streak: number;
  sessions: number;
  lastActive: string | null;
  activity: Activity | null;
  premium: boolean;
};

/**
 * Athlètes actifs pour le carrousel : profils publics, les plus récemment actifs d'abord
 * (public_profiles.updated_at bouge à chaque séance), sans soi-même ni les comptes bloqués.
 */
export async function getActiveAthletes(supabase: SupabaseClient, selfId: string, limit = 12): Promise<ActiveAthlete[]> {
  const [pub, blk] = await Promise.all([
    supabase
      .from("public_profiles")
      .select("user_id, username, avatar_url, total_xp, current_streak, sessions_count, updated_at, hide_leaderboard_activity")
      .eq("is_public", true)
      .not("username", "is", null)
      .neq("user_id", selfId)
      .order("updated_at", { ascending: false, nullsFirst: false })
      .limit(limit + 10),
    supabase.rpc("avenx_list_my_blocked_users"),
  ]);
  const blocked = new Set((Array.isArray(blk.data) ? blk.data : []).map((b: { user_id: string }) => b.user_id));
  const candidates = (pub.data ?? []).filter(
    (r) => !blocked.has(r.user_id) && !r.hide_leaderboard_activity && String(r.username ?? "").trim(),
  );
  const candIds = candidates.map((r) => r.user_id);
  const [found, prem] = await Promise.all([
    getLatestActivityOrNull(supabase, candIds),
    getPremiumMembers(supabase, { ids: candIds }),
  ]);
  const acts = found ?? new Map<string, Activity>();
  // Absent de la réponse = un athlète qui m'a bloqué : il ne doit pas apparaître (et on ne pourrait pas lui réagir).
  const rows = (found ? candidates.filter((r) => found.has(r.user_id)) : candidates).slice(0, limit);
  return rows.map((r) => {
      const p = progressFromXp(r.total_xp ?? 0);
      return {
        id: r.user_id,
        username: String(r.username),
        avatarUrl: r.avatar_url ?? null,
        level: p.level,
        xp: r.total_xp ?? 0,
        rank: p.rank,
        streak: r.current_streak ?? 0,
        sessions: r.sessions_count ?? 0,
        lastActive: r.updated_at ?? null,
        activity: acts.get(r.user_id) ?? null,
        premium: prem.ids.has(r.user_id),
      };
    });
}

/** « Actif aujourd'hui », « Actif hier », « Il y a 3 j ». */
export function activeLabel(iso: string | null, now = Date.now()) {
  if (!iso) return "Membre";
  const d = Math.floor((now - new Date(iso).getTime()) / 86400e3);
  if (d <= 0) return "Actif aujourd’hui";
  if (d === 1) return "Actif hier";
  if (d < 30) return `Actif il y a ${d} j`;
  return "Membre";
}
