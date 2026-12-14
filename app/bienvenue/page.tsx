import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingForm } from "@/components/app/OnboardingForm";
import { Logo } from "@/components/game/Logo";
import { NeonMap } from "@/components/game/NeonMap";
import { getAthlete } from "@/lib/game/profile";

export const metadata: Metadata = { title: "Crée ton personnage · AVENX", robots: { index: false } };

export default async function BienvenuePage() {
  const athlete = await getAthlete();
  if (!athlete) redirect("/connexion");

  return (
    <div className="gate">
      <NeonMap seed={5} rotate={-24} player={null} title="Ville de nuit" />
      <div className="gate-inner" style={{ maxWidth: 760 }}>
        <Logo small />
        <OnboardingForm
          initial={{
            username: athlete.username ?? "",
            places: athlete.places.length ? athlete.places : ["gym"],
            goals: athlete.goals.length ? athlete.goals : ["muscle_gain"],
            level: athlete.level ?? "beginner",
            sessionsPerWeek: athlete.sessionsPerWeek ?? 3,
            gender: athlete.gender ?? "",
            age: athlete.age ? String(athlete.age) : "",
          }}
        />
      </div>
    </div>
  );
}
