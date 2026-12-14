# AVENX dans les stores (Capacitor)

Ce dossier est la **coquille native** d'AVENX pour l'App Store et le Play Store.
Elle ouvre la web app en ligne (`https://www.avenx.fr/app`) dans une vue native et ajoute ce qu'un site ne sait pas faire :

| Natif | Où dans le code web |
| --- | --- |
| Notifications push (nouveau message) | `components/app/NativeBridge.tsx`, `app/api/push/register`, `lib/push/send.ts` |
| Achats intégrés Premium (RevenueCat) | `components/app/StoreBuyButton.tsx`, `lib/premium/revenuecat.ts`, `app/api/revenuecat/*` |
| Vibrations (série validée, level up) | `lib/native/client.ts` → `haptic()` |
| Liens www.avenx.fr/app ouverts dans l'app | `app/.well-known/*`, `NativeBridge` (`appUrlOpen`) |
| Bouton retour Android, barre d'état | `NativeBridge` |

Le serveur sait qu'il répond à l'app grâce au user-agent (`AVENXApp/ios` ou `AVENXApp/android`, voir `lib/native/platform.ts`) :
la page Premium montre alors l'achat intégré au lieu de Stripe.

**Une mise en ligne Vercel arrive tout de suite dans l'app.** Il ne faut renvoyer une version aux stores
que si l'on touche à ce dossier (plugins, icône, réglages natifs).

## Prérequis

- Node 24 ou plus (exigé par Capacitor 9).
- iPhone : un Mac avec Xcode 26 ou plus. Les dépendances iOS passent par Swift Package Manager (pas de CocoaPods).
- Android : Android Studio (récent).

## Commandes

```bash
cd mobile
npm install
npm run ios       # synchronise puis ouvre Xcode
npm run android   # synchronise puis ouvre Android Studio
npm run icons     # régénère icônes et écrans de lancement depuis assets/
```

## Identifiants

- iPhone : bundle ID `com.pablodev26.barzone` (fiche « Avenx » existante dans App Store Connect ; invisible pour les utilisateurs).
- Android : package `fr.avenx.app` (`android/app/build.gradle`).
- Ne plus les changer après le premier envoi.
- Version : `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` dans Xcode, `versionName` / `versionCode` dans `android/app/build.gradle`.
  Chaque envoi aux stores doit augmenter le numéro de build.

## Variables Vercel

| Variable | Rôle |
| --- | --- |
| `APPLE_TEAM_ID` | Liens universels iPhone (`/.well-known/apple-app-site-association`) |
| `ANDROID_CERT_SHA256` | Liens vérifiés Android (`/.well-known/assetlinks.json`) |
| `APNS_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID` | Notifications iPhone (clé .p8 Apple). `APNS_SANDBOX=1` seulement pour une app lancée depuis Xcode |
| `FCM_SERVICE_ACCOUNT` | Notifications Android (JSON du compte de service Firebase) |
| `NEXT_PUBLIC_REVENUECAT_IOS_KEY`, `NEXT_PUBLIC_REVENUECAT_ANDROID_KEY` | Clés publiques RevenueCat (achats dans l'app). La clé iOS est déjà dans le code par défaut |
| `REVENUECAT_SECRET_KEY`, `REVENUECAT_WEBHOOK_AUTH` | Vérification serveur des achats et webhook `https://www.avenx.fr/api/revenuecat/webhook` |

Base de données : migration `supabase/migrations/20261214100000_avenx_stores.sql` (source `google` pour les abonnements, table des jetons push).

## Android : notifications

Placer `google-services.json` (projet Firebase, app Android `fr.avenx.app`) dans `android/app/`. Sans ce fichier, l'app se construit mais ne reçoit pas de notifications.
