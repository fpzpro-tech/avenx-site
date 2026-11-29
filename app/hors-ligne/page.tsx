import type { Metadata } from "next";
import "../app/app.css";

export const metadata: Metadata = { title: "Hors ligne · AVENX", robots: { index: false } };

export default function HorsLignePage() {
  return (
    <div className="ax ax-auth">
      <div className="ax-auth-inner">
        <span className="ax-wordmark">AVENX</span>
        <div className="ax-card ax-form">
          <h1>Pas de réseau</h1>
          <p className="ax-muted">
            Tu es hors ligne. Reviens dès que la connexion revient : rien n&apos;est perdu.
          </p>
          <a className="ax-btn" href="/app">
            Réessayer
          </a>
        </div>
      </div>
    </div>
  );
}
