"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  INSTALL_DONE,
  INSTALL_READY,
  installEvent,
  isInAppBrowser,
  isIOS,
  isMobile,
  isStandalone,
  mayOffer,
  promptInstall,
  remember,
} from "@/lib/pwa/install";

type Mode = "one-click" | "ios" | "manual";

const DELAY_MS = 2500;

/** Propose une seule fois, sur téléphone, d'ajouter AVENX à l'écran d'accueil. */
export function InstallPrompt() {
  const pathname = usePathname();
  const [mode, setMode] = useState<Mode | null>(null);

  useEffect(() => {
    if (isStandalone() || !isMobile() || !mayOffer()) return;
    // Jamais en pleine séance.
    if (pathname.startsWith("/app/seance")) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = (m: Mode) => {
      timer = setTimeout(() => {
        if (!isStandalone() && mayOffer()) setMode(m);
      }, DELAY_MS);
    };
    if (isIOS()) {
      show("ios");
      return () => clearTimeout(timer);
    }
    if (installEvent()) {
      show("one-click");
      return () => clearTimeout(timer);
    }
    const onReady = () => show("one-click");
    window.addEventListener(INSTALL_READY, onReady, { once: true });
    return () => {
      window.removeEventListener(INSTALL_READY, onReady);
      clearTimeout(timer);
    };
    // On ne propose qu'à l'arrivée dans l'app, pas à chaque changement de page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const done = () => setMode(null);
    window.addEventListener(INSTALL_DONE, done);
    return () => window.removeEventListener(INSTALL_DONE, done);
  }, []);

  if (!mode) return null;
  return (
    <InstallSheet
      mode={mode}
      onClose={(choice) => {
        remember(choice);
        setMode(null);
      }}
    />
  );
}

/** Entrée permanente (profil) pour installer plus tard, même après « Non merci ». */
export function InstallAppEntry() {
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<Mode | null>(null);

  useEffect(() => {
    // Lecture de l'environnement du navigateur après le rendu serveur.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVisible(!isStandalone());
    const done = () => {
      setVisible(false);
      setMode(null);
    };
    window.addEventListener(INSTALL_DONE, done);
    return () => window.removeEventListener(INSTALL_DONE, done);
  }, []);

  if (!visible) return null;
  return (
    <>
      <section className="install-entry g-panel">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={48} height={48} />
        <div>
          <p className="g-kicker gold">Appli AVENX</p>
          <h2>Installe AVENX sur ton téléphone</h2>
          <p className="g-muted">En plein écran, à un geste de ta séance.</p>
        </div>
        <button
          type="button"
          className="g-btn gold block"
          onClick={() => setMode(isIOS() ? "ios" : installEvent() ? "one-click" : "manual")}
        >
          <PhoneIcon /> Installer l&apos;appli
        </button>
      </section>
      {mode && (
        <InstallSheet
          mode={mode}
          onClose={(choice) => {
            if (choice === "installed") remember("installed");
            setMode(null);
          }}
        />
      )}
    </>
  );
}

function InstallSheet({ mode, onClose }: { mode: Mode; onClose: (c: "later" | "never" | "installed") => void }) {
  const [busy, setBusy] = useState(false);
  const inApp = typeof navigator !== "undefined" && isInAppBrowser();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose("later");
    window.addEventListener("keydown", onKey);
    // La page derrière ne défile plus tant que la fenêtre est ouverte.
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  // Rendu dans <body> : un parent animé (transform) ne peut plus la piéger sous la barre d'onglets.
  return createPortal(
    <div className="install-veil" onClick={(e) => e.target === e.currentTarget && onClose("later")}>
      <section className="install-sheet g-panel" role="dialog" aria-modal="true" aria-labelledby="install-title">
        <button type="button" className="install-close" aria-label="Fermer" onClick={() => onClose("later")}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
        <header className="install-head">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={56} height={56} />
          <div>
            <p className="g-kicker gold">Appli AVENX</p>
            <h2 id="install-title" className="g-title">
              Mets AVENX sur ton écran d&apos;accueil
            </h2>
          </div>
        </header>
        <p className="g-muted install-lead">
          Elle s&apos;ouvre en plein écran comme une vraie appli : un geste et tu es sur ta séance, ta carte et ta crew.
        </p>

        {mode === "one-click" && (
          <button
            type="button"
            className="g-btn gold block"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const ok = await promptInstall();
              onClose(ok ? "installed" : "later");
            }}
          >
            <PhoneIcon /> Installer en un clic
          </button>
        )}

        {mode === "ios" && (
          <ol className="install-steps">
            {inApp && (
              <li>
                <b>Ouvre cette page dans Safari</b>
                <span>Menu ⋯ en haut ou en bas, puis « Ouvrir dans Safari ».</span>
              </li>
            )}
            <li>
              <i aria-hidden>
                <ShareIcon />
              </i>
              <b>Touche « Partager »</b>
              <span>Dans la barre de Safari. Si tu ne le vois pas, touche d&apos;abord ⋯</span>
            </li>
            <li>
              <i aria-hidden>
                <AddIcon />
              </i>
              <b>Choisis « Sur l&apos;écran d&apos;accueil »</b>
              <span>Fais défiler la liste si besoin.</span>
            </li>
            <li>
              <i aria-hidden className="install-mini">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/icon-192.png" alt="" width={26} height={26} />
              </i>
              <b>Touche « Ajouter »</b>
              <span>AVENX rejoint tes autres applis.</span>
            </li>
          </ol>
        )}

        {mode === "manual" && (
          <ol className="install-steps">
            <li>
              <i aria-hidden>⋮</i>
              <b>Ouvre le menu du navigateur</b>
              <span>Les trois points, en haut ou en bas de l&apos;écran.</span>
            </li>
            <li>
              <i aria-hidden>
                <AddIcon />
              </i>
              <b>« Installer l&apos;application »</b>
              <span>Ou « Ajouter à l&apos;écran d&apos;accueil » selon le navigateur.</span>
            </li>
          </ol>
        )}

        <div className="install-actions">
          {mode !== "one-click" && (
            <button type="button" className="g-btn gold block" onClick={() => onClose("installed")}>
              C&apos;est fait
            </button>
          )}
          <div className="install-later">
            <button type="button" onClick={() => onClose("later")}>
              Plus tard
            </button>
            <button type="button" onClick={() => onClose("never")}>
              Non merci
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22">
      <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" />
      <path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" />
    </svg>
  );
}

function AddIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22">
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" className="install-phone">
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </svg>
  );
}
