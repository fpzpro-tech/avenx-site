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
    trackPageView();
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
  // Les vues de page sont envoyées par trackPageView, une fois le titre du nouvel écran posé :
  // le suivi automatique de Google lisait souvent l'ancien titre lors d'un changement d'écran.
  w.gtag("config", GA_ID, { send_page_view: false });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(s);
  trackPageView();
}

// ---------------------------------------------------------------------------
// Vues de page et événements clés. Tout passe par gtag, qui n'existe qu'après « Accepter » :
// sans accord, ces fonctions ne font rien.

const INTERNAL_KEY = "avenx-interne";
let lastPage: string | null = null;

function activeGtag() {
  const w = window as unknown as GtagWindow;
  if (!GA_ID || readChoice() !== "granted" || !isProductionHost()) return null;
  // Accord déjà donné mais gtag pas encore chargé (un écran peut parler avant la bannière) : on le charge.
  if (!w.gtag) loadAnalytics();
  if (!w.gtag || w[`ga-disable-${GA_ID}`] === true) return null;
  return w.gtag;
}

/** Appareil de l'équipe (compte admin, ou lien ?interne=1) : ses visites sont marquées « internal ». */
export function markInternal(on = true) {
  try {
    if (on) localStorage.setItem(INTERNAL_KEY, "1");
    else localStorage.removeItem(INTERNAL_KEY);
  } catch {}
}

function isInternal() {
  try {
    return localStorage.getItem(INTERNAL_KEY) === "1";
  } catch {
    return false;
  }
}

/** Paramètres ajoutés à chaque envoi : le filtre « Trafic interne » de GA s'appuie sur traffic_type. */
function base() {
  return isInternal() ? { traffic_type: "internal" } : {};
}

/** Envoie la vue de l'écran affiché (une seule fois par écran, même si on l'appelle deux fois). */
export function trackPageView() {
  const gtag = activeGtag();
  if (!gtag) return;
  const page = window.location.pathname;
  if (page === lastPage) return;
  lastPage = page;
  gtag("event", "page_view", {
    ...base(),
    page_title: document.title,
    page_location: window.location.href,
    page_path: page,
  });
}

type Params = Record<string, string | number | boolean | undefined>;

/** Événement clé (inscription, séance, défi, level, Premium…). Jamais de nom, d'e-mail ni d'identifiant. */
export function trackEvent(name: string, params: Params = {}) {
  const gtag = activeGtag();
  if (!gtag) return false;
  gtag("event", name, { ...base(), ...params });
  return true;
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
