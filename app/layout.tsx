import type { Metadata, Viewport } from "next";
import { Archivo, JetBrains_Mono, Teko } from "next/font/google";
import { RegisterServiceWorker } from "@/components/app/RegisterServiceWorker";
import "./globals.css";
import "./game.css";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

const teko = Teko({
  variable: "--font-teko",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "600"],
});

export const viewport: Viewport = {
  themeColor: "#060a1a",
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
    <html lang="fr" className={`${archivo.variable} ${teko.variable} ${jetbrainsMono.variable}`}>
      <body>
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
