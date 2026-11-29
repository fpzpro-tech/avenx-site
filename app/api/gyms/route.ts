import { fetchGyms } from "@/lib/gyms/data";

export const maxDuration = 300;

export async function GET() {
  const gyms = await fetchGyms();
  // Tableau de tableaux pour alléger la réponse : [id, lat, lon, nom, enseigne, rue, cp, ville]
  const rows = gyms.map((g) => [g.id, g.lat, g.lon, g.name, g.brand, g.street, g.postcode, g.city]);
  return Response.json(
    { count: rows.length, source: "© OpenStreetMap contributors (ODbL)", rows },
    {
      headers: {
        "Cache-Control": rows.length
          ? "public, s-maxage=86400, stale-while-revalidate=604800"
          : "no-store",
      },
    },
  );
}
