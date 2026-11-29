"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Choix de la catégorie King ou Queen (user_profile.gender, comme l'app native). */
export function CategoryPicker({ userId }: { userId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function pick(gender: "male" | "female") {
    setBusy(true);
    setError(false);
    const { error } = await createClient().from("user_profile").upsert({ user_id: userId, gender }, { onConflict: "user_id" });
    setBusy(false);
    if (error) setError(true);
    else router.refresh();
  }

  return (
    <div className="g-panel pad cat-pick">
      <p className="g-kicker">Ta catégorie</p>
      <p className="g-muted">Choisis le titre que tu vises. Tu restes dans le classement général dans tous les cas.</p>
      <div className="gm-actions">
        <button className="g-btn gold" disabled={busy} onClick={() => pick("male")}>
          King
        </button>
        <button className="g-btn pink" disabled={busy} onClick={() => pick("female")}>
          Queen
        </button>
      </div>
      {error && <p className="gm-error">Impossible d&apos;enregistrer. Réessaie.</p>}
    </div>
  );
}
