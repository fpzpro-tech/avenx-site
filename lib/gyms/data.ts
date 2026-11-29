import { readFile } from "node:fs/promises";
import path from "node:path";
import type { BrandKey } from "./brands";

/** Salle au format compact. */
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

export type GymRow = [string, number, number, string, BrandKey, string, string, string, string, string];

let memo: Promise<Gym[]> | null = null;

/**
 * Toutes les salles de France (© contributeurs OpenStreetMap, licence ODbL).
 * Lues depuis public/data/gyms.json, généré par scripts/import-gyms.mjs :
 * aucun appel à Overpass pendant une requête.
 */
export function fetchGyms(): Promise<Gym[]> {
  memo ??= readFile(path.join(process.cwd(), "public", "data", "gyms.json"), "utf8")
    .then((txt) =>
      (JSON.parse(txt).rows as GymRow[]).map(([id, lat, lon, name, brand, street, postcode, city, hours, website]) => ({
        id,
        lat,
        lon,
        name,
        brand,
        street,
        postcode,
        city,
        hours,
        website,
      })),
    )
    .catch(() => {
      memo = null;
      return [];
    });
  return memo;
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
