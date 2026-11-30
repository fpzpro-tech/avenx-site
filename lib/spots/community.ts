import type { SupabaseClient } from "@supabase/supabase-js";
import { athletesByIds } from "@/lib/social/friends";

/**
 * Communauté d'un spot, reprise de l'app iPhone : passages (spot_checkins + spot_activity_events),
 * classements (avenx_spot_social_snapshot) et sessions collectives (spot_events, spot_event_participants).
 */

export type Spot = { id: string; name: string; city: string; address: string; description: string; lat: number; lon: number; imageUrl: string | null };

export type SpotSnapshot = {
  totalSessions: number;
  checkins: { id: string; at: string; who: string }[];
  activity: { id: string; kind: string; at: string; who: string }[];
  leaderboard: { rank: number; who: string; sessions: number }[];
  streaks: { rank: number; who: string; days: number }[];
};

export type Level = "beginner" | "intermediate" | "advanced" | "mixed";
export const LEVEL_LABEL: Record<Level, string> = { beginner: "Débutant", intermediate: "Intermédiaire", advanced: "Avancé", mixed: "Tous niveaux" };

export type Meetup = {
  id: string;
  creatorId: string;
  title: string;
  description: string;
  startsAt: string;
  level: Level;
  max: number | null;
  cancelled: boolean;
  participants: { id: string; name: string }[];
  joined: boolean;
};

export const ACTIVITY_LABEL: Record<string, string> = {
  spot_check_in: "est passé sur le spot",
  workout_completed_at_spot: "a fini une séance ici",
  new_spot_record: "a battu un record du spot",
  spot_streak_reached: "a atteint une série sur ce spot",
};

const str = (v: unknown, d = "") => (typeof v === "string" && v.trim() ? v.trim() : d);
const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

export async function getSpot(supabase: SupabaseClient, id: string): Promise<Spot | null> {
  const { data } = await supabase
    .from("spots")
    .select("id, name, city, address, description, latitude, longitude, image_url")
    .eq("id", id)
    .eq("verified", true)
    .maybeSingle();
  if (!data) return null;
  return {
    id: String(data.id),
    name: str(data.name, "Spot street workout"),
    city: str(data.city),
    address: str(data.address),
    description: str(data.description),
    lat: data.latitude,
    lon: data.longitude,
    imageUrl: data.image_url ?? null,
  };
}

export async function getSnapshot(supabase: SupabaseClient, spotId: string): Promise<SpotSnapshot> {
  const { data } = await supabase.rpc("avenx_spot_social_snapshot", { p_spot_id: spotId });
  const r = (data ?? {}) as Record<string, unknown>;
  return {
    totalSessions: n(r.totalSessionsOnSpot),
    checkins: arr(r.recentCheckins).map((c) => ({ id: str(c.id), at: str(c.at), who: str(c.actorLabel, "Athlète AVENX") })),
    activity: arr(r.recentEvents).map((e) => ({ id: str(e.id), kind: str(e.kind), at: str(e.at), who: str(e.actorLabel, "Athlète AVENX") })),
    leaderboard: arr(r.leaderboard).map((l) => ({ rank: n(l.rank), who: str(l.actorLabel, "Athlète AVENX"), sessions: n(l.sessions) })),
    streaks: arr(r.streakLeaders).map((l) => ({ rank: n(l.rank), who: str(l.actorLabel, "Athlète AVENX"), days: n(l.streakDays) })),
  };
}

export async function getMeetups(supabase: SupabaseClient, spotId: string, selfId: string | null): Promise<Meetup[]> {
  const { data } = await supabase
    .from("spot_events")
    .select("id, creator_id, title, description, starts_at, level_hint, max_participants, cancelled")
    .eq("spot_id", spotId)
    .order("starts_at", { ascending: true })
    .limit(60);
  const rows = data ?? [];
  if (!rows.length) return [];
  const { data: parts } = await supabase
    .from("spot_event_participants")
    .select("event_id, user_id")
    .in("event_id", rows.map((r) => r.id));
  const people = await athletesByIds(supabase, (parts ?? []).map((p) => p.user_id));
  return rows.map((r) => {
    const ps = (parts ?? []).filter((p) => p.event_id === r.id);
    return {
      id: r.id,
      creatorId: r.creator_id,
      title: str(r.title, "Session"),
      description: str(r.description),
      startsAt: r.starts_at,
      level: (["beginner", "intermediate", "advanced", "mixed"].includes(r.level_hint) ? r.level_hint : "mixed") as Level,
      max: r.max_participants ?? null,
      cancelled: Boolean(r.cancelled),
      participants: ps.map((p) => ({ id: p.user_id, name: people.get(p.user_id)?.name ?? "Athlète AVENX" })),
      joined: Boolean(selfId && ps.some((p) => p.user_id === selfId)),
    };
  });
}

