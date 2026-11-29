import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { progressFromXp } from "./levels";

export type TrainingLocation = "gym" | "street_workout" | "home" | "mixed";

export type AthleteSnapshot = {
  userId: string;
  email: string | null;
  username: string | null;
  avatarUrl: string | null;
  goal: string | null;
  level: string | null;
  trainingLocation: TrainingLocation | null;
  sessionsPerWeek: number | null;
  /** Appareils cochés (user_profile.equipment, partagé avec l'app native). */
  equipment: string[];
  workoutsCompleted: number;
  streak: number;
  progress: ReturnType<typeof progressFromXp>;
  /** Salle principale choisie sur la carte (stockée dans les métadonnées du compte). */
  gym: { id: string; name: string; brand: string; city: string; lat: number; lon: number } | null;
  /** Catégorie King & Queen (user_profile.gender, partagé avec l'app native). */
  gender: "male" | "female" | null;
};

/** Lit le profil de l'athlète connecté (tables partagées avec l'app native). */
export const getAthlete = cache(async function getAthlete(): Promise<AthleteSnapshot | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [pub, prof, prog] = await Promise.all([
    supabase.from("public_profiles").select("username, avatar_url, total_xp").eq("user_id", user.id).maybeSingle(),
    supabase
      .from("user_profile")
      .select("goal, level, training_location, sessions_per_week, equipment, gender")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("user_progress")
      .select("xp_total, workouts_completed, current_streak")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const xp = Math.max(prog.data?.xp_total ?? 0, pub.data?.total_xp ?? 0);

  return {
    userId: user.id,
    email: user.email ?? null,
    username: pub.data?.username ?? null,
    avatarUrl: pub.data?.avatar_url ?? null,
    goal: prof.data?.goal ?? null,
    level: prof.data?.level ?? null,
    trainingLocation: (prof.data?.training_location as TrainingLocation | undefined) ?? null,
    sessionsPerWeek: prof.data?.sessions_per_week ?? null,
    equipment: Array.isArray(prof.data?.equipment) ? (prof.data.equipment as string[]) : [],
    workoutsCompleted: prog.data?.workouts_completed ?? 0,
    streak: prog.data?.current_streak ?? 0,
    progress: progressFromXp(xp),
    gym: parseGym(user.user_metadata?.avenx_gym),
    gender: prof.data?.gender === "male" || prof.data?.gender === "female" ? prof.data.gender : null,
  };
});

export const GOAL_LABELS: Record<string, string> = {
  muscle_gain: "Prise de muscle",
  strength: "Force",
  fat_loss: "Perte de gras",
  fitness: "Remise en forme",
  endurance: "Endurance",
  calisthenics_skills: "Calisthénie",
  mobility: "Mobilité",
};

export const LEVEL_LABELS: Record<string, string> = {
  beginner: "Débutant",
  intermediate: "Intermédiaire",
  advanced: "Confirmé",
  expert: "Expert",
};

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
  };
}
