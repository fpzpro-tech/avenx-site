"use client";

import type { NativePlatform } from "./platform";

/** Côté navigateur : plateforme de l'app des stores, ou null sur le web (navigateur ou PWA). */
export function nativePlatform(): NativePlatform | null {
  if (typeof window === "undefined") return null;
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  const p = cap.getPlatform?.();
  return p === "ios" || p === "android" ? p : null;
}

/** Petite vibration (validation d'une série, level up). Ne fait rien sur le web. */
export async function haptic(kind: "light" | "success" = "light") {
  if (!nativePlatform()) return;
  try {
    const { Haptics, ImpactStyle, NotificationType } = await import("@capacitor/haptics");
    if (kind === "success") await Haptics.notification({ type: NotificationType.Success });
    else await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    /* plugin absent dans une ancienne version de l'app */
  }
}
