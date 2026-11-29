import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Les fiches salle lisent le fichier des salles côté serveur.
  outputFileTracingIncludes: {
    "/salle/*": ["./public/data/gyms.json"],
    "/u/*": ["./assets/og/*.woff", "./public/brand/logo.png"],
  },
};

export default nextConfig;
