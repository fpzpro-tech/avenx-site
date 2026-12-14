import { createHmac, timingSafeEqual } from "node:crypto";

/** Appels à l'API Stripe sans SDK (formulaire encodé, comme l'attend Stripe). */

type Params = Record<string, string | number | boolean | undefined | null>;

export const stripeReady = () => Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID);

export async function stripe<T = Record<string, unknown>>(path: string, params?: Params, method: "GET" | "POST" | "DELETE" = "POST"): Promise<T> {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined && v !== null) body.append(k, String(v));
  const url = `https://api.stripe.com/v1/${path}${method === "GET" && params ? `?${body}` : ""}`;
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: method === "POST" ? body : undefined,
    cache: "no-store",
  });
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(json.error?.message ?? `Stripe ${res.status}`);
  return json;
}

/** Vérifie l'en-tête Stripe-Signature (t=…,v1=…) avec le secret du webhook, à 5 minutes près. */
export function verifyStripeSignature(payload: string, header: string | null, secret: string, now = Date.now()) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const t = Number(parts.t);
  const sigs = header
    .split(",")
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3));
  if (!t || !sigs.length || Math.abs(now / 1000 - t) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`).digest();
  return sigs.some((s) => {
    const got = Buffer.from(s, "hex");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

export const siteUrl = (req: Request) => {
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "avenx.fr";
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
};
