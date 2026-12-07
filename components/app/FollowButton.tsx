"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { follow, unfollow } from "@/lib/social/friends";

/** Suivre / ne plus suivre un athlète (user_follows, partagé avec l'app iPhone). */
export function FollowButton({ selfId, targetId, initial }: { selfId: string; targetId: string; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <button
      className={`g-btn ${on ? "ghost" : "gold"}`}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const supabase = createClient();
        const r = on ? await unfollow(supabase, selfId, targetId) : await follow(supabase, selfId, targetId);
        if (r.ok) setOn(!on);
        setBusy(false);
      }}
    >
      {busy ? "…" : on ? "Suivi ✓" : "Suivre"}
    </button>
  );
}
