import { generateImage, gateway } from "ai";
import sharp from "sharp";
import { getPremium } from "@/lib/premium/access";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 120;

const DAILY_LIMIT = 3;
const MODELS = ["openai/gpt-image-2", "openai/gpt-image-1.5"];

const PROMPT = [
  "Transform this photo into an original stylized video game character portrait for the fitness app AVENX.",
  "Keep the person's likeness: face shape, skin tone, hairstyle, facial hair, glasses and expression.",
  "Style: premium open-world action game key art, painterly cel-shading, clean ink outlines, cinematic rim light in gold,",
  "deep violet night city background with soft neon bokeh, athletic look, head and shoulders, centered, looking at camera.",
  "Original design only: no text, no logos, no brand names, no existing game characters, no watermark.",
].join(" ");

/** Avatar IA : la photo carrée est envoyée au modèle d'image, le résultat est rangé dans avatars/<uid>/. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "auth" }, { status: 401 });
  if (!(await getPremium()).premium) return Response.json({ error: "premium" }, { status: 402 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("photo");
  if (
    !(file instanceof Blob) ||
    file.size > 2_000_000 ||
    !/^image\/(jpeg|png|webp)$/.test(file.type)
  )
    return Response.json({ error: "photo" }, { status: 400 });

  // Limite journalière, comptée sur les avatars IA déjà rangés dans le dossier de l'athlète.
  const { data: files } = await supabase.storage
    .from("avatars")
    .list(user.id, { limit: 100, search: "ia-" });
  const since = Date.now() - 24 * 3600 * 1000;
  const today = (files ?? []).filter((f) => {
    const ts = Number(/^ia-(\d+)\./.exec(f.name)?.[1]);
    return ts > since;
  }).length;
  if (today >= DAILY_LIMIT)
    return Response.json(
      { error: "limit", limit: DAILY_LIMIT },
      { status: 429 },
    );

  const input = await sharp(Buffer.from(await file.arrayBuffer()))
    .resize(1024, 1024, { fit: "cover" })
    .png()
    .toBuffer();

  let out: Uint8Array | null = null;
  for (const id of MODELS) {
    try {
      const { image } = await generateImage({
        model: gateway.image(id),
        prompt: { images: [input], text: PROMPT },
        size: "1024x1024",
        providerOptions: { openai: { quality: "medium" } },
        maxRetries: 1,
      });
      out = image.uint8Array;
      break;
    } catch (e) {
      console.error("avatar-ia", id, e instanceof Error ? e.message : e);
    }
  }
  if (!out) return Response.json({ error: "model" }, { status: 502 });

  const jpg = await sharp(out)
    .resize(512, 512)
    .jpeg({ quality: 88 })
    .toBuffer();
  const path = `${user.id}/ia-${Date.now()}.jpg`;
  const up = await supabase.storage
    .from("avatars")
    .upload(path, jpg, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (up.error) return Response.json({ error: "upload" }, { status: 500 });
  const url = supabase.storage.from("avatars").getPublicUrl(path)
    .data.publicUrl;
  return Response.json({ url, left: DAILY_LIMIT - today - 1 });
}
