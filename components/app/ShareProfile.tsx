"use client";

import { useState } from "react";

export function ShareProfile({ username }: { username: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${window.location.origin}/u/${encodeURIComponent(username)}`;
    const data = { title: `${username} sur AVENX`, text: "Mon profil d'athlète AVENX", url };
    try {
      if (navigator.share) {
        await navigator.share(data);
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // partage annulé
    }
  }

  return (
    <button type="button" className="g-btn ghost" onClick={share}>
      {copied ? "Lien copié" : "Partager mon profil"}
    </button>
  );
}
