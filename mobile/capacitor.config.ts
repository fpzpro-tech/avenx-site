import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Coquille native AVENX.
 * L'app ouvre la web app en ligne (www.avenx.fr/app) : chaque mise en ligne sur Vercel arrive
 * dans l'app sans repasser par la validation Apple / Google. Le natif ajoute ce qu'un site
 * ne peut pas faire : notifications push, vibrations, achats intégrés (RevenueCat).
 *
 * Le suffixe « AVENXApp/ios » ou « AVENXApp/android » du user-agent permet au serveur
 * de savoir qu'il répond à l'app (achats intégrés au lieu de Stripe, pas de bannière d'installation).
 */
const config: CapacitorConfig = {
  // Identifiant iPhone : celui de la fiche « Avenx » déjà créée dans App Store Connect (jamais visible
  // par les utilisateurs). Android garde son propre identifiant, fr.avenx.app (android/app/build.gradle).
  appId: "com.pablodev26.barzone",
  appName: "AVENX",
  // Page affichée seulement si le site ne répond pas (pas de réseau au lancement).
  webDir: "www",
  server: {
    url: "https://www.avenx.fr/app",
    errorPath: "hors-ligne.html",
    // Domaines qui restent dans l'app ; tout autre lien s'ouvre dans le navigateur.
    allowNavigation: ["www.avenx.fr", "avenx.fr", "www.avenx.app", "avenx.app", "*.supabase.co"],
  },
  backgroundColor: "#07060d",
  ios: {
    appendUserAgent: "AVENXApp/ios",
    contentInset: "never",
    scheme: "AVENX",
  },
  android: {
    appendUserAgent: "AVENXApp/android",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: "#07060d",
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
