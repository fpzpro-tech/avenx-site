import { checkWebhookAuth, syncFromRevenueCat } from "@/lib/premium/revenuecat";

/**
 * Webhook RevenueCat (achat, renouvellement, résiliation, expiration, remboursement…).
 * À régler sur https://www.avenx.fr/api/revenuecat/webhook (avec www : avenx.fr redirige et perd le POST).
 * Les événements peuvent arriver dans le désordre : on relit toujours l'état complet chez RevenueCat.
 */
export async function POST(req: Request) {
  if (!checkWebhookAuth(req.headers.get("authorization"))) return Response.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { event?: { app_user_id?: string; transferred_to?: string[]; type?: string } } | null;
  const ev = body?.event;
  if (!ev) return Response.json({ ignored: true });
  const ids = new Set([ev.app_user_id, ...(ev.transferred_to ?? [])].filter((id): id is string => Boolean(id) && /^[0-9a-f-]{36}$/i.test(id!)));
  for (const id of ids) await syncFromRevenueCat(id);
  return Response.json({ ok: true, type: ev.type ?? null });
}
