"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { REQUEST_ERRORS, sendPartnerRequest, type PartnerLink } from "@/lib/social/partners";
import { createClient } from "@/lib/supabase/client";

/**
 * Bouton binôme sur la fiche d'un autre athlète.
 * Pas Premium → Premium. Pas de fiche active → « Active ta fiche binôme ».
 * Sinon « Deviens mon binôme » : demande, ou invitation s'il n'a pas encore de fiche.
 */
export function PartnerButton({ targetId, name, premium, link }: { targetId: string; name: string; premium: boolean; link: PartnerLink | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  if (!premium) {
    return (
      <Link href="/app/premium?f=binome" className="g-btn ghost">
        Deviens mon binôme ★
      </Link>
    );
  }
  // Fonctions SQL pas encore installées : on renvoie vers la page binôme.
  if (!link) {
    return (
      <Link href="/app/social/binome" className="g-btn ghost">
        Trouve ton binôme
      </Link>
    );
  }
  if (!link.meOpen) {
    return (
      <Link href="/app/social/binome?vue=fiche" className="g-btn gold">
        Active ta fiche binôme
      </Link>
    );
  }
  if (link.status === "accepted") {
    return (
      <Link href="/app/social/binome?vue=binomes" className="g-btn ghost">
        Vous êtes binômes ✓
      </Link>
    );
  }
  if (link.status === "pending" && !link.outgoing) {
    return (
      <Link href="/app/social/binome?vue=demandes" className="g-btn gold">
        Répondre à sa demande de binôme
      </Link>
    );
  }
  if (sent || (link.status === "pending" && link.outgoing)) {
    return (
      <span className="g-btn ghost" aria-disabled>
        {sent ?? (link.otherOpen ? "Demande de binôme envoyée" : "Invitation binôme envoyée")}
      </span>
    );
  }
  if (link.status === "declined" && link.outgoing) return null;

  async function send() {
    setBusy(true);
    setErr(null);
    const res = await sendPartnerRequest(createClient(), targetId, msg);
    setBusy(false);
    if (!res.ok) return setErr(REQUEST_ERRORS[res.reason ?? ""] ?? "Envoi impossible. Réessaie.");
    setOpen(false);
    setSent(res.status === "accepted" ? "Vous êtes binômes ✓" : res.status === "invited" ? "Invitation binôme envoyée" : "Demande de binôme envoyée");
    router.refresh();
  }

  return (
    <>
      <button className="g-btn gold" onClick={() => setOpen(true)}>
        Deviens mon binôme
      </button>
      {open && (
        <div className="fr-sheet" role="dialog" aria-modal="true" aria-label={`Proposer à ${name}`} onClick={() => setOpen(false)}>
          <div className="g-panel fr-sheet-body" onClick={(e) => e.stopPropagation()}>
            <p className="g-kicker gold">Deviens mon binôme · {name}</p>
            {!link.otherOpen && (
              <p className="g-muted fr-help">
                {name} n&apos;a pas encore activé sa fiche binôme : une invitation à l&apos;activer lui sera envoyée. Ta demande et ton message s&apos;afficheront dès qu&apos;elle sera active.
              </p>
            )}
            <textarea
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              maxLength={200}
              rows={3}
              placeholder="Ex. : Je fais push pull legs le soir, ça te dit mercredi ?"
            />
            <p className="g-muted fr-help">{200 - msg.length} caractères. Pas de numéro ni d&apos;adresse : vous fixerez le rendez-vous dans un lieu public.</p>
            {err && <p className="gm-error">{err}</p>}
            <button className="g-btn gold block" onClick={send} disabled={busy}>
              {busy ? "Envoi…" : link.otherOpen ? "Envoyer la demande" : "Envoyer l'invitation"}
            </button>
            <button className="g-btn ghost block" onClick={() => setOpen(false)}>
              Annuler
            </button>
          </div>
        </div>
      )}
    </>
  );
}
