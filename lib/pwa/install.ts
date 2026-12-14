"use client";

/* Installation sur l'écran d'accueil (PWA).
   Android / Chrome : le navigateur envoie « beforeinstallprompt », qu'on garde pour proposer
   l'installation en un clic au bon moment. iPhone / iPad : aucune installation automatique n'est
   possible, on affiche la manipulation (Partager > Sur l'écran d'accueil). */

export type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type W = Window & { __avenxInstall?: InstallEvent | null };

export const INSTALL_READY = "avenx:install-ready";
export const INSTALL_DONE = "avenx:installed";
const KEY = "avenx_install";
const LATER_DAYS = 7;

/** À appeler une seule fois, le plus tôt possible (layout racine) : l'événement part au chargement. */
export function captureInstallPrompt() {
  const w = window as W;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    w.__avenxInstall = e as InstallEvent;
    window.dispatchEvent(new Event(INSTALL_READY));
  });
  window.addEventListener("appinstalled", () => {
    w.__avenxInstall = null;
    remember("installed");
    window.dispatchEvent(new Event(INSTALL_DONE));
  });
}

export function installEvent(): InstallEvent | null {
  return (window as W).__avenxInstall ?? null;
}

/** Ouvre la fenêtre d'installation du navigateur. Renvoie true si la personne a accepté. */
export async function promptInstall(): Promise<boolean> {
  const e = installEvent();
  if (!e) return false;
  (window as W).__avenxInstall = null;
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === "accepted") remember("installed");
  return outcome === "accepted";
}

export function isStandalone(): boolean {
  // Dans l'app App Store / Play Store, rien à installer.
  if ((window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()) return true;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIOS(): boolean {
  const ua = navigator.userAgent;
  // iPadOS se présente comme un Mac : on le reconnaît à l'écran tactile.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** Navigateur intégré d'une app (Instagram, Facebook, TikTok…) : pas d'ajout possible, il faut ouvrir Safari. */
export function isInAppBrowser(): boolean {
  return /FBAN|FBAV|Instagram|Line\/|TikTok|Snapchat|LinkedInApp|GSA\//.test(navigator.userAgent);
}

export function isMobile(): boolean {
  return isIOS() || /Android|Mobi/.test(navigator.userAgent) || window.matchMedia("(pointer: coarse)").matches;
}

type Choice = { v: "later" | "never" | "installed"; at: number };

export function remember(v: Choice["v"]) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v, at: Date.now() } satisfies Choice));
  } catch {}
}

/** Faut-il proposer l'installation de soi-même ? Une fois, puis 7 jours après « Plus tard », jamais après « Non merci ». */
export function mayOffer(): boolean {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return true;
    const c = JSON.parse(raw) as Choice;
    if (c.v === "later") return Date.now() - c.at > LATER_DAYS * 86_400_000;
    return false;
  } catch {
    return true;
  }
}
