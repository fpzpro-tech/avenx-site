import type { Metadata } from "next";
import { NeonMap } from "@/components/game/NeonMap";

export const metadata: Metadata = { title: "Hors ligne · AVENX", robots: { index: false } };

export default function HorsLignePage() {
  return (
    <div className="gate">
      <NeonMap seed={9} player={null} title="Ville de nuit" />
      <div className="gate-inner">
        <div className="g-panel form g-bracket">
          <p className="g-kicker pink">Signal perdu</p>
          <h1>Hors ligne</h1>
          <p className="g-muted">Pas de réseau pour l&apos;instant. Reviens dès que la connexion revient : rien n&apos;est perdu.</p>
          <a className="g-btn block" href="/app">
            Réessayer
          </a>
        </div>
      </div>
    </div>
  );
}
