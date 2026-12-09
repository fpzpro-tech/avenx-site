"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

function useRpc() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function call(fn: string, args: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const { data, error } = await createClient().rpc(fn, args);
    setBusy(false);
    if (error || data?.ok === false) setError("Action refusée. Vérifie tes droits admin.");
    else router.refresh();
  }
  return { busy, error, call };
}

/** Signalement d'un message : classer, retirer, retirer + suspendre 7 j, retirer + bannir. */
export function ChatReportActions({ id }: { id: string }) {
  const { busy, error, call } = useRpc();
  const act = (a: string) => call("avenx_admin_chat_resolve", { p_report: id, p_action: a });
  return (
    <div className="adm-actions">
      <button className="g-btn gold" disabled={busy} onClick={() => act("hide")}>
        Retirer le message
      </button>
      <button className="g-btn pink" disabled={busy} onClick={() => act("mute")}>
        Retirer + suspendre 7 j
      </button>
      <button className="g-btn ghost danger" disabled={busy} onClick={() => act("ban")}>
        Retirer + bannir
      </button>
      <button className="g-btn ghost" disabled={busy} onClick={() => act("dismiss")}>
        Rien à signaler
      </button>
      {error && <p className="gm-error">{error}</p>}
    </div>
  );
}

/** Suspendre, bannir ou rétablir la messagerie d'un athlète. */
export function ChatMuteActions({ userId, muted }: { userId: string; muted: boolean }) {
  const { busy, error, call } = useRpc();
  const mute = (h: number | null) => call("avenx_admin_chat_mute", { p_user: userId, p_hours: h });
  return (
    <div className="adm-actions">
      {muted ? (
        <button className="g-btn ghost" disabled={busy} onClick={() => mute(0)}>
          Rétablir la messagerie
        </button>
      ) : (
        <>
          <button className="g-btn pink" disabled={busy} onClick={() => mute(24 * 7)}>
            Suspendre 7 j
          </button>
          <button className="g-btn ghost danger" disabled={busy} onClick={() => mute(null)}>
            Bannir
          </button>
        </>
      )}
      {error && <p className="gm-error">{error}</p>}
    </div>
  );
}

const CATS = [
  ["insult", "Insulte"],
  ["vulgar", "Vulgarité"],
  ["sexual", "Sexuel"],
  ["hate", "Haine"],
  ["threat", "Menace"],
  ["contact", "Coordonnées"],
] as const;

/** Liste des mots interdits : ajout et retrait. */
export function ChatTerms({ terms }: { terms: { term: string; category: string; mode: string }[] }) {
  const { busy, error, call } = useRpc();
  const [term, setTerm] = useState("");
  const [cat, setCat] = useState("insult");
  const [part, setPart] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <div>
      <form
        className="adm-term-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!term.trim()) return;
          await call("avenx_admin_chat_term", { p_term: term, p_category: cat, p_mode: part ? "part" : "word", p_add: true });
          setTerm("");
        }}
      >
        <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Mot ou expression" aria-label="Mot à interdire" maxLength={60} />
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Catégorie">
          {CATS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <label className="g-muted" style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12.5 }}>
          <input type="checkbox" checked={part} onChange={(e) => setPart(e.target.checked)} />
          aussi caché dans un mot
        </label>
        <button className="g-btn gold adm-small" disabled={busy}>
          Interdire
        </button>
      </form>
      {error && <p className="gm-error">{error}</p>}
      <button className="g-link adm-term-toggle" style={{ background: "none", border: 0, padding: 0, marginTop: 10, cursor: "pointer" }} onClick={() => setOpen(!open)}>
        {open ? "Masquer la liste" : `Voir les ${terms.length} mots interdits (toucher un mot pour le retirer)`}
      </button>
      {open &&
        CATS.map(([v, l]) => {
          const list = terms.filter((t) => t.category === v);
          if (!list.length) return null;
          return (
            <div key={v} style={{ marginTop: 10 }}>
              <p className="g-kicker">{l}</p>
              <div className="adm-terms">
                {list.map((t) => (
                  <button
                    key={t.term}
                    disabled={busy}
                    title="Retirer"
                    onClick={() => call("avenx_admin_chat_term", { p_term: t.term, p_category: null, p_mode: null, p_add: false })}
                  >
                    {t.term}
                    {t.mode === "part" ? "*" : ""} ×
                  </button>
                ))}
              </div>
            </div>
          );
        })}
    </div>
  );
}
