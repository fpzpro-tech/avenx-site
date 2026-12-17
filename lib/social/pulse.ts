import type { SupabaseClient } from "@supabase/supabase-js";
import { getGymBoard } from "@/lib/game/competition";
import { getLatestActivity } from "@/lib/social/reactions";

/**
 * « Ton cercle bouge » : la dernière activité des athlètes que je suis et des membres
 * de ma salle (ceux qui ont déjà marqué des points ce mois-ci), pour la notification
 * discrète et le compteur d'XP qui s'anime.
 *
 * Aucune nouvelle table : on réutilise user_follows, avenx_gym_board et
 * avenx_latest_activity (qui écarte déjà les profils privés, masqués et bloqués).
 */

export type PulseItem = {
  id: string;
  username: string;
  avatarUrl: string | null;
  /** XP total actuel de l'athlète. */
  xp: number;
  /** XP gagnée par cette activité. */
  gained: number;
  kind: string;
  at: string;
  /** Ami suivi ou membre de ma salle. */
  relation: "ami" | "salle";
};

/** Événement lu par la barre d'onglets pour allumer le point sur Social. */
export const PULSE_EVENT = "avenx:pulse";

/** Au-delà, l'activité n'est plus « fraîche » : pas de notification. */
export const PULSE_WINDOW_MS = 36 * 3600e3;

export async function getCirclePulse(supabase: SupabaseClient, selfId: string, gymId: string | null): Promise<PulseItem[]> {
  const [fol, board] = await Promise.all([
    supabase.from("user_follows").select("following_id").eq("follower_id", selfId).limit(200),
    gymId ? getGymBoard(supabase, gymId).catch(() => null) : Promise.resolve(null),
  ]);
  const friends = new Set(((fol.data ?? []) as { following_id: string }[]).map((r) => r.following_id).filter((id) => id && id !== selfId));

  // Le classement de la salle donne des pseudos : on retrouve leurs identifiants.
  const gymNames = [...new Set((board?.entries ?? []).filter((e) => !e.is_self && e.username).map((e) => e.username))].slice(0, 50);
  const gym = new Set<string>();
  if (gymNames.length) {
    const { data } = await supabase.from("public_profiles").select("user_id").in("username", gymNames);
    for (const r of (data ?? []) as { user_id: string }[]) if (r.user_id !== selfId) gym.add(r.user_id);
  }

  // avenx_latest_activity lit 40 athlètes au plus : les amis passent d'abord.
  const ids = [...friends, ...[...gym].filter((id) => !friends.has(id))].slice(0, 40);
  if (!ids.length) return [];
  const [acts, pub] = await Promise.all([
    getLatestActivity(supabase, ids),
    supabase.from("public_profiles").select("user_id, username, avatar_url, total_xp").in("user_id", ids),
  ]);
  const now = Date.now();
  const out: PulseItem[] = [];
  for (const r of (pub.data ?? []) as { user_id: string; username: string | null; avatar_url: string | null; total_xp: number | null }[]) {
    const act = acts.get(r.user_id);
    if (!act?.eventId || !act.at || !r.username?.trim()) continue;
    if (now - new Date(act.at).getTime() > PULSE_WINDOW_MS) continue;
    out.push({
      id: r.user_id,
      username: r.username,
      avatarUrl: r.avatar_url ?? null,
      xp: r.total_xp ?? 0,
      gained: act.xp,
      kind: act.kind,
      at: act.at,
      relation: friends.has(r.user_id) ? "ami" : "salle",
    });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

/** « vient de valider une séance », « vient de relever un défi »… */
export function pulseVerb(kind: string) {
  if (kind === "challenge_completed") return "vient de relever un défi";
  if (kind === "spot_checkin") return "vient de pointer au spot";
  return "vient de valider une séance";
}

/* ---------- Mémoire locale : ce que j'ai déjà vu sur cet appareil ---------- */

const XP_KEY = "avenx.xpSeen";

/** Dernier total d'XP affiché pour chaque athlète, sur cet appareil. */
export function readSeenXp(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(XP_KEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export function writeSeenXp(id: string, xp: number) {
  try {
    const map = readSeenXp();
    delete map[id];
    map[id] = xp;
    // On garde les 300 derniers athlètes vus, pas plus.
    const keys = Object.keys(map);
    for (const k of keys.slice(0, Math.max(0, keys.length - 300))) delete map[k];
    localStorage.setItem(XP_KEY, JSON.stringify(map));
  } catch {
    /* stockage plein ou désactivé : tant pis pour l'animation */
  }
}
