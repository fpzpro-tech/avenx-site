"use client";

import { useState } from "react";
import type { MapMarker } from "@/components/game/NeonMap";
import { NeonMap } from "@/components/game/NeonMap";

type World = "salle" | "spot";

const MARKERS: Record<World, MapMarker[]> = {
  salle: [
    { id: "g1", x: 112, y: 150, kind: "gym" },
    { id: "g2", x: 268, y: 118, kind: "gym" },
    { id: "g3", x: 300, y: 250, kind: "gym" },
    { id: "g4", x: 150, y: 290, kind: "gym" },
    { id: "g5", x: 60, y: 90, kind: "gym" },
    { id: "c1", x: 205, y: 95, kind: "crown" },
    { id: "m1", x: 345, y: 175, kind: "mission" },
  ],
  spot: [
    { id: "s1", x: 230, y: 330, kind: "spot" },
    { id: "s2", x: 70, y: 240, kind: "spot" },
    { id: "s3", x: 320, y: 90, kind: "spot" },
    { id: "s4", x: 160, y: 120, kind: "spot" },
    { id: "m1", x: 345, y: 200, kind: "mission" },
  ],
};

const INFO: Record<World, { kicker: string; title: string; text: string }> = {
  salle: {
    kicker: "Aperçu · Étape 2",
    title: "Les salles arrivent sur la carte",
    text: "Basic-Fit, Fitness Park, L'Orange Bleue, Keepcool, On Air, Neoness, Gigafit et les salles indépendantes. Tu revendiques ta salle, tu coches ses appareils et tu défends son territoire.",
  },
  spot: {
    kicker: "Street workout",
    title: "Les spots de la communauté",
    text: "Les spots recensés dans l'app AVENX arrivent sur la carte web en même temps que les salles.",
  },
};

export function WorldToggle({ defaultWorld, spotCount }: { defaultWorld: World; spotCount: number | null }) {
  const [world, setWorld] = useState<World>(defaultWorld);
  const [selected, setSelected] = useState<string | null>(null);

  function choose(w: World) {
    setWorld(w);
    setSelected(null);
    document.cookie = `avenx_world=${w}; path=/; max-age=31536000; samesite=lax`;
  }

  const info = INFO[world];
  const markers = MARKERS[world].map((m) => ({ ...m, active: m.id === selected }));

  return (
    <div className="world">
      <div onClick={() => setSelected(null)} style={{ position: "absolute", inset: 0 }}>
        <NeonMap
          seed={world === "salle" ? 7 : 21}
          markers={markers}
          onSelect={setSelected}
          title={world === "salle" ? "Carte des salles (aperçu)" : "Carte des spots (aperçu)"}
        />
      </div>

      <div className="world-ui">
        <div className="g-panel seg" role="tablist" aria-label="Type de lieu">
          <button role="tab" aria-selected={world === "salle"} className={world === "salle" ? "on" : ""} onClick={() => choose("salle")}>
            Salle de sport
          </button>
          <button role="tab" aria-selected={world === "spot"} className={world === "spot" ? "on" : ""} onClick={() => choose("spot")}>
            Spot
          </button>
        </div>

        <div className="world-side">
          <details className="g-panel legend">
            <summary>
              <h3>
                Légende <span aria-hidden="true">▾</span>
              </h3>
            </summary>
            <ul>
              <li><i style={{ background: "var(--violet-2)" }} /> Salles de sport</li>
              <li><i style={{ background: "var(--cyan)" }} /> Spots street workout</li>
              <li><i style={{ background: "var(--gold-2)" }} /> Couronne en jeu</li>
              <li><i style={{ background: "var(--pink)" }} /> Mission</li>
            </ul>
          </details>
        </div>

        <div className="g-panel info-card g-bracket">
          <p className="g-kicker gold">{selected ? "Repère de démonstration" : info.kicker}</p>
          <h3>{selected ? "Fiche bientôt disponible" : world === "spot" && spotCount ? `${spotCount} spots recensés` : info.title}</h3>
          <p>{selected ? "Chaque lieu aura sa fiche : horaires, appareils, communauté, King & Queen et classement." : info.text}</p>
          <div className="info-rows">
            <span>Zone : niveau 1</span>
            <span>Rivaux : 0</span>
          </div>
        </div>
      </div>
    </div>
  );
}
