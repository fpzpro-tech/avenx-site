"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { type Choice, loadAnalytics, OPEN_EVENT, openCookieSettings, readChoice, saveChoice, stopAnalytics } from "@/lib/analytics/consent";

/**
 * Bannière cookies : Accepter et Refuser ont exactement le même poids (exigence CNIL),
 * le choix est gardé 6 mois et se change à tout moment via le lien « Cookies ».
 */
export function CookieConsent() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<Choice | null>(null);

  useEffect(() => {
    // Le choix vit dans localStorage : il ne peut être lu qu'une fois la page affichée.
    const choice = readChoice();
    if (choice === "granted") loadAnalytics();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else if (choice === null) setOpen(true);

    const reopen = () => {
      setCurrent(readChoice());
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, reopen);
    return () => window.removeEventListener(OPEN_EVENT, reopen);
  }, []);

  if (!open) return null;

  const decide = (choice: Choice) => {
    saveChoice(choice);
    setCurrent(choice);
    setOpen(false);
    if (choice === "granted") loadAnalytics();
    else stopAnalytics();
  };

  // Dans l'app, la bannière se pose au-dessus de la barre d'onglets.
  const inApp = pathname === "/app" || pathname?.startsWith("/app/");

  return (
    <section className={inApp ? "cookie-bar in-app" : "cookie-bar"} role="dialog" aria-live="polite" aria-labelledby="cookie-title">
      <p className="cookie-text">
        <b id="cookie-title">Aide-nous à améliorer AVENX</b> Avec ton accord, Google Analytics nous montre quelles pages te servent et
        ce qui coince, sans ton nom ni ton e-mail. Aucune pub, aucune revente.
        {current && (
          <span className="cookie-now"> Choix actuel : {current === "granted" ? "accepté" : "refusé"}.</span>
        )}
      </p>
      <div className="cookie-actions">
        <button type="button" className="g-btn ghost" onClick={() => decide("denied")}>
          Refuser
        </button>
        <button type="button" className="g-btn ghost" onClick={() => decide("granted")}>
          Accepter
        </button>
      </div>
    </section>
  );
}

/** Lien discret pour changer d'avis. */
export function CookieSettingsLink({ className }: { className?: string }) {
  return (
    <button type="button" className={className ?? "cookie-link g-mono g-muted"} onClick={openCookieSettings}>
      Cookies
    </button>
  );
}
