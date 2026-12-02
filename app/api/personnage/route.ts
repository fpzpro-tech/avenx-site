import { generateImage, gateway } from "ai";
import sharp from "sharp";
import { bodyKey, bodyPrompt } from "@/lib/avatar/body";
import { getAthlete } from "@/lib/game/profile";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 120;

const DAILY_LIMIT = 3;
const MODELS = ["openai/gpt-image-2", "openai/gpt-image-1.5"];

/**
 * Rendu réaliste du personnage du profil (homme ou femme, tenue selon le rang).
 * Généré une seule fois par sexe / palier / tranche d'âge, puis réutilisé.
 */
export async function POST() {
  const a = await getAthlete();
  if (!a) return Response.json({ error: "auth" }, { status: 401 });
  if (!a.gender) return Response.json({ error: "gender" }, { status: 400 });
  const supabase = await createClient();
  const key = bodyKey(a.gender, a.progress.rank, a.age);
  const bucket = supabase.storage.from("avatars");

  const { data: files } = await bucket.list(a.userId, { limit: 100, search: "corps-" });
  const ready = (files ?? []).filter((f) => f.name.startsWith(`${key}-`)).sort((x, y) => y.name.localeCompare(x.name))[0];
  if (ready) return Response.json({ url: bucket.getPublicUrl(`${a.userId}/${ready.name}`).data.publicUrl });

  const since = Date.now() - 24 * 3600 * 1000;
  const today = (files ?? []).filter((f) => Number(/-(\d+)\.jpg$/.exec(f.name)?.[1]) > since).length;
  if (today >= DAILY_LIMIT) return Response.json({ error: "limit" }, { status: 429 });

  let out: Uint8Array | null = null;
  for (const id of MODELS) {
    try {
      const { image } = await generateImage({
        model: gateway.image(id),
        prompt: bodyPrompt(a.gender, a.progress.rank, a.age),
        size: "1024x1536",
        providerOptions: { openai: { quality: "medium" } },
        maxRetries: 1,
      });
      out = image.uint8Array;
      break;
    } catch (e) {
      console.error("personnage", id, e instanceof Error ? e.message : e);
    }
  }
  if (!out) return Response.json({ error: "model" }, { status: 502 });

  const jpg = await sharp(out).resize(640, 960, { fit: "cover" }).jpeg({ quality: 84 }).toBuffer();
  const path = `${a.userId}/${key}-${Date.now()}.jpg`;
  const up = await bucket.upload(path, jpg, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (up.error) return Response.json({ error: "upload" }, { status: 500 });
  return Response.json({ url: bucket.getPublicUrl(path).data.publicUrl });
}
