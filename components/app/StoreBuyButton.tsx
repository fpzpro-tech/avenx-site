"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { trackEvent } from "@/lib/analytics/consent";
import { haptic, nativePlatform } from "@/lib/native/client";

type Pkg = import("@revenuecat/purchases-capacitor").PurchasesPackage;

// Clés publiques RevenueCat : elles sont faites pour être embarquées dans l'app (pas des secrets).
const KEYS = {
  ios: process.env.NEXT_PUBLIC_REVENUECAT_IOS_KEY || "appl_jgnyiODmpWyBYcVvtxnWRyOaxeC",
  android: process.env.NEXT_PUBLIC_REVENUECAT_ANDROID_KEY,
};

/** Rejette si la promesse ne répond pas à temps : l'écran ne doit jamais rester bloqué sur « Un instant… ». */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

/** Configuration RevenueCat partagée : une seule à la fois, même si l'écran se recharge pendant l'appel. */
let setup: Promise<typeof import("@revenuecat/purchases-capacitor").Purchases> | null = null;

/** Prépare RevenueCat pour l'athlète connecté (une fois par lancement de l'app). */
async function purchases(userId: string) {
  const platform = nativePlatform();
  const apiKey = platform ? KEYS[platform] : undefined;
  if (!apiKey) return null;
  if (!setup) {
    setup = (async () => {
      const { Purchases } = await import("@revenuecat/purchases-capacitor");
      const { isConfigured } = await Purchases.isConfigured();
      if (!isConfigured) await Purchases.configure({ apiKey, appUserID: userId });
      return Purchases;
    })();
    setup.catch(() => (setup = null)); // un échec n'est pas gardé : le prochain essai recommence
  }
  const Purchases = await setup;
  // logIn seulement si l'utilisateur a changé (évite un appel réseau à chaque clic).
  const { appUserID } = await Purchases.getAppUserID();
  if (appUserID !== userId) await withTimeout(Purchases.logIn({ appUserID: userId }), 15_000);
  return Purchases;
}

async function syncServer() {
  const res = await fetch("/api/revenuecat/sync", { method: "POST", signal: AbortSignal.timeout(15_000) }).catch(() => null);
  return Boolean(res?.ok && ((await res.json()) as { ok?: boolean }).ok);
}

/**
 * Achat du Premium dans l'app iPhone / Android (achat intégré obligatoire dans les stores, via RevenueCat).
 * Sur le web, c'est CheckoutButton (Stripe) qui s'affiche à la place.
 */
export function StoreBuyButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [pkg, setPkg] = useState<Pkg | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "busy" | "unavailable">("loading");
  const [msg, setMsg] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Retour dans l'app (fenêtre Apple fermée sans réponse) : on débloque les boutons.
  useEffect(() => {
    const unblock = () => document.visibilityState === "visible" && setState((s) => (s === "busy" ? "ready" : s));
    document.addEventListener("visibilitychange", unblock);
    return () => document.removeEventListener("visibilitychange", unblock);
  }, []);

  useEffect(() => {
    let off = false;
    (async () => {
      const P = await withTimeout(purchases(userId), 15_000);
      if (!P) throw new Error("no-key");
      const { current } = await withTimeout(P.getOfferings(), 15_000);
      const first = current?.monthly ?? current?.availablePackages[0] ?? null;
      if (off) return;
      setPkg(first);
      if (!first) throw new Error(current ? "no-package" : "no-offering");
      setState("ready");
    })().catch((e) => {
      if (off) return;
      const m = String((e as Error)?.message ?? e);
      // Raison courte affichée sous le bouton : permet de savoir d'où vient le blocage.
      setWhy(m === "timeout" ? "l'App Store ne répond pas" : m === "no-offering" || m === "no-package" ? "offre introuvable" : m.slice(0, 120));
      setState("unavailable");
    });
    return () => {
      off = true;
    };
  }, [userId, attempt]);

  async function buy() {
    if (!pkg) return;
    setState("busy");
    setMsg(null);
    trackEvent("premium_paiement_ouvert", { value: pkg.product.price, currency: pkg.product.currencyCode, store: nativePlatform() ?? undefined });
    try {
      const P = await withTimeout(purchases(userId), 20_000);
      // La fenêtre d'achat Apple attend l'utilisateur : délai large, mais jamais infini.
      await withTimeout(P!.purchasePackage({ aPackage: pkg }), 180_000);
      haptic("success");
      await syncServer();
      trackEvent("premium_active", { formule: "mensuelle", store: nativePlatform() ?? undefined });
      router.refresh();
    } catch (e) {
      const err = e as { userCancelled?: boolean; code?: string | number };
      if (!(err.userCancelled || String(err.code) === "1"))
        setMsg(
          (e as Error)?.message === "timeout"
            ? "L'App Store ne répond pas. Vérifie ta connexion à ton compte Apple puis réessaie."
            : "L'achat n'a pas abouti. Réessaie dans un instant.",
        );
    }
    setState("ready");
  }

  async function restore() {
    setState("busy");
    setMsg(null);
    try {
      const P = await withTimeout(purchases(userId), 20_000);
      await withTimeout(P!.restorePurchases(), 30_000);
      const ok = await syncServer();
      setMsg(ok ? null : "Aucun abonnement AVENX trouvé sur ce compte Apple / Google.");
      if (ok) router.refresh();
    } catch {
      setMsg("La restauration n'a pas abouti. Réessaie dans un instant.");
    }
    setState(pkg ? "ready" : "unavailable");
  }

  const platform = nativePlatform();
  const store = platform === "android" ? "Google Play" : "l'App Store";

  return (
    <div className="store-buy">
      {state === "unavailable" ? (
        <>
          <button type="button" className="g-btn gold block" onClick={() => {
              setState("loading");
              setWhy(null);
              setAttempt((n) => n + 1);
            }}>
            Réessayer le chargement
          </button>
          <p className="g-muted pr-small" role="alert">
            Achat momentanément indisponible{why ? ` (${why})` : ""}.
          </p>
        </>
      ) : (
        <button type="button" className="g-btn gold block" onClick={buy} disabled={state !== "ready"}>
          {state === "loading" ? "Chargement…" : state === "busy" ? "Un instant…" : `Passer Premium · ${pkg?.product.priceString} / mois`}
        </button>
      )}
      <button type="button" className="g-btn ghost block" style={{ marginTop: 8 }} onClick={restore} disabled={state === "busy"}>
        Restaurer mes achats
      </button>
      {msg && (
        <p className="g-muted pr-small" role="alert">
          {msg}
        </p>
      )}
      <p className="g-muted pr-small">
        Abonnement mensuel renouvelé automatiquement, payé avec ton compte {store}. Résiliable à tout moment dans les
        réglages de ton compte {store}, au moins 24 h avant la fin de la période.{" "}
        {platform === "ios" && (
          <>
            <a className="g-link" href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" target="_blank" rel="noreferrer">
              Conditions d&apos;utilisation
            </a>{" "}
            ·{" "}
          </>
        )}
        <a className="g-link" href="/confidentialite">
          Confidentialité
        </a>
      </p>
    </div>
  );
}
