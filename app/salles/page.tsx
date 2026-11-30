import type { Metadata } from "next";
import { GymMap } from "@/components/map/GymMap";
import { PublicNav } from "@/components/site/PublicNav";

export const metadata: Metadata = {
  title: "Carte des salles de sport en France · AVENX",
  description:
    "Toutes les salles de sport de France sur une carte : Basic-Fit, Fitness Park, L'Orange Bleue, Keepcool, salles indépendantes et box de CrossFit. Trouve la tienne et entre au classement.",
  alternates: { canonical: "/salles" },
};

export default function SallesPage() {
  return (
    <div className="g-world landing">
      <PublicNav back="/" />
      <main>
        <h1 className="sr-only">Carte des salles de sport en France</h1>
        <GymMap mode="public" />
      </main>
    </div>
  );
}
