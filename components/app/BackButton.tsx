"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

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
/** Écrans sans page « parente » dans l'URL (/app/athlete n'existe pas : il menait à une 404). */
const PARENT_PREFIX: [string, string][] = [
  ["/app/spot/", "/app/monde"],
  ["/app/athlete/", "/app/social"],
];

/** Écran parent d'un chemin, toujours une page qui existe. */
export function parentOf(path: string): string {
  if (PARENT[path]) return PARENT[path];
  for (const [prefix, parent] of PARENT_PREFIX) if (path.startsWith(prefix)) return parent;
  return path.split("/").slice(0, -1).join("/") || "/app";
}

/* Pile des écrans visités dans cet onglet (ou dans l'app installée), gardée le temps de la session.
   document.referrer ne suffit pas : il reste vide quand l'app est ouverte depuis l'écran d'accueil,
   et il ne change pas pendant la navigation interne. */
const KEY = "avenx_nav";

function readStack(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/* Vrai si le dernier changement d'écran vient de l'historique (flèche, geste ou bouton retour du téléphone). */
let fromHistory = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => (fromHistory = true));

function track(path: string) {
  const s = readStack();
  const back = fromHistory;
  fromHistory = false;
  if (s[s.length - 1] === path) return;
  if (back && s[s.length - 2] === path) s.pop();
  else s.push(path);
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s.slice(-50)));
  } catch {}
}

/** Flèche retour en haut à gauche, sur tout écran qui n'est pas un onglet principal. */
export function BackButton({ fallback }: { fallback?: string }) {
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    // Après la fin de l'évènement popstate : Next peut afficher l'écran avant qu'il ne nous parvienne.
    const t = setTimeout(() => track(path), 0);
    return () => clearTimeout(t);
  }, [path]);
  if (!fallback && ROOTS.has(path)) return null;
  const parent = fallback ?? parentOf(path);
  return (
    <button
      type="button"
      className="hud-back"
      aria-label="Retour"
      onClick={() => {
        // Revient à l'écran précédent de l'app s'il existe, sinon à l'écran parent.
        const s = readStack();
        if (s.length > 1 && s[s.length - 1] === path && window.history.length > 1) router.back();
        else {
          // L'écran quitté est remplacé par son parent : il sort de la pile.
          try {
            sessionStorage.setItem(KEY, JSON.stringify(s.filter((p) => p !== path)));
          } catch {}
          router.replace(parent);
        }
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </button>
  );
}
