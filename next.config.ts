import type { NextConfig } from "next";

// En-têtes de sécurité : pas d'affichage du site dans une iframe (clickjacking), pas de devinette de type,
// référent limité, et seule la géolocalisation (carte) reste autorisée, uniquement pour AVENX.
// La CSP reste volontairement légère pour ne pas casser Supabase, les tuiles de carte et la barre Vercel.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
];

const nextConfig: NextConfig = {
  // Les fiches salle lisent le fichier des salles côté serveur.
  outputFileTracingIncludes: {
    "/salle/*": ["./public/data/gyms.json"],
    "/u/*": ["./assets/og/*.woff", "./public/brand/logo.png"],
  },
  // Écrans déjà visités gardés en mémoire 3 min : retour et changement d'onglet instantanés.
  experimental: { staleTimes: { dynamic: 180, static: 300 } },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
