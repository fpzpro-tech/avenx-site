"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { openChat, refusalText } from "@/lib/chat/chat";
import { createClient } from "@/lib/supabase/client";

/** Ouvre (ou retrouve) la conversation avec un athlète. */
export function MessageButton({ targetId, label = "Écrire", className = "g-btn ghost" }: { targetId: string; label?: string; className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const r = await openChat(createClient(), targetId);
          if (r.ok && r.id) router.push(`/app/social/messages/${r.id}`);
          else {
            setError(refusalText(r));
            setBusy(false);
          }
        }}
      >
        {busy ? "…" : label}
      </button>
      {error && <p className="gm-error fr-help msg-btn-error">{error}</p>}
    </>
  );
}
