"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { squareCanvas, stylize, toBlob } from "@/lib/avatar/stylize";
import { createClient } from "@/lib/supabase/client";

type Variant = "photo" | "avatar" | "ia";

const LABEL: Record<Variant, string> = {
  avatar: "Avatar AVENX",
  ia: "Avatar IA",
  photo: "Ma photo",
};

export function ProfilePhoto({
  userId,
  current,
  rankColor,
  premium = true,
  gold = false,
}: {
  userId: string;
  current: string | null;
  rankColor: string;
  /** L'avatar IA est réservé au Premium. */
  premium?: boolean;
  /** Membre Premium : contour doré. */
  gold?: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{
    photo: HTMLCanvasElement;
    avatar: HTMLCanvasElement;
    urls: Partial<Record<Variant, string>>;
  } | null>(null);
  const [pick, setPick] = useState<Variant>("avatar");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiConsent, setAiConsent] = useState(false);

  async function generateAi() {
    if (!preview) return;
    setAiBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append(
        "photo",
        await toBlob(preview.photo, "image/jpeg", 0.9),
        "photo.jpg",
      );
      const res = await fetch("/api/avatar-ia", { method: "POST", body: fd });
      const body = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
        limit?: number;
      };
      if (!res.ok || !body.url) {
        setError(
          body.error === "limit"
            ? `Tu as déjà généré ${body.limit} avatars IA aujourd'hui. Réessaie demain.`
            : "L'IA n'a pas pu créer ton avatar. Réessaie dans un instant.",
        );
        return;
      }
      setPreview((p) => (p ? { ...p, urls: { ...p.urls, ia: body.url } } : p));
      setPick("ia");
    } catch {
      setError("Connexion impossible. Réessaie.");
    } finally {
      setAiBusy(false);
    }
  }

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
      setAiConsent(false);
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
    let url = preview.urls.ia ?? "";
    if (pick !== "ia") {
      const blob = await toBlob(
        pick === "photo" ? preview.photo : preview.avatar,
        "image/jpeg",
        0.88,
      );
      const path = `${userId}/${pick}-${Date.now()}.jpg`;
      const up = await supabase.storage.from("avatars").upload(path, blob, {
        contentType: "image/jpeg",
        upsert: false,
        cacheControl: "31536000",
      });
      if (up.error) {
        setBusy(null);
        return setError("Envoi impossible. Vérifie ta connexion et réessaie.");
      }
      url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    }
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
        className={gold ? "pp-frame prem" : "pp-frame"}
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
            onClick={() => !busy && !aiBusy && setPreview(null)}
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
                    {(["avatar", "ia", "photo"] as const).map((v) => (
                      <button
                        key={v}
                        role="radio"
                        aria-checked={pick === v}
                        className={pick === v ? "on" : ""}
                        onClick={() =>
                          preview.urls[v] ? setPick(v) : setAiConsent(true)
                        }
                        disabled={!preview.urls[v] && aiBusy}
                      >
                        {preview.urls[v] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={preview.urls[v]} alt={LABEL[v]} />
                        ) : (
                          <i className={`pp-ia-slot${aiBusy ? " busy" : ""}`}>
                            {aiBusy ? "Création…" : "✦"}
                          </i>
                        )}
                        <span>
                          {LABEL[v]}
                          {v === "ia" && !premium && <b className="g-lock">★</b>}
                        </span>
                      </button>
                    ))}
                  </div>
                  {aiConsent && !preview.urls.ia && !premium && (
                    <div className="pp-consent">
                      <p className="g-muted fr-help">
                        L&apos;avatar IA fait partie de Premium. Ton avatar AVENX (filtre) reste
                        gratuit.
                      </p>
                      <a className="g-btn gold block" href="/app/premium?f=avatar">
                        Passer Premium
                      </a>
                    </div>
                  )}
                  {aiConsent && !preview.urls.ia && premium && (
                    <div className="pp-consent">
                      <p className="g-muted fr-help">
                        Pour l&apos;avatar IA, ta photo est envoyée à un service
                        d&apos;image IA (OpenAI, via Vercel) le temps de la
                        création. Compte 30 secondes à 1 minute, 3 essais par
                        jour.
                      </p>
                      <button
                        className="g-btn ghost block"
                        onClick={generateAi}
                        disabled={aiBusy}
                      >
                        {aiBusy ? "Création en cours…" : "Créer mon avatar IA"}
                      </button>
                    </div>
                  )}
                  <p className="g-muted fr-help">
                    L&apos;avatar AVENX est créé sur ton téléphone. L&apos;image
                    que tu choisis est visible sur ton profil public.
                  </p>
                  <button
                    className="g-btn gold block"
                    onClick={save}
                    disabled={Boolean(busy) || aiBusy || !preview.urls[pick]}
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
