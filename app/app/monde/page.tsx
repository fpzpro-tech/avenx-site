import { cookies } from "next/headers";
import { GymMap } from "@/components/map/GymMap";
import { getAthlete } from "@/lib/game/profile";
import type { BrandKey } from "@/lib/gyms/brands";

export const metadata = { title: "Monde" };

export default async function MondePage({ searchParams }: { searchParams: Promise<{ salle?: string }> }) {
  const a = (await getAthlete())!;
  const { salle } = await searchParams;
  const saved = (await cookies()).get("avenx_world")?.value;
  const defaultWorld =
    salle ? "salle" : saved === "salle" || saved === "spot" ? saved : a.places.includes("street_workout") && !a.places.includes("gym") ? "spot" : "salle";

  return (
    <main>
      <h1 className="sr-only">Monde</h1>
      <GymMap
        mode="app"
        defaultWorld={defaultWorld}
        focusId={salle ?? null}
        myGym={a.gym ? { ...a.gym, brand: a.gym.brand as BrandKey } : null}
      />
    </main>
  );
}
