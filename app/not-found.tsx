import type { Metadata } from "next";
import Link from "next/link";
import { NeonMap } from "@/components/game/NeonMap";

export const metadata: Metadata = { title: "Écran introuvable · AVENX", robots: { index: false } };

/** 404 avec une sortie : dans l'app installée il n'y a pas de barre d'adresse pour s'en sortir. */
export default function NotFound() {
  return (
    <div className="gate">
      <NeonMap seed={4} player={null} title="Ville de nuit" />
      <div className="gate-inner">
        <div className="g-panel form g-bracket">
          <p className="g-kicker pink">Zone inconnue</p>
          <h1>Écran introuvable</h1>
          <p className="g-muted">Cet écran n&apos;existe pas ou n&apos;est plus visible. Rien n&apos;est perdu.</p>
          <Link className="g-btn block" href="/app">
            Revenir à l&apos;accueil
          </Link>
        </div>
      </div>
    </div>
  );
}
