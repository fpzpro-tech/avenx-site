// Importe toutes les salles de sport de France depuis OpenStreetMap (Overpass)
// et les écrit dans public/data/gyms.json.
// Données © contributeurs OpenStreetMap, licence ODbL.
//
//   node --experimental-strip-types scripts/import-gyms.mjs
import { writeFile } from "node:fs/promises";

const { detectBrand } = await import(new URL("../lib/gyms/brands.ts", import.meta.url).href);

const QUERY = `[out:csv(::type,::id,::lat,::lon,name,brand,sport,"addr:housenumber","addr:street","addr:postcode","addr:city",opening_hours,website;true)][timeout:600];
area["ISO3166-1"="FR"][admin_level=2]->.fr;
(nwr["leisure"="fitness_centre"](area.fr);nwr["sport"="crossfit"]["leisure"~"sports_centre|fitness_centre"](area.fr););
out center;`;

const MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

// Studios sans plateau de musculation, souvent tagués « fitness_centre » dans OpenStreetMap.
const NOT_A_GYM = /\b(yoga|pilates|danse|dance|zumba|barre|massage|spa|sophrologie|méditation|meditation|kiné|kine|ostéo|osteo|équitation|escalade|piscine)\b/i;

// Moins que ça, c'est une réponse partielle (délai dépassé ou miroir incomplet).
const MIN_GYMS = 3000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parse(csv) {
  const rows = [];
  const seen = new Set();
  for (const line of csv.split("\n").slice(1)) {
    const c = line.split("\t");
    if (c.length < 4) continue;
    const lat = Number(c[2]);
    const lon = Number(c[3]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const id = `${c[0][0]}${c[1]}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const name = (c[4] ?? "").trim();
    if (NOT_A_GYM.test(name)) continue;
    const brand = detectBrand(name, c[5] ?? "", c[6] ?? "");
    rows.push([
      id,
      Math.round(lat * 1e5) / 1e5,
      Math.round(lon * 1e5) / 1e5,
      name || (brand === "independante" ? "Salle de sport" : ""),
      brand,
      [c[7], c[8]].filter(Boolean).join(" ").trim(),
      (c[9] ?? "").trim(),
      (c[10] ?? "").trim(),
      (c[11] ?? "").trim(),
      (c[12] ?? "").trim(),
    ]);
  }
  return rows;
}

async function download() {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await sleep(60_000);
    for (const url of MIRRORS) {
      try {
        console.log(`Overpass (essai ${attempt + 1}) : ${url}`);
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": "AVENX/1.0 (import des salles de sport)",
          },
          body: `data=${encodeURIComponent(QUERY)}`,
          signal: AbortSignal.timeout(660_000),
        });
        const text = await res.text();
        if (!res.ok || !text.startsWith("@type")) {
          console.log(`  réponse refusée (${res.status}) : ${text.slice(0, 160)}`);
          continue;
        }
        const rows = parse(text);
        console.log(`  ${rows.length} salles`);
        if (rows.length >= MIN_GYMS) return rows;
      } catch (e) {
        console.log(`  échec : ${e.message} ${e.cause?.code ?? ""}`);
      }
    }
  }
  throw new Error("Aucun miroir Overpass n'a renvoyé la liste complète : fichier non modifié.");
}

const rows = await download();
rows.sort((a, b) => (a[0] < b[0] ? -1 : 1));

const out = {
  source: "© contributeurs OpenStreetMap (ODbL)",
  updated: new Date().toISOString().slice(0, 10),
  columns: ["id", "lat", "lon", "name", "brand", "street", "postcode", "city", "hours", "website"],
  count: rows.length,
  rows,
};
await writeFile(new URL("../public/data/gyms.json", import.meta.url), JSON.stringify(out));
console.log(`${rows.length} salles écrites dans public/data/gyms.json`);
