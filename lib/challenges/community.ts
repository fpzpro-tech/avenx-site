import type { SupabaseClient } from "@supabase/supabase-js";
import { athletesByIds } from "@/lib/social/friends";

/**
 * Défis communauté, mêmes tables que l'app iPhone (community_challenges, *_participants, *_events).
 * Chaque athlète a sa propre fenêtre : de son inscription à inscription + durée du défi.
 */

export type Category = "xp" | "streak" | "workout" | "spot" | "skills";
export type Difficulty = "easy" | "medium" | "hard" | "elite";
export type Reward = { kind: string; value: number; label: string };

export type CommunityChallenge = {
  id: string;
  kind: string;
  category: Category;
  title: string;
  description: string;
  target: number;
  unit: string;
  difficulty: Difficulty;
  days: number;
  rewards: Reward[];
  participants: number;
  top: { name: string; progress: number; self: boolean }[];
  mine: { progress: number; completed: boolean; joinedAt: string; endsAt: string } | null;
};

export const CATEGORY_LABEL: Record<Category, string> = { xp: "XP", streak: "Série", workout: "Séances", spot: "Spots", skills: "Figures" };
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: "Facile", medium: "Moyen", hard: "Difficile", elite: "Élite" };

export type ProgressContext = {
  xpSince: (from: string, to?: string) => number;
  workoutsSince: (from: string, to?: string) => number;
  spotsSince: (from: string, to?: string) => number;
  streak: number;
  maxDips: number;
  maxPullups: number;
  plankSeconds: number;
};

/** Même calcul que la base (avenx_claim_community_challenge) : seulement entre l'inscription et la fin du défi. */
export function progressOf(c: Pick<CommunityChallenge, "category" | "kind">, joinedAt: string, endsAt: string, ctx: ProgressContext) {
  switch (c.category) {
    case "xp":
      return ctx.xpSince(joinedAt, endsAt);
    case "workout":
      return ctx.workoutsSince(joinedAt, endsAt);
    case "streak":
      return ctx.streak;
    case "spot":
      return ctx.spotsSince(joinedAt, endsAt);
    case "skills":
      if (c.kind === "skill_dip") return ctx.maxDips >= 1 ? 1 : 0;
      if (c.kind === "skill_pullup") return ctx.maxPullups >= 1 ? 1 : 0;
      if (c.kind === "skill_frog_stand") return ctx.plankSeconds >= 45 ? 1 : 0;
      return 0;
  }
}

export async function getCommunityChallenges(supabase: SupabaseClient, userId: string): Promise<CommunityChallenge[]> {
  const [cat, parts] = await Promise.all([
    supabase.from("community_challenges").select("id, template_key, category, title, description, target_value, unit, difficulty, duration_days, reward_xp").eq("active", true),
    supabase.from("community_challenge_participants").select("challenge_id, user_id, progress, joined_at, completed_at").order("progress", { ascending: false }).limit(2000),
  ]);
  const rows = parts.data ?? [];
  const people = await athletesByIds(supabase, [...new Set(rows.slice(0, 300).map((r) => r.user_id))]);
  const order: Category[] = ["workout", "streak", "xp", "spot", "skills"];
  return (cat.data ?? [])
    .map((c) => {
      const ps = rows.filter((r) => r.challenge_id === c.id);
      const me = ps.find((r) => r.user_id === userId);
      const days = c.duration_days ?? 14;
      return {
        id: c.id,
        kind: c.template_key ?? "",
        category: c.category as Category,
        title: c.title,
        description: c.description ?? "",
        target: Math.max(1, c.target_value ?? 1),
        unit: c.unit ?? "",
        difficulty: (c.difficulty ?? "medium") as Difficulty,
        days,
        rewards: c.reward_xp ? [{ kind: "xp", value: c.reward_xp, label: `+${c.reward_xp} XP` }] : [],
        participants: ps.length,
        top: ps.slice(0, 5).map((r) => ({ name: people.get(r.user_id)?.name ?? "Athlète AVENX", progress: r.progress ?? 0, self: r.user_id === userId })),
        mine: me
          ? {
              progress: me.progress ?? 0,
              completed: Boolean(me.completed_at),
              joinedAt: me.joined_at,
              endsAt: new Date(new Date(me.joined_at).getTime() + days * 86400e3).toISOString(),
            }
          : null,
      } satisfies CommunityChallenge;
    })
    .sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.target - b.target);
}

export async function joinChallenge(supabase: SupabaseClient, userId: string, c: CommunityChallenge, label: string) {
  const { error } = await supabase.from("community_challenge_participants").insert({ challenge_id: c.id, user_id: userId, progress: 0 });
  if (error && error.code !== "23505") return { ok: false };
  await supabase.from("community_challenge_events").insert({ challenge_id: c.id, user_id: userId, kind: "challenge_joined", actor_public_label: label, progress_snapshot: 0 });
  return { ok: true };
}

export async function leaveChallenge(supabase: SupabaseClient, userId: string, id: string) {
  const { error } = await supabase.from("community_challenge_participants").delete().eq("challenge_id", id).eq("user_id", userId);
  return { ok: !error };
}

/** Récompense vérifiée par la base (avenx_claim_community_challenge). */
export async function claimChallenge(supabase: SupabaseClient, id: string) {
  const { data, error } = await supabase.rpc("avenx_claim_community_challenge", { p_challenge_id: id });
  if (error) return { ok: false, pending: error.code === "PGRST202" || error.code === "42883", xp: 0 };
  const r = (data ?? {}) as { ok?: boolean; xp?: number; reason?: string };
  return { ok: Boolean(r.ok), pending: false, xp: r.xp ?? 0, reason: r.reason };
}

export function isOver(endsAt: string, now = Date.now()) {
  return new Date(endsAt).getTime() <= now;
}

export function timeLeft(endsAt: string, now = Date.now()) {
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return "Terminé";
  const h = Math.floor(ms / 3600000);
  const d = Math.floor(h / 24);
  if (d >= 1) return `${d} j restant${d > 1 ? "s" : ""}`;
  if (h >= 1) return `${h} h restantes`;
  return `${Math.max(1, Math.floor(ms / 60000))} min`;
}
