"use client";

import { usePathname, useRouter } from "next/navigation";

const ROOTS = new Set(["/app", "/app/monde", "/app/training", "/app/social", "/app/profil"]);
const PARENT: Record<string, string> = {
  "/app/seance": "/app/training",
  "/app/seance/perso": "/app/training",
  "/app/seance/perso/lancer": "/app/seance/perso",
  "/app/stats": "/app/profil",
  "/app/premium": "/app/profil",
  "/app/defis": "/app",
  "/app/admin": "/app/profil",
};

/** Flèche retour en haut à gauche, sur tout écran qui n'est pas un onglet principal. */
export function BackButton({ fallback }: { fallback?: string }) {
  const path = usePathname();
  const router = useRouter();
  if (!fallback && ROOTS.has(path)) return null;
  const parent = fallback ?? PARENT[path] ?? (path.startsWith("/app/spot/") ? "/app/monde" : null) ?? (path.split("/").slice(0, -1).join("/") || "/app");
  return (
    <button
      type="button"
      className="hud-back"
      aria-label="Retour"
      onClick={() => {
        // Revient à l'écran précédent de l'app s'il existe, sinon à l'écran parent.
        if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) router.back();
        else router.push(parent);
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </button>
  );
}
