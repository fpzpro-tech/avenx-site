import { createPrivateKey, createSign } from "node:crypto";
import { connect } from "node:http2";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Notifications push de l'app des stores.
 *  - iPhone : directement chez Apple (APNs), avec la clé .p8 du compte développeur.
 *  - Android : Firebase Cloud Messaging (API HTTP v1), avec le compte de service Firebase.
 * Sans les variables d'environnement, l'envoi est simplement ignoré.
 *
 * Variables Vercel :
 *   APNS_KEY (contenu du fichier .p8), APNS_KEY_ID, APNS_TEAM_ID, APNS_BUNDLE_ID (défaut com.pablodev26.barzone, l'identifiant iPhone),
 *   APNS_SANDBOX=1 seulement pour une app lancée depuis Xcode (TestFlight et App Store = production).
 *   FCM_SERVICE_ACCOUNT (JSON complet du compte de service Firebase).
 */

export type PushMessage = { title: string; body: string; url?: string };

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

function jwt(header: object, claims: object, key: string, alg: "ES256" | "RS256") {
  const input = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
  const signer = createSign("SHA256");
  signer.update(input);
  const sig = signer.sign(alg === "ES256" ? { key: createPrivateKey(key), dsaEncoding: "ieee-p1363" } : createPrivateKey(key));
  return `${input}.${b64url(sig)}`;
}

// Jetons d'accès gardés 50 min (Apple en accepte 1 h, Google 1 h).
let apnsCache: { token: string; at: number } | null = null;
let fcmCache: { token: string; at: number } | null = null;
const FRESH = 50 * 60 * 1000;

function apnsToken() {
  const key = process.env.APNS_KEY?.replace(/\\n/g, "\n");
  const kid = process.env.APNS_KEY_ID;
  const iss = process.env.APNS_TEAM_ID;
  if (!key || !kid || !iss) return null;
  if (apnsCache && Date.now() - apnsCache.at < FRESH) return apnsCache.token;
  const token = jwt({ alg: "ES256", kid }, { iss, iat: Math.floor(Date.now() / 1000) }, key, "ES256");
  apnsCache = { token, at: Date.now() };
  return token;
}

async function fcmAuth(): Promise<{ token: string; project: string } | null> {
  const raw = process.env.FCM_SERVICE_ACCOUNT;
  if (!raw) return null;
  let sa: { client_email: string; private_key: string; project_id: string };
  try {
    sa = JSON.parse(raw);
  } catch {
    return null;
  }
  if (fcmCache && Date.now() - fcmCache.at < FRESH) return { token: fcmCache.token, project: sa.project_id };
  const now = Math.floor(Date.now() / 1000);
  const assertion = jwt(
    { alg: "RS256", typ: "JWT" },
    { iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 },
    sa.private_key,
    "RS256",
  );
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) return null;
  const { access_token } = (await res.json()) as { access_token: string };
  fcmCache = { token: access_token, at: Date.now() };
  return { token: access_token, project: sa.project_id };
}

/** Envoie à une liste de jetons iPhone ; renvoie les jetons morts (app désinstallée…). */
async function sendApns(tokens: string[], msg: PushMessage): Promise<string[]> {
  const auth = apnsToken();
  if (!auth || tokens.length === 0) return [];
  const host = process.env.APNS_SANDBOX === "1" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com";
  const topic = process.env.APNS_BUNDLE_ID || "com.pablodev26.barzone";
  const payload = JSON.stringify({ aps: { alert: { title: msg.title, body: msg.body }, sound: "default" }, url: msg.url });
  const dead: string[] = [];
  const client = connect(host);
  client.on("error", () => {});
  try {
    await Promise.all(
      tokens.map(
        (t) =>
          new Promise<void>((resolve) => {
            const req = client.request({
              ":method": "POST",
              ":path": `/3/device/${t}`,
              authorization: `bearer ${auth}`,
              "apns-topic": topic,
              "apns-push-type": "alert",
              "content-type": "application/json",
            });
            let status = 0;
            let body = "";
            req.on("response", (h) => (status = Number(h[":status"])));
            req.on("data", (c) => (body += c));
            req.on("end", () => {
              if (status === 410 || /BadDeviceToken|Unregistered/.test(body)) dead.push(t);
              else if (status !== 200) console.error("apns", status, body.slice(0, 200));
              resolve();
            });
            req.on("error", () => resolve());
            req.setTimeout(5000, () => {
              req.close();
              resolve();
            });
            req.end(payload);
          }),
      ),
    );
  } finally {
    client.close();
  }
  return dead;
}

async function sendFcm(tokens: string[], msg: PushMessage): Promise<string[]> {
  if (tokens.length === 0) return [];
  const auth = await fcmAuth();
  if (!auth) return [];
  const dead: string[] = [];
  await Promise.all(
    tokens.map(async (t) => {
      try {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${auth.project}/messages:send`, {
          method: "POST",
          headers: { authorization: `Bearer ${auth.token}`, "content-type": "application/json" },
          body: JSON.stringify({
            message: {
              token: t,
              notification: { title: msg.title, body: msg.body },
              data: msg.url ? { url: msg.url } : undefined,
              android: { priority: "high", notification: { color: "#f5c542" } },
            },
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (res.status === 404 || res.status === 400) {
          const text = await res.text();
          if (/UNREGISTERED|INVALID_ARGUMENT|registration-token-not-registered/.test(text)) dead.push(t);
        } else if (!res.ok) console.error("fcm", res.status);
      } catch {
        /* réseau : on réessaiera au prochain message */
      }
    }),
  );
  return dead;
}

/** Notifie tous les téléphones (app des stores) d'un ou plusieurs athlètes. Ne lève jamais d'erreur. */
export async function sendPush(userIds: string[], msg: PushMessage) {
  const db = createAdminClient();
  if (!db || userIds.length === 0) return;
  try {
    const { data } = await db.from("avenx_push_tokens").select("token, platform").in("user_id", userIds);
    if (!data?.length) return;
    const ios = data.filter((r) => r.platform === "ios").map((r) => r.token);
    const android = data.filter((r) => r.platform === "android").map((r) => r.token);
    const dead = [...(await sendApns(ios, msg)), ...(await sendFcm(android, msg))];
    if (dead.length) await db.from("avenx_push_tokens").delete().in("token", dead);
  } catch (e) {
    console.error("push", e instanceof Error ? e.message : e);
  }
}
