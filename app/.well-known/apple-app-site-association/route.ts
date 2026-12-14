/**
 * Liens universels iPhone : un lien www.avenx.fr/app… (e-mail, partage) ouvre l'app AVENX si elle est installée.
 * Variable Vercel APPLE_TEAM_ID = identifiant d'équipe du compte développeur Apple (10 caractères).
 */
export function GET() {
  const team = process.env.APPLE_TEAM_ID;
  if (!team) return new Response("Not found", { status: 404 });
  const bundle = process.env.APNS_BUNDLE_ID || "com.pablodev26.barzone";
  return Response.json(
    {
      applinks: {
        details: [
          {
            appIDs: [`${team}.${bundle}`],
            components: [{ "/": "/app*" }, { "/": "/auth/*" }, { "/": "/nouveau-mot-de-passe*" }],
          },
        ],
      },
    },
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}
