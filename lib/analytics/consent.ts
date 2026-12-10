// Mesure d'audience (Google Analytics 4) soumise au consentement, comme l'exige la CNIL :
// rien n'est chargé chez Google tant que le visiteur n'a pas cliqué « Accepter ».

export const GA_ID = process.env.NEXT_PUBLIC_GA_ID || "G-EWLXCGQ79S";

const KEY = "avenx-cookies";
// La CNIL recommande de garder le choix (accord comme refus) environ 6 mois, puis de redemander.
const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 182;

export const OPEN_EVENT = "avenx:cookies-open";

export type Choice = "granted" | "denied";

export function readChoice(): Choice | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const { choice, at } = JSON.parse(raw) as { choice?: Choice; at?: number };
    if ((choice !== "granted" && choice !== "denied") || !at || Date.now() - at > MAX_AGE_MS) return null;
    return choice;
  } catch {
    return null;
  }
}

export function saveChoice(choice: Choice) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ choice, at: Date.now() }));
  } catch {
    // Navigation privée stricte : le choix vaut pour la visite seulement.
  }
}

/** Seuls les vrais domaines envoient des mesures : ni localhost ni les aperçus Vercel. */
export function isProductionHost() {
  return /(^|\.)avenx\.(fr|app)$/.test(window.location.hostname);
}

type GtagWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void } & Record<string, unknown>;

/** Charge gtag.js avec le Consent Mode v2 : mesure d'audience oui, publicité jamais. */
export function loadAnalytics() {
  if (!GA_ID || !isProductionHost()) return;
  const w = window as unknown as GtagWindow;
  w[`ga-disable-${GA_ID}`] = false;
  if (w.gtag) {
    w.gtag("consent", "update", { analytics_storage: "granted" });
    return;
  }
  w.dataLayer = w.dataLayer || [];
  // gtag doit pousser l'objet `arguments` lui-même, pas un tableau.
  w.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer!.push(arguments);
  };
  w.gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "granted",
  });
  w.gtag("js", new Date());
  w.gtag("config", GA_ID);
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(s);
}

/** Retrait du consentement : on coupe la mesure et on efface les cookies _ga déjà posés. */
export function stopAnalytics() {
  const w = window as unknown as GtagWindow;
  if (GA_ID) w[`ga-disable-${GA_ID}`] = true;
  w.gtag?.("consent", "update", { analytics_storage: "denied" });
  const host = window.location.hostname;
  const domains = ["", host, `.${host}`, `.${host.replace(/^www\./, "")}`];
  for (const c of document.cookie.split(";")) {
    const name = c.split("=")[0].trim();
    if (!name.startsWith("_ga")) continue;
    for (const d of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/${d ? `; domain=${d}` : ""}`;
    }
  }
}

/** Rouvre la bannière (lien « Cookies » du pied de page, page Confidentialité). */
export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}
