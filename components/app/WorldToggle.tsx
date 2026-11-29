"use client";

import { useState } from "react";

type World = "salle" | "spot";

export function WorldToggle({
  defaultWorld,
  salle,
  spot,
}: {
  defaultWorld: World;
  salle: React.ReactNode;
  spot: React.ReactNode;
}) {
  const [world, setWorld] = useState<World>(defaultWorld);

  function choose(w: World) {
    setWorld(w);
    document.cookie = `avenx_world=${w}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <>
      <div className="ax-segment" role="tablist" aria-label="Type de lieu">
        <button role="tab" aria-selected={world === "salle"} className={world === "salle" ? "on" : ""} onClick={() => choose("salle")}>
          Salle de sport
        </button>
        <button role="tab" aria-selected={world === "spot"} className={world === "spot" ? "on" : ""} onClick={() => choose("spot")}>
          Spot street workout
        </button>
      </div>
      <div role="tabpanel">{world === "salle" ? salle : spot}</div>
    </>
  );
}
