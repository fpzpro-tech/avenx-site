"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { MachineIcon } from "@/components/game/MachineIcon";
import { CATEGORY_LABEL, EQUIPMENT, PRESETS, type EquipmentCategory } from "@/lib/training/equipment";
import { createClient } from "@/lib/supabase/client";

const CATS = Object.keys(CATEGORY_LABEL) as EquipmentCategory[];

export function ArsenalForm({ userId, initial, gymName }: { userId: string; initial: string[]; gymName: string | null }) {
  const router = useRouter();
  const [owned, setOwned] = useState<Set<string>>(() => new Set(initial));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = useMemo(
    () => owned.size !== initial.length || initial.some((x) => !owned.has(x)),
    [owned, initial],
  );

  function toggle(id: string) {
    setOwned((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleCat(cat: EquipmentCategory) {
    const ids = EQUIPMENT.filter((e) => e.cat === cat).map((e) => e.id);
    const all = ids.every((id) => owned.has(id));
    setOwned((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (all) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    const { error } = await createClient()
      .from("user_profile")
      .upsert({ user_id: userId, equipment: [...owned] }, { onConflict: "user_id" });
    setSaving(false);
    if (error) {
      setError("Impossible d'enregistrer. Vérifie ta connexion et réessaie.");
      return;
    }
    router.push("/app/training?arsenal=1");
    router.refresh();
  }

  return (
    <>
      <section className="rise">
        <p className="g-kicker">Pré-remplir</p>
        <div className="gm-brands" style={{ marginTop: 8, flexWrap: "wrap" }}>
          {PRESETS.map((p) => (
            <button key={p.id} type="button" onClick={() => setOwned(new Set(p.items))}>
              {p.label}
            </button>
          ))}
          <button type="button" onClick={() => setOwned(new Set())}>
            Tout décocher
          </button>
        </div>
      </section>

      {CATS.map((cat) => {
        const items = EQUIPMENT.filter((e) => e.cat === cat);
        const n = items.filter((e) => owned.has(e.id)).length;
        return (
          <section key={cat} className="rise">
            <div className="g-panel-head">
              <h2>{CATEGORY_LABEL[cat]}</h2>
              <button type="button" className="arsenal-all" onClick={() => toggleCat(cat)}>
                {n === items.length ? "Aucun" : "Tous"} · {n}/{items.length}
              </button>
            </div>
            <div className="machines">
              {items.map((e) => {
                const on = owned.has(e.id);
                return (
                  <button
                    key={e.id}
                    type="button"
                    className={`g-panel machine pick${on ? " on" : ""}`}
                    aria-pressed={on}
                    onClick={() => toggle(e.id)}
                  >
                    <MachineIcon id={e.icon} />
                    <span>{e.name}</span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}

      <div className="arsenal-bar">
        <div className="g-panel arsenal-bar-inner">
          <p>
            <b>{owned.size}</b> appareil{owned.size > 1 ? "s" : ""}
            {gymName ? <small> · {gymName}</small> : null}
            {error ? <small className="gm-error"> · {error}</small> : null}
          </p>
          <button type="button" className="g-btn gold" onClick={save} disabled={saving || (!dirty && initial.length > 0)}>
            {saving ? "…" : "Valider"}
          </button>
        </div>
      </div>
    </>
  );
}
