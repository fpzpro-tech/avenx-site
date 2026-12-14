/**
 * Liens vérifiés Android : un lien www.avenx.fr/app… ouvre l'app AVENX si elle est installée.
 * Variable Vercel ANDROID_CERT_SHA256 = empreinte SHA-256 de la clé de signature de l'app
 * (Play Console > Test et publication > Intégrité de l'app). Plusieurs empreintes : séparées par des virgules.
 */
export function GET() {
  const prints = (process.env.ANDROID_CERT_SHA256 ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (prints.length === 0) return new Response("Not found", { status: 404 });
  return Response.json(
    [
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: { namespace: "android_app", package_name: "fr.avenx.app", sha256_cert_fingerprints: prints },
      },
    ],
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}
