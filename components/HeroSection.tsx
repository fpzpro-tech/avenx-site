import { memo } from "react";
import { Phone } from "@/components/ui/Phone";
import { SCREENSHOTS } from "@/lib/assets";

function HeroSectionComponent() {
  return (
    <section className="hero">
      <div className="wrap hero-grid">
        <div>
          <p className="status label">
            <span className="dot" aria-hidden="true" />
            Nouveau : AVENX dans ton navigateur
          </p>
          <h1>
            Ta salle. Ton territoire. <em>Ta légende.</em>
          </h1>
          <p className="lede">
            <strong>
              Chaque séance, en salle ou au spot, fait monter ton personnage.
            </strong>{" "}
            Tu coches les appareils de ta salle, le coach IA construit ton programme avec, et tu
            grimpes au classement de ton territoire.
          </p>
          <div className="cta-row">
            <a className="btn" href="/inscription">
              Créer mon compte gratuit
            </a>
            <a className="link" href="/connexion">
              J&apos;ai déjà un compte
            </a>
          </div>
          <p className="fine">
            Sur téléphone, tablette ou ordinateur. Ajoute AVENX à ton écran d&apos;accueil comme une
            app. Ton compte de l&apos;app iPhone fonctionne aussi.
          </p>
        </div>

        <div className="hero-stage">
          <div className="live" aria-label="Exemple de notification">
            <div className="faces" aria-hidden="true">
              <span className="face f1">K</span>
              <span className="face f2">I</span>
              <span className="face f4">+3</span>
            </div>
            <div>
              Karim, Inès et 3 autres sont au Spot des Berges
              <small>il y a 12 min · 650 m</small>
            </div>
          </div>
          <Phone src={SCREENSHOTS.map} alt="Carte des spots AVENX en France" priority />
          <Phone src={SCREENSHOTS.social} alt="Fil d'activité des amis dans AVENX" priority />
        </div>
      </div>
    </section>
  );
}

export const HeroSection = memo(HeroSectionComponent);
