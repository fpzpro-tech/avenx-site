import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingForm } from "@/components/app/OnboardingForm";
import { getAthlete } from "@/lib/game/profile";
import "../app/app.css";

export const metadata: Metadata = { title: "Bienvenue · AVENX", robots: { index: false } };

export default async function BienvenuePage() {
  const athlete = await getAthlete();
  if (!athlete) redirect("/connexion");

  return (
    <div className="ax ax-auth">
      <div className="ax-auth-inner">
        <span className="ax-wordmark">AVENX</span>
        <OnboardingForm
          initial={{
            username: athlete.username ?? "",
            trainingLocation: athlete.trainingLocation ?? "gym",
            goal: athlete.goal ?? "muscle_gain",
            level: athlete.level ?? "beginner",
            sessionsPerWeek: athlete.sessionsPerWeek ?? 3,
          }}
        />
      </div>
    </div>
  );
}
