"use client";

import { useState } from "react";

/** Suppression définitive du compte : on tape SUPPRIMER pour confirmer (exigé par Apple et Google). */
export function DeleteAccount({ storeSource }: { storeSource: "apple" | "google" | null }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/compte/supprimer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirm: text.trim().toUpperCase() }),
    }).catch(() => null);
    const data = res ? ((await res.json().catch(() => ({}))) as { ok?: boolean }) : {};
    if (data.ok) {
      window.location.href = "/suppression-compte?ok=1";
      return;
    }
    setErr("La suppression n'a pas abouti. Réessaie, ou écris à contact@avenx.app.");
    setBusy(false);
  }

  if (!open) {
    return (
      <button type="button" className="g-btn ghost" onClick={() => setOpen(true)}>
        Supprimer mon compte
      </button>
    );
  }

  return (
    <div className="form" style={{ display: "grid", gap: 10 }}>
      <p className="g-muted">
        Ton compte, ton profil, tes séances, tes programmes, ton XP et tes messages seront effacés pour de bon. Ça ne peut
        pas être annulé.
      </p>
      {storeSource && (
        <p className="g-muted" role="note">
          Ton Premium a été pris sur {storeSource === "apple" ? "l'App Store" : "Google Play"} : pense à le résilier dans
          les abonnements de ton compte {storeSource === "apple" ? "Apple" : "Google"}, sinon il continuera d&apos;être
          facturé.
        </p>
      )}
      <label>
        <span>Tape SUPPRIMER pour confirmer</span>
        <input value={text} onChange={(e) => setText(e.target.value)} autoCapitalize="characters" autoComplete="off" />
      </label>
      {err && (
        <p className="g-muted" role="alert">
          {err}
        </p>
      )}
      <div className="gm-actions">
        <button type="button" className="g-btn ghost" onClick={() => setOpen(false)} disabled={busy}>
          Annuler
        </button>
        <button type="button" className="g-btn" onClick={run} disabled={busy || text.trim().toUpperCase() !== "SUPPRIMER"}>
          {busy ? "Suppression…" : "Supprimer définitivement"}
        </button>
      </div>
    </div>
  );
}
