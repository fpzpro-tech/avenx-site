"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { BetaFeedback } from "@/lib/admin";
import { createClient } from "@/lib/supabase/client";

function useAct() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(fn: () => Promise<{ error: unknown } | void>) {
    setBusy(true);
    setError(null);
    const res = await fn().catch((e: unknown) => ({ error: e }));
    setBusy(false);
    if (res && res.error) setError("Action refusée. Vérifie tes droits admin.");
    else router.refresh();
  }
  return { busy, error, run };
}

/** Photo ou correction proposée pour un spot (spot_updates). */
export function SpotUpdateActions({ id, spotId, imageUrl }: { id: number; spotId: string; imageUrl: string | null }) {
  const { busy, error, run } = useAct();
  const sb = createClient();
  return (
    <div className="adm-actions">
      <button
        className="g-btn gold"
        disabled={busy}
        onClick={() =>
          run(async () => {
            const r = await sb.from("spot_updates").update({ status: "approved" }).eq("id", id);
            if (r.error) return r;
            if (imageUrl) return sb.from("spots").update({ image_url: imageUrl }).eq("id", spotId);
          })
        }
      >
        Valider
      </button>
      <button className="g-btn ghost" disabled={busy} onClick={() => run(async () => sb.from("spot_updates").update({ status: "rejected" }).eq("id", id))}>
        Refuser
      </button>
      {error && <p className="gm-error">{error}</p>}
    </div>
  );
}

export function SpotPhotoActions({ id }: { id: string }) {
  const { busy, error, run } = useAct();
  const sb = createClient();
  return (
    <div className="adm-actions">
      <button className="g-btn gold" disabled={busy} onClick={() => run(async () => sb.from("spot_photos").update({ status: "approved" }).eq("id", id))}>
        Valider
      </button>
      <button className="g-btn ghost" disabled={busy} onClick={() => run(async () => sb.from("spot_photos").update({ status: "rejected" }).eq("id", id))}>
        Refuser
      </button>
      {error && <p className="gm-error">{error}</p>}
    </div>
  );
}

export function NewSpotActions({ id }: { id: string }) {
  const { busy, error, run } = useAct();
  const [confirm, setConfirm] = useState(false);
  const sb = createClient();
  return (
    <div className="adm-actions">
      <button className="g-btn gold" disabled={busy} onClick={() => run(async () => sb.from("spots").update({ verified: true }).eq("id", id))}>
        Publier
      </button>
      {confirm ? (
        <button className="g-btn pink" disabled={busy} onClick={() => run(async () => sb.from("spots").delete().eq("id", id))}>
          Confirmer la suppression
        </button>
      ) : (
        <button className="g-btn ghost" disabled={busy} onClick={() => setConfirm(true)}>
          Supprimer
        </button>
      )}
      {error && <p className="gm-error">{error}</p>}
    </div>
  );
}

const PRIORITIES = ["P0", "P1", "P2", "P3"];

export function FeedbackActions({ fb }: { fb: BetaFeedback }) {
  const { busy, error, run } = useAct();
  const [notes, setNotes] = useState(fb.admin_notes ?? "");
  const sb = createClient();
  const update = (patch: { p_status?: string; p_priority?: string; p_admin_notes?: string }) =>
    run(async () => sb.rpc("avenx_admin_update_beta_feedback", { p_id: fb.id, ...patch }));
  return (
    <div className="adm-fb-tools">
      <div className="gm-brands">
        {PRIORITIES.map((p) => (
          <button key={p} className={fb.priority === p ? "on" : ""} disabled={busy} onClick={() => update({ p_priority: p })}>
            {p}
          </button>
        ))}
      </div>
      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Note interne" rows={2} />
      <div className="adm-actions">
        <button className="g-btn ghost" disabled={busy || notes === (fb.admin_notes ?? "")} onClick={() => update({ p_admin_notes: notes })}>
          Enregistrer la note
        </button>
        {fb.status === "handled" ? (
          <button className="g-btn ghost" disabled={busy} onClick={() => update({ p_status: "open" })}>
            Rouvrir
          </button>
        ) : (
          <button className="g-btn gold" disabled={busy} onClick={() => update({ p_status: "handled" })}>
            Traité
          </button>
        )}
      </div>
      {error && <p className="gm-error">{error}</p>}
    </div>
  );
}

export function UserFeedbackActions({ id, status }: { id: number; status: string | null }) {
  const { busy, error, run } = useAct();
  const sb = createClient();
  if (status === "analyzed") return <span className="g-tag">Lu</span>;
  return (
    <>
      <button className="g-btn ghost adm-small" disabled={busy} onClick={() => run(async () => sb.from("user_feedback").update({ status: "analyzed" }).eq("id", id))}>
        Marquer lu
      </button>
      {error && <p className="gm-error">{error}</p>}
    </>
  );
}

/** Salle proposée par un athlète : publier ou refuser. */
export function NewGymActions({ gymId }: { gymId: string }) {
  const { busy, error, run } = useAct();
  const sb = createClient();
  const act = (a: "publish" | "reject") => run(async () => sb.rpc("avenx_admin_gym_set", { p_gym: gymId, p_action: a }));
  return (
    <div className="adm-actions">
      <button className="g-btn gold" disabled={busy} onClick={() => act("publish")}>
        Publier
      </button>
      <button className="g-btn ghost" disabled={busy} onClick={() => act("reject")}>
        Refuser
      </button>
      {error && <p className="gm-error">{error}</p>}
    </div>
  );
}

/** Avis « ouverte » / « fermée » des athlètes sur une salle : l'admin tranche. */
export function GymReportActions({ gymId }: { gymId: string }) {
  const { busy, error, run } = useAct();
  const sb = createClient();
  const act = (a: "open" | "closed" | "dismiss") => run(async () => sb.rpc("avenx_admin_gym_set", { p_gym: gymId, p_action: a }));
  return (
    <div className="adm-actions">
      <button className="g-btn gold" disabled={busy} onClick={() => act("open")}>
        Confirmer active
      </button>
      <button className="g-btn pink" disabled={busy} onClick={() => act("closed")}>
        Confirmer fermée
      </button>
      <button className="g-btn ghost" disabled={busy} onClick={() => act("dismiss")}>
        Ignorer
      </button>
      {error && <p className="gm-error">{error}</p>}
    </div>
  );
}
