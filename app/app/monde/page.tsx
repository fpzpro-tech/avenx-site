import { cookies } from "next/headers";
import { WorldToggle } from "@/components/app/WorldToggle";
import { getAthlete } from "@/lib/game/profile";
import { createClient } from "@/lib/supabase/server";

export default async function MondePage() {
  const a = (await getAthlete())!;
  const saved = (await cookies()).get("avenx_world")?.value;
  const defaultWorld =
    saved === "salle" || saved === "spot" ? saved : a.trainingLocation === "street_workout" ? "spot" : "salle";
  const supabase = await createClient();
  const { count } = await supabase.from("spots").select("id", { count: "exact", head: true });

  return (
    <main>
      <h1 className="sr-only">Monde</h1>
      <WorldToggle defaultWorld={defaultWorld} spotCount={count ?? null} />
    </main>
  );
}
