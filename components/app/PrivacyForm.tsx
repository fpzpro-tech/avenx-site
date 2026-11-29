"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Props = { userId: string; isPublic: boolean; hideActivity: boolean };

function Toggle({ label, help, value, onChange, disabled }: { label: string; help: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="g-panel priv-row">
      <span>
        <strong>{label}</strong>
        <small>{help}</small>
      </span>
      <input type="checkbox" role="switch" checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function PrivacyForm({ userId, isPublic, hideActivity }: Props) {
  const [pub, setPub] = useState(isPublic);
  const [hide, setHide] = useState(hideActivity);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  async function save(next: { is_public: boolean; hide_leaderboard_activity: boolean }) {
    setState("saving");
    const { error } = await createClient().from("public_profiles").update(next).eq("user_id", userId);
    setState(error ? "error" : "saved");
    if (error) {
      setPub(isPublic);
      setHide(hideActivity);
    }
  }

  return (
    <div className="priv">
      <Toggle
        label="Profil public"
        help="Ton pseudo, ton niveau et tes séances sont visibles des autres athlètes et sur ton lien de partage."
        value={pub}
        disabled={state === "saving"}
        onChange={(v) => {
          setPub(v);
          save({ is_public: v, hide_leaderboard_activity: hide });
        }}
      />
      <Toggle
        label="Masquer mon activité des classements"
        help="Tu n'apparais plus dans les classements de salle, de spot ni dans King & Queen. Tes séances et ton XP restent comptés pour toi."
        value={hide}
        disabled={state === "saving"}
        onChange={(v) => {
          setHide(v);
          save({ is_public: pub, hide_leaderboard_activity: v });
        }}
      />
      <p className={`g-mono priv-state${state === "error" ? " gm-error" : ""}`} aria-live="polite">
        {state === "saving" ? "Enregistrement…" : state === "saved" ? "Enregistré" : state === "error" ? "Non enregistré, réessaie." : ""}
      </p>
    </div>
  );
}

const EXPORT_TABLES: { table: string; key: string }[] = [
  { table: "public_profiles", key: "user_id" },
  { table: "user_profile", key: "user_id" },
  { table: "user_progress", key: "user_id" },
  { table: "xp_events", key: "user_id" },
  { table: "workout_sessions", key: "user_id" },
  { table: "ai_weekly_programs", key: "user_id" },
  { table: "user_challenges", key: "user_id" },
  { table: "user_badges", key: "user_id" },
];

/** Export RGPD : toutes les lignes de l'athlète, dans un fichier JSON. */
export function ExportData({ userId, email }: { userId: string; email: string | null }) {
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const sb = createClient();
    const out: Record<string, unknown> = { exported_at: new Date().toISOString(), account: { id: userId, email } };
    for (const t of EXPORT_TABLES) {
      const { data } = await sb.from(t.table).select("*").eq(t.key, userId).limit(5000);
      out[t.table] = data ?? [];
    }
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `avenx-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setBusy(false);
  }

  return (
    <button className="g-btn ghost" onClick={run} disabled={busy}>
      {busy ? "Préparation…" : "Télécharger mes données"}
    </button>
  );
}
