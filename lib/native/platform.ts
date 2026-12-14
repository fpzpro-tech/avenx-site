import { headers } from "next/headers";

export type NativePlatform = "ios" | "android";

/** Lit le suffixe « AVENXApp/ios » ou « AVENXApp/android » ajouté au user-agent par l'app des stores. */
export function platformFromUserAgent(ua: string | null | undefined): NativePlatform | null {
  const m = /AVENXApp\/(ios|android)/.exec(ua ?? "");
  return m ? (m[1] as NativePlatform) : null;
}

/** Côté serveur : la page est-elle affichée dans l'app App Store / Play Store ? */
export async function getNativePlatform(): Promise<NativePlatform | null> {
  return platformFromUserAgent((await headers()).get("user-agent"));
}
