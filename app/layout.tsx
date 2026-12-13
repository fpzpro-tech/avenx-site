import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { RegisterServiceWorker } from "@/components/app/RegisterServiceWorker";
import { AnalyticsTracker } from "@/components/site/AnalyticsTracker";
import { CookieConsent } from "@/components/site/CookieConsent";
import "./globals.css";
import "./game.css";

// Polices hébergées avec le site (licence OFL) : le build ne dépend plus de Google Fonts.
const archivo = localFont({
  src: "./fonts/archivo.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono.woff2",
  variable: "--font-jetbrains-mono",
  weight: "100 800",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#07060d",
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://www.avenx.fr"),
  applicationName: "AVENX",
  title: "AVENX : ta salle, tes spots, ta progression",
  description:
    "La web app des pratiquants de musculation et de street workout : programmes adaptés aux appareils de ta salle, XP, rangs, classements et communauté.",
  appleWebApp: { capable: true, title: "AVENX", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  keywords: [
    "AVENX",
    "musculation",
    "salle de sport",
    "street workout",
    "calisthenics",
    "spots",
    "communauté street workout",
    "classement",
  ],
  openGraph: {
    title: "AVENX : ta salle. ton territoire. ta légende.",
    description:
      "Programmes adaptés aux appareils de ta salle, XP, rangs et classements. Gratuit, directement dans ton navigateur.",
    type: "website",
    locale: "fr_FR",
    siteName: "AVENX",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className={`${archivo.variable} ${jetbrainsMono.variable}`}>
      <body>
        {children}
        <RegisterServiceWorker />
        <CookieConsent />
        <AnalyticsTracker />
      </body>
    </html>
  );
}
