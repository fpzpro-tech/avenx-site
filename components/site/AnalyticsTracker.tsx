"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { markInternal, trackEvent, trackPageView } from "@/lib/analytics/consent";

/**
 * Vue de page à chaque changement d'écran, envoyée une fois le titre du nouvel écran posé
 * (Next le remplace juste après la navigation). Rien ne part sans l'accord cookies.
 */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const prevTitle = useRef<string | null>(null);

  // Lien ?interne=1 (ou ?interne=0) : marque cet appareil comme celui de l'équipe, même déconnecté.
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("interne");
    if (v === "1" || v === "0") markInternal(v === "1");
  }, []);

  useEffect(() => {
    const before = prevTitle.current;
    let done = false;
    const send = () => {
      if (done) return;
      done = true;
      observer.disconnect();
      clearTimeout(timer);
      prevTitle.current = document.title;
      trackPageView();
    };
    // Le titre a changé : on envoie tout de suite. Sinon (deux écrans au même titre), au bout de 800 ms.
    const observer = new MutationObserver(() => {
      if (document.title !== before) send();
    });
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    const timer = setTimeout(send, before === null || document.title !== before ? 0 : 800);
    return () => {
      done = true;
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [pathname]);

  return null;
}

/** Événement envoyé une seule fois à l'affichage (par exemple Premium activé). */
export function TrackOnce({ name, params, onceKey }: { name: string; params?: Record<string, string | number>; onceKey?: string }) {
  useEffect(() => {
    const key = onceKey ? `avenx-ev:${onceKey}` : null;
    try {
      if (key && localStorage.getItem(key)) return;
    } catch {}
    // On ne retient l'envoi que s'il est vraiment parti (accord cookies donné).
    if (trackEvent(name, params) && key) {
      try {
        localStorage.setItem(key, "1");
      } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, onceKey]);
  return null;
}

/** Marque l'appareil d'un compte admin comme trafic interne. */
export function MarkInternal() {
  useEffect(() => markInternal(true), []);
  return null;
}