/** Libellé public de l'athlète (pseudo web, sinon pseudo iPhone). */
export async function publicLabel(supabase: SupabaseClient, userId: string, username: string | null) {
  if (username?.trim()) return username.trim();
  const { data } = await supabase.from("contributor_scores").select("display_name").eq("user_id", userId).maybeSingle();
  return str(data?.display_name, "Athlète AVENX");
}

export async function checkIn(supabase: SupabaseClient, userId: string, spotId: string, label: string) {
  const a = await supabase.from("spot_checkins").insert({ spot_id: spotId, user_id: userId });
  const b = await supabase.from("spot_activity_events").insert({ spot_id: spotId, user_id: userId, kind: "spot_check_in", actor_public_label: label, meta: {} });
  return { ok: !a.error || !b.error };
}

export async function createMeetup(
  supabase: SupabaseClient,
  userId: string,
  spotId: string,
  input: { title: string; description: string; startsAt: Date; level: Level; max: number | null },
) {
  const title = input.title.trim();
  if (title.length < 2) return { ok: false, reason: "Donne un titre d'au moins 2 caractères." };
  if (!Number.isFinite(input.startsAt.getTime()) || input.startsAt.getTime() < Date.now() - 60_000)
    return { ok: false, reason: "Choisis une date à venir." };
  const max = input.max == null ? null : Math.min(200, Math.max(2, Math.floor(input.max)));
  const { data, error } = await supabase
    .from("spot_events")
    .insert({
      spot_id: spotId,
      creator_id: userId,
      title,
      description: input.description.trim().slice(0, 500),
      starts_at: input.startsAt.toISOString(),
      level_hint: input.level,
      max_participants: max,
    })
    .select("id")
    .maybeSingle();
  if (error || !data) return { ok: false, reason: "La session n'a pas pu être créée. Réessaie." };
  // Le créateur participe d'office.
  await supabase.from("spot_event_participants").insert({ event_id: data.id, user_id: userId });
  return { ok: true, reason: null };
}

export async function joinMeetup(supabase: SupabaseClient, userId: string, m: Meetup) {
  if (m.cancelled) return { ok: false, reason: "Cette session est annulée." };
  if (new Date(m.startsAt).getTime() < Date.now()) return { ok: false, reason: "Cette session est passée." };
  if (m.max != null) {
    const { count } = await supabase.from("spot_event_participants").select("id", { count: "exact", head: true }).eq("event_id", m.id);
    if ((count ?? 0) >= m.max) return { ok: false, reason: "Session complète." };
  }
  const { error } = await supabase.from("spot_event_participants").insert({ event_id: m.id, user_id: userId });
  return { ok: !error || error.code === "23505", reason: error && error.code !== "23505" ? "Inscription impossible. Réessaie." : null };
}

export async function leaveMeetup(supabase: SupabaseClient, userId: string, id: string) {
  const { error } = await supabase.from("spot_event_participants").delete().eq("event_id", id).eq("user_id", userId);
  return { ok: !error };
}

export async function cancelMeetup(supabase: SupabaseClient, userId: string, id: string) {
  const { error } = await supabase.from("spot_events").update({ cancelled: true }).eq("id", id).eq("creator_id", userId);
  return { ok: !error };
}

export function splitMeetups(list: Meetup[], now = Date.now()) {
  const upcoming = list.filter((m) => !m.cancelled && new Date(m.startsAt).getTime() >= now - 2 * 3600e3);
  const past = list.filter((m) => !upcoming.includes(m)).reverse().slice(0, 8);
  return { upcoming, past };
}

export function agoLabel(at: string, now = Date.now()) {
  const min = Math.max(1, Math.round((now - new Date(at).getTime()) / 60000));
  return min < 60 ? `il y a ${min} min` : min < 1440 ? `il y a ${Math.round(min / 60)} h` : min < 2880 ? "hier" : `il y a ${Math.round(min / 1440)} j`;
}
