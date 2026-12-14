import { createClient } from "@/lib/supabase/server";

/** L'app des stores enregistre (ou retire) le jeton de notifications du téléphone pour l'athlète connecté. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ ok: false }, { status: 401 });

  const input = (await req.json().catch(() => null)) as { token?: unknown; platform?: unknown; remove?: unknown } | null;
  const token = typeof input?.token === "string" ? input.token : "";
  const platform = input?.platform === "ios" || input?.platform === "android" ? input.platform : null;
  if (!token || token.length > 4096) return Response.json({ ok: false }, { status: 400 });

  if (input?.remove === true) {
    await supabase.rpc("avenx_push_unregister", { p_token: token });
    return Response.json({ ok: true });
  }
  if (!platform) return Response.json({ ok: false }, { status: 400 });
  const { data, error } = await supabase.rpc("avenx_push_register", { p_token: token, p_platform: platform });
  if (error) console.error("push-register", error.code, error.message);
  return Response.json({ ok: data === true });
}
