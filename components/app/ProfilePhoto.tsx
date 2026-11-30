"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { squareCanvas, stylize, toBlob } from "@/lib/avatar/stylize";
import { createClient } from "@/lib/supabase/client";

type Variant = "photo" | "avatar";

export function ProfilePhoto({
  userId,
  current,
  rankColor,
}: {
  userId: string;
  current: string | null;
  rankColor: string;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{
    photo: HTMLCanvasElement;
    avatar: HTMLCanvasElement;
    urls: Record<Variant, string>;
  } | null>(null);
  const [pick, setPick] = useState<Variant>("avatar");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    if (!/^image\//.test(f.type))
      return setError("Choisis une image (JPG, PNG, HEIC converti).");
    setBusy("Création de ton avatar…");
    try {
      const photo = await squareCanvas(f);
      // Laisse le navigateur afficher le message avant le calcul.
      await new Promise((r) => setTimeout(r, 30));
      const avatar = stylize(photo, rankColor);
      setPreview({
        photo,
        avatar,
        urls: {
          photo: photo.toDataURL("image/jpeg", 0.85),
          avatar: avatar.toDataURL("image/jpeg", 0.85),
        },
      });
      setPick("avatar");
    } catch {
      setError("Impossible de lire cette image. Essaie une autre photo.");
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!preview) return;
    setBusy("Enregistrement…");
    setError(null);
    const supabase = createClient();
    const blob = await toBlob(
      pick === "photo" ? preview.photo : preview.avatar,
      "image/jpeg",
      0.88,
    );
    const path = `${userId}/${pick}-${Date.now()}.jpg`;
    const up = await supabase.storage
      .from("avatars")
      .upload(path, blob, {
        contentType: "image/jpeg",
        upsert: false,
        cacheControl: "31536000",
      });
    if (up.error) {
      setBusy(null);
      return setError("Envoi impossible. Vérifie ta connexion et réessaie.");
    }
    const url = supabase.storage.from("avatars").getPublicUrl(path)
      .data.publicUrl;
    const { data, error } = await supabase.rpc(
      "avenx_set_public_profile_avatar",
      { p_avatar_url: url },
    );
    setBusy(null);
    const res = data as { ok?: boolean; reason?: string } | null;
    if (error || !res?.ok)
      return setError(
        res?.reason === "profile_missing"
          ? "Choisis d'abord ton pseudo dans Confidentialité, puis réessaie."
          : "Photo envoyée mais pas encore liée à ton profil. Réessaie.",
      );
    setPreview(null);
    router.refresh();
  }

  async function remove() {
    setBusy("…");
    await createClient().rpc("avenx_set_public_profile_avatar", {
      p_avatar_url: null,
    });
    setBusy(null);
    router.refresh();
  }

  return (
    <div className="pp">
      <button
        type="button"
        className="pp-frame"
        style={{ ["--rank" as string]: rankColor }}
        onClick={() => input.current?.click()}
        aria-label={current ? "Changer ma photo" : "Ajouter ma photo"}
      >
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current} alt="" width={76} height={76} />
        ) : (
          <span>+</span>
        )}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => onFile(e.target.files?.[0])}
      />

      {(preview || busy || error) &&
        createPortal(
          <div
            className="fr-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Photo de profil"
            onClick={() => !busy && setPreview(null)}
          >
            <div
              className="g-panel fr-sheet-body pp-sheet"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="g-kicker gold">Photo de profil</p>
              {busy && !preview && <p className="g-muted">{busy}</p>}
              {preview && (
                <>
                  <div
                    className="pp-choices"
                    role="radiogroup"
                    aria-label="Ce qui s'affiche sur ton profil"
                  >
                    {(["avatar", "photo"] as const).map((v) => (
                      <button
                        key={v}
                        role="radio"
                        aria-checked={pick === v}
                        className={pick === v ? "on" : ""}
                        onClick={() => setPick(v)}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={preview.urls[v]}
                          alt={v === "avatar" ? "Avatar AVENX" : "Ta photo"}
                        />
                        <span>
                          {v === "avatar" ? "Avatar AVENX" : "Ma photo"}
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="g-muted fr-help">
                    L&apos;avatar est créé sur ton téléphone. Seule l&apos;image
                    que tu choisis est envoyée, et elle est visible sur ton
                    profil public.
                  </p>
                  <button
                    className="g-btn gold block"
                    onClick={save}
                    disabled={Boolean(busy)}
                  >
                    {busy ?? "Utiliser cette image"}
                  </button>
                </>
              )}
              {error && <p className="gm-error">{error}</p>}
              <div className="gm-actions">
                <button
                  className="g-btn ghost"
                  onClick={() => input.current?.click()}
                  disabled={Boolean(busy)}
                >
                  Autre photo
                </button>
                {current && !preview && (
                  <button
                    className="g-btn ghost danger"
                    onClick={remove}
                    disabled={Boolean(busy)}
                  >
                    Retirer ma photo
                  </button>
                )}
                <button
                  className="g-btn ghost"
                  onClick={() => {
                    setPreview(null);
                    setError(null);
                  }}
                  disabled={Boolean(busy && preview)}
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
