"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { nativePlatform } from "@/lib/native/client";

/**
 * Pont avec l'app App Store / Play Store (Capacitor). Ne fait rien sur le web.
 *  - notifications push : demande l'autorisation une fois, enregistre le jeton, ouvre le bon écran au tap ;
 *  - liens www.avenx.fr ouverts depuis un e-mail ou un partage : ouverts dans l'app ;
 *  - bouton retour Android : page précédente, ou l'app passe en arrière-plan à l'accueil ;
 *  - barre d'état claire sur fond sombre.
 */
export function NativeBridge() {
  const router = useRouter();

  useEffect(() => {
    const platform = nativePlatform();
    if (!platform) return;
    const cleanups: (() => void)[] = [];
    let cancelled = false;

    const go = (url: string | undefined) => {
      if (!url) return;
      try {
        const u = new URL(url, window.location.origin);
        if (u.hostname.endsWith("avenx.fr") || u.hostname.endsWith("avenx.app") || u.origin === window.location.origin) {
          router.push(`${u.pathname}${u.search}${u.hash}`);
        }
      } catch {
        /* lien invalide */
      }
    };

    (async () => {
      const [{ App }, { StatusBar, Style }, { PushNotifications }] = await Promise.all([
        import("@capacitor/app"),
        import("@capacitor/status-bar"),
        import("@capacitor/push-notifications"),
      ]);
      if (cancelled) return;

      StatusBar.setStyle({ style: Style.Dark }).catch(() => {});

      const urlOpen = await App.addListener("appUrlOpen", (e) => go(e.url));
      cleanups.push(() => urlOpen.remove());

      if (platform === "android") {
        const back = await App.addListener("backButton", ({ canGoBack }) => {
          if (canGoBack && window.location.pathname !== "/app") window.history.back();
          else App.minimizeApp();
        });
        cleanups.push(() => back.remove());
      }

      // Notifications : le tap ouvre l'écran indiqué (ex. la conversation).
      const tapped = await PushNotifications.addListener("pushNotificationActionPerformed", (a) => {
        go((a.notification.data as { url?: string } | undefined)?.url);
      });
      const registered = await PushNotifications.addListener("registration", ({ value }) => {
        fetch("/api/push/register", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token: value, platform }),
        }).catch(() => {});
      });
      cleanups.push(() => tapped.remove(), () => registered.remove());

      let perm = await PushNotifications.checkPermissions();
      if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") {
        // On laisse l'écran s'afficher avant la question du système.
        await new Promise((r) => setTimeout(r, 3000));
        if (cancelled) return;
        perm = await PushNotifications.requestPermissions();
      }
      if (perm.receive === "granted") await PushNotifications.register();
    })().catch(() => {});

    return () => {
      cancelled = true;
      cleanups.forEach((c) => c());
    };
  }, [router]);

  return null;
}
