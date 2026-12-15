import type { SupabaseClient } from "@supabase/supabase-js";

/** Emojis autorisés (même liste que la base). Le premier sert de « like ». */
export const REACTIONS = ["❤️", "🔥", "💪", "👏", "🏆", "😮"] as const;
export type Reaction = (typeof REACTIONS)[number];

export type Activity = {
  /** Vide : pas d'activité récente, la réaction va sur le profil (« encouragement »). */
  eventId: string | null;
  kind: string;
  label: string | null;
  xp: number;
  at: string;
  /** Moins de 36 h : « vient de… ». */
  fresh: boolean;
  ago: string;
  counts: Partial<Record<Reaction, number>>;
  mine: Reaction[];
};

export type InboxItem = {
  id: string;
  emoji: Reaction;
  at: string;
  ago: string;
  seen: boolean;
  actor: string | null;
  actorAvatar: string | null;
  kind: string;
  label: string | null;
  xp: number;
};

/** « vient de valider une séance », « a relevé un défi »… */
export function activityVerb(kind: string, fresh: boolean) {
  const pre = fresh ? "vient de " : "a ";
  if (kind === "challenge_completed") return fresh ? "vient de relever un défi" : "a relevé un défi";
  if (kind === "spot_checkin") return fresh ? "vient de pointer au spot" : "a pointé au spot";
  return `${pre}${fresh ? "valider" : "validé"} une séance`;
}

/** « à ta séance », « à ton défi »… (boîte des réactions reçues). */
export function activityNoun(kind: string) {
  if (kind === "challenge_completed") return "à ton défi";
  if (kind === "spot_checkin") return "à ton passage au spot";
  if (kind === "profile") return "en t’envoyant un encouragement";
  return "à ta séance";
}

/** « à l'instant », « il y a 12 min », « il y a 3 h », « hier », « il y a 4 j ». */
export function agoLabel(iso: string, now = Date.now()) {
  const min = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (min < 2) return "à l’instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "hier" : `il y a ${d} j`;
}

/** Dernière activité publique de chaque athlète (vide si la migration n'est pas encore installée). */
export async function getLatestActivity(supabase: SupabaseClient, ids: string[]): Promise<Map<string, Activity>> {
  return (await getLatestActivityOrNull(supabase, ids)) ?? new Map<string, Activity>();
}

/**
 * Comme getLatestActivity, mais null si la fonction a échoué. Sinon, un athlète absent de la réponse
 * est soit masqué (« masquer mon activité »), soit bloqué dans un sens ou dans l'autre.
 */
export async function getLatestActivityOrNull(supabase: SupabaseClient, ids: string[]): Promise<Map<string, Activity> | null> {
  const out = new Map<string, Activity>();
  if (!ids.length) return out;
  const { data, error } = await supabase.rpc("avenx_latest_activity", { p_users: ids });
  if (error || !Array.isArray(data)) return null;
  const now = Date.now();
  for (const r of data as {
    user_id: string;
    event_id: string | null;
    kind: string;
    label: string | null;
    xp: number;
    created_at: string;
    counts: Record<string, number> | null;
    mine: string[] | null;
  }[]) {
    out.set(r.user_id, {
      eventId: r.event_id,
      kind: r.kind,
      label: r.label,
      xp: r.xp ?? 0,
      at: r.created_at,
      fresh: !!r.created_at && now - new Date(r.created_at).getTime() < 36 * 3600e3,
      ago: r.created_at ? agoLabel(r.created_at, now) : "",
      counts: (r.counts ?? {}) as Activity["counts"],
      mine: (r.mine ?? []) as Reaction[],
    });
  }
  return out;
}

export async function getUnseenReactions(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc("avenx_reactions_unseen");
  return error || typeof data !== "number" ? 0 : data;
}

export async function getReactionsInbox(supabase: SupabaseClient): Promise<InboxItem[]> {
  const { data, error } = await supabase.rpc("avenx_reactions_inbox", { p_limit: 60 });
  if (error || !Array.isArray(data)) return [];
  const now = Date.now();
  return data.map((r) => ({
    id: r.id,
    emoji: r.emoji,
    at: r.created_at,
    ago: agoLabel(r.created_at, now),
    seen: !!r.seen,
    actor: r.actor_username ?? null,
    actorAvatar: r.actor_avatar ?? null,
    kind: r.kind,
    label: r.label ?? null,
    xp: r.xp ?? 0,
  }));
}

/** Réagit à l'activité (eventId) ou, sans activité, au profil de l'athlète (targetId). */
export async function toggleReaction(supabase: SupabaseClient, eventId: string | null, targetId: string, emoji: Reaction) {
  const { data, error } = eventId
    ? await supabase.rpc("avenx_react", { p_event_id: eventId, p_emoji: emoji })
    : await supabase.rpc("avenx_react_athlete", { p_target: targetId, p_emoji: emoji });
  if (error) return { ok: false as const, reason: "error" };
  return data as { ok: boolean; on?: boolean; reason?: string };
}
