import { detectBrand, type BrandKey } from "./brands";

/** Salle au format compact (envoyée telle quelle au navigateur). */
export type Gym = {
  id: string; // ex. "n123456" (n = node, w = way, r = relation OSM)
  lat: number;
  lon: number;
  name: string;
  brand: BrandKey;
  street: string;
  postcode: string;
  city: string;
  hours: string;
  website: string;
};

/**
 * La requête est découpée en bandes de longitude : le cache de données de Next refuse
 * les réponses de plus de 2 Mo, et la France entière en CSV dépasserait cette limite.
 * Les bandes couvrent tout le globe, donc l'outre-mer est inclus.
 */
const BANDS: [number, number][] = [
  [-180, 0],
  [0, 2.35],
  [2.35, 4.6],
  [4.6, 180],
];

function query([west, east]: [number, number]) {
  const bbox = `(-90,${west},90,${east})`;
  return `[out:csv(::type,::id,::lat,::lon,name,brand,sport,"addr:housenumber","addr:street","addr:postcode","addr:city",opening_hours,website;true)][timeout:180];
area["ISO3166-1"="FR"][admin_level=2]->.fr;
(nwr["leisure"="fitness_centre"](area.fr)${bbox};nwr["sport"="crossfit"]["leisure"~"sports_centre|fitness_centre"](area.fr)${bbox};);
out center;`;
}

const MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

const WEEK = 60 * 60 * 24 * 7;

function parse(csv: string): Gym[] {
  const lines = csv.split("\n");
  const out: Gym[] = [];
  const seen = new Set<string>();
  for (let i = 1; i < lines.length; i++) {
    const c = lines[i].split("\t");
    if (c.length < 4) continue;
    const lat = Number(c[2]);
    const lon = Number(c[3]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const id = `${c[0]?.[0] ?? "n"}${c[1]}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const name = (c[4] ?? "").trim();
    const brand = detectBrand(name, c[5] ?? "", c[6] ?? "");
    out.push({
      id,
      lat: Math.round(lat * 1e5) / 1e5,
      lon: Math.round(lon * 1e5) / 1e5,
      name: name || (brand === "independante" ? "Salle de sport" : ""),
      brand,
      street: [c[7], c[8]].filter(Boolean).join(" ").trim(),
      postcode: (c[9] ?? "").trim(),
      city: (c[10] ?? "").trim(),
      hours: (c[11] ?? "").trim(),
      website: (c[12] ?? "").trim(),
    });
  }
  return out;
}

/**
 * Toutes les salles de France depuis OpenStreetMap (© contributeurs OSM, licence ODbL).
 * Chaque bande (CSV, moins de 2 Mo) est mise en cache une semaine par Next.
 */
export async function fetchGyms(): Promise<Gym[]> {
  const parts = await Promise.all(BANDS.map(fetchBand));
  if (parts.some((p) => p === null)) return [];
  const seen = new Set<string>();
  return parts.flat().filter((g) => g && !seen.has(g.id) && (seen.add(g.id), true)) as Gym[];
}

async function fetchBand(band: [number, number]): Promise<Gym[] | null> {
  const url = `?data=${encodeURIComponent(query(band))}`;
  for (const base of MIRRORS) {
    try {
      const res = await fetch(base + url, {
        headers: { "User-Agent": "AVENX/1.0 (import des salles de sport)" },
        next: { revalidate: WEEK, tags: ["gyms"] },
      });
      if (!res.ok) continue;
      const text = await res.text();
      // Une réponse sans en-tête CSV est une erreur Overpass (délai dépassé, surcharge).
      if (!text.startsWith("@type")) continue;
      return parse(text);
    } catch {
      // miroir suivant
    }
  }
  return null;
}

export async function findGym(id: string): Promise<Gym | null> {
  const gyms = await fetchGyms();
  return gyms.find((g) => g.id === id) ?? null;
}

export function gymTitle(g: Gym, brandLabel: string) {
  if (g.name && g.brand !== "independante" && !g.name.toLowerCase().includes(brandLabel.toLowerCase())) {
    return `${brandLabel} ${g.name}`;
  }
  return g.name || brandLabel;
}

export function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
