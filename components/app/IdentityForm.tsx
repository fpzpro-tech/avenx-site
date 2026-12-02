"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Homme / femme (personnage et catégorie King ou Queen) et âge facultatif.
 * Le sexe se choisit une seule fois (inscription, ou ici s'il manque) : ensuite il est fixé.
 */
export function IdentityForm({ userId, gender, age }: { userId: string; gender: "male" | "female" | null; age: number | null }) {
  const router = useRouter();
  const [g, setG] = useState(gender);
  const [a, setA] = useState(age ? String(age) : "");
  const [state, setState] = useState<"idle" | "busy" | "ok" | "err">("idle");

  async function save(nextG: "male" | "female" | null, nextA: string) {
    const n = nextA.trim() ? parseInt(nextA, 10) : null;
    if (n !== null && !(n >= 13 && n <= 99)) return setState("err");
    setState("busy");
    const { error } = await createClient().from("user_profile").upsert({ user_id: userId, gender: nextG, age: n }, { onConflict: "user_id" });
    setState(error ? "err" : "ok");
    if (!error) router.refresh();
  }

  return (
    <div className="g-panel pad id-form rise">
      <p className="g-kicker">Ton personnage</p>
      {gender ? (
        <p className="id-locked">
          <b>{gender === "male" ? "Homme" : "Femme"}</b>
          <span className="g-muted">Ton personnage {gender === "male" ? "homme" : "femme"} évolue avec ton niveau.</span>
        </p>
      ) : (
        <div className="seg" role="radiogroup" aria-label="Homme ou femme">
          {(["male", "female"] as const).map((v) => (
            <button
              key={v}
              role="radio"
              aria-checked={g === v}
              className={g === v ? "on" : ""}
              disabled={state === "busy"}
              onClick={() => {
                setG(v);
                save(v, a);
              }}
            >
              {v === "male" ? "Homme" : "Femme"}
            </button>
          ))}
        </div>
      )}
      <label className="id-age">
        <span>Âge (facultatif)</span>
        <input
          inputMode="numeric"
          value={a}
          placeholder="—"
          onChange={(e) => setA(e.target.value.replace(/\D/g, "").slice(0, 2))}
          onBlur={() => a !== (age ? String(age) : "") && save(g, a)}
        />
      </label>
      {state === "ok" && <p className="g-muted fr-help">Enregistré.</p>}
      {state === "err" && <p className="gm-error">Âge entre 13 et 99 ans, ou réessaie plus tard.</p>}
    </div>
  );
}
