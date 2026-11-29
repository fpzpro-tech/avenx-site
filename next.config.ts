import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Les fiches salle lisent le fichier des salles côté serveur.
  outputFileTracingIncludes: {
    "/salle/*": ["./public/data/gyms.json"],
  },
};

export default nextConfig;
