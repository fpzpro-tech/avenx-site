import Link from "next/link";
import { ArsenalForm } from "@/components/app/ArsenalForm";
import { getAthlete } from "@/lib/game/profile";

export const metadata = { title: "Arsenal" };

export default async function ArsenalPage() {
  const a = (await getAthlete())!;
  return (
    <main className="screen arsenal">
      <div className="screen-title rise">
        <h1>Mon arsenal</h1>
        <Link href="/app/training" className="g-tag">
          ← Training
        </Link>
      </div>
      <p className="g-muted rise">
        Touche les appareils disponibles {a.gym ? `à ${a.gym.name}` : "dans ta salle"}. Ton programme n&apos;utilisera
        que ceux-là. Tu pourras changer la liste quand tu veux.
      </p>
      <ArsenalForm userId={a.userId} initial={a.equipment} gymName={a.gym?.name ?? null} />
    </main>
  );
}
