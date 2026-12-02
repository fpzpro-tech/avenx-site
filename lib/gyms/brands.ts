/** Enseignes reconnues (cahier des charges §4.2). Détection à partir des tags OpenStreetMap. */
export const BRANDS = [
  { key: "basicfit", label: "Basic-Fit", match: /basic[\s-]?fit/i },
  { key: "fitnesspark", label: "Fitness Park", match: /fitness\s?park/i },
  { key: "orangebleue", label: "L'Orange Bleue", match: /orange\s?bleue/i },
  { key: "keepcool", label: "Keepcool", match: /keep\s?cool/i },
  { key: "onair", label: "On Air", match: /\bon\s?air\b/i },
  { key: "neoness", label: "Neoness", match: /neoness/i },
  { key: "gigafit", label: "Gigafit", match: /giga\s?fit/i },
  { key: "crossfit", label: "CrossFit", match: /cross\s?fit/i },
] as const;

export type BrandKey = (typeof BRANDS)[number]["key"] | "independante" | "autre";

export const BRAND_LABEL: Record<BrandKey, string> = {
  ...(Object.fromEntries(BRANDS.map((b) => [b.key, b.label])) as Record<(typeof BRANDS)[number]["key"], string>),
  independante: "Salle indépendante",
  autre: "Autre enseigne",
};

/** Salles « indépendantes et autres enseignes » : la catégorie que la communauté fait grandir. */
export function isIndependent(b: BrandKey) {
  return b === "independante" || b === "autre";
}

export function detectBrand(name: string, brand: string, sport: string): BrandKey {
  const hay = `${brand} ${name}`;
  for (const b of BRANDS) if (b.match.test(hay)) return b.key;
  if (/crossfit/i.test(sport)) return "crossfit";
  return "independante";
}
