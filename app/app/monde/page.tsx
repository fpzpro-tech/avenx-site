import { cookies } from "next/headers";
import { WorldToggle } from "@/components/app/WorldToggle";
import { getAthlete } from "@/lib/game/profile";
import { createClient } from "@/lib/supabase/server";

const nf = new Intl.NumberFormat("fr-FR");

export default async function MondePage() {
  const a = (await getAthlete())!;
  const saved = (await cookies()).get("avenx_world")?.value;
  const defaultWorld =
    saved === "salle" || saved === "spot" ? saved : a.trainingLocation === "street_workout" ? "spot" : "salle";
  const supabase = await createClient();
  const { count: spotCount } = await supabase.from("spots").select("id", { count: "exact", head: true });

  const salle = (
    <div className="ax-world ax-world-salle">
      <div className="ax-map-teaser" aria-hidden="true">
        <span style={{ left: "22%", top: "38%" }} />
        <span style={{ left: "58%", top: "26%" }} />
        <span style={{ left: "71%", top: "64%" }} />
        <span style={{ left: "36%", top: "72%" }} />
      </div>
      <h2>Ta salle, ton territoire</h2>
      <p className="ax-muted">
        La carte des salles arrive très vite : Basic-Fit, Fitness Park, L&apos;Orange Bleue, Keepcool, On Air,
        Neoness, Gigafit et les salles indépendantes. Tu choisiras ta salle principale, puis tu cocheras les
        appareils disponibles pour recevoir un programme fait pour elle.
      </p>
      <p className="ax-note">Étape suivante du chantier : carte, fiches salles et catalogue d&apos;appareils.</p>
    </div>
  );

  const spot = (
    <div className="ax-world ax-world-spot">
      <h2>{spotCount ? `${nf.format(spotCount)} spots recensés` : "Les spots de street workout"}</h2>
      <p className="ax-muted">
        Les spots de l&apos;app AVENX arrivent sur la carte web en même temps que les salles. En attendant, ils
        restent disponibles dans l&apos;app iPhone.
      </p>
    </div>
  );

  return (
    <>
      <h1 className="ax-page-title">Monde</h1>
      <WorldToggle defaultWorld={defaultWorld} salle={salle} spot={spot} />
    </>
  );
}
