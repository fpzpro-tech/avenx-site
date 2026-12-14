import { cache } from "react";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { progressFromXp } from "./levels";
import { PREFS_KEY, gearFor, readPrefs, type Place } from "@/lib/coach/prefs";

export type TrainingLocation = "gym" | "street_workout" | "home" | "mixed";

export type AthleteSnapshot = {
  userId: string;
  email: string | null;
  username: string | null;
  avatarUrl: string | null;
  /** Objectif principal (le premier des objectifs choisis). */
  goal: string | null;
  /** Jusqu'à 3 objectifs, le principal en premier. */
  goals: string[];
  level: string | null;
  trainingLocation: TrainingLocation | null;
  /** Tous les lieux d'entraînement choisis (salle, spot, maison). */
  places: Place[];
  sessionsPerWeek: number | null;
  /** Appareils cochés (user_profile.equipment, partagé avec l'app native). */
  equipment: string[];
  /** Matériel pour composer les séances : cochés + ce qu'offrent les lieux choisis (barres d'un spot). */
  gear: string[];
  workoutsCompleted: number;
  streak: number;
  progress: ReturnType<typeof progressFromXp>;
  /** Salle principale choisie sur la carte (stockée dans les métadonnées du compte). */
  gym: { id: string; name: string; brand: string; city: string; lat: number; lon: number; since?: string } | null;
  /** Catégorie King & Queen (user_profile.gender, partagé avec l'app native). */
  gender: "male" | "female" | null;
  /** Âge déclaré (facultatif). */
  age: number | null;
  /** Gêne libre du bilan (user_metadata.avenx_health), brute : à lire avec readHealth. */
  healthRaw: unknown;
};

/** Lit le profil de l'athlète connecté (tables partagées avec l'app native). */
export const getAthlete = cache(async function getAthlete(): Promise<AthleteSnapshot | null> {
  const [supabase, user] = await Promise.all([createClient(), getAuthUser()]);
  if (!user) return null;

  const [pub, prof, prog] = await Promise.all([
    supabase.from("public_profiles").select("username, avatar_url, total_xp").eq("user_id", user.id).maybeSingle(),
    supabase
      .from("user_profile")
      .select("goal, level, training_location, sessions_per_week, equipment, gender, age")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("user_progress")
      .select("xp_total, workouts_completed, current_streak")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const prefs = readPrefs(prof.data, user.user_metadata?.[PREFS_KEY]);
  const equipment = Array.isArray(prof.data?.equipment) ? (prof.data.equipment as string[]) : [];
  const xp = Math.max(prog.data?.xp_total ?? 0, pub.data?.total_xp ?? 0);

  return {
    userId: user.id,
    email: user.email ?? null,
    username: pub.data?.username ?? null,
    avatarUrl: pub.data?.avatar_url ?? null,
    goal: prefs.goals[0] ?? prof.data?.goal ?? null,
    goals: prefs.goals,
    level: prof.data?.level ?? null,
    trainingLocation: (prof.data?.training_location as TrainingLocation | undefined) ?? null,
    places: prefs.places,
    sessionsPerWeek: prof.data?.sessions_per_week ?? null,
    equipment,
    gear: gearFor(equipment, prefs.places),
    workoutsCompleted: prog.data?.workouts_completed ?? 0,
    streak: prog.data?.current_streak ?? 0,
    progress: progressFromXp(xp),
    gym: parseGym(user.user_metadata?.avenx_gym),
    gender: prof.data?.gender === "male" || prof.data?.gender === "female" ? prof.data.gender : null,
    age: typeof prof.data?.age === "number" ? prof.data.age : null,
    healthRaw: user.user_metadata?.avenx_health ?? null,
  };
});

export { GOAL_LABELS, LEVEL_LABELS } from "./labels";

function parseGym(v: unknown): AthleteSnapshot["gym"] {
  if (!v || typeof v !== "object") return null;
  const g = v as Record<string, unknown>;
  if (typeof g.id !== "string" || typeof g.lat !== "number" || typeof g.lon !== "number") return null;
  return {
    id: g.id,
    name: String(g.name ?? "Ma salle"),
    brand: String(g.brand ?? "independante"),
    city: String(g.city ?? ""),
    lat: g.lat,
    lon: g.lon,
    ...(typeof g.since === "string" ? { since: g.since } : {}),
  };
}
