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
  workoutsCompleted: number;
  streak: number;
  progress: ReturnType<typeof progressFromXp>;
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
      .select("goal, level, training_location, sessions_per_week")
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
    workoutsCompleted: prog.data?.workouts_completed ?? 0,
    streak: prog.data?.current_streak ?? 0,
    progress: progressFromXp(xp),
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
