"use client";

import { trackEvent } from "@/lib/analytics/consent";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Mode = "login" | "signup" | "forgot" | "reset";

const COPY: Record<Mode, { title: string; sub: string; cta: string; kicker: string }> = {
  login: { title: "Continuer", sub: "Reprends ta partie là où tu l'as laissée.", cta: "Continuer", kicker: "Joueur existant" },
  signup: {
    title: "Nouvelle partie",
    sub: "Niveau 1, rang Rookie. Ta première séance peut démarrer dans deux minutes.",
    cta: "Lancer la partie",
    kicker: "Saison 01 · Inscription gratuite",
  },
  forgot: { title: "Mot de passe oublié", sub: "On t'envoie un lien pour en choisir un nouveau.", cta: "Envoyer le lien", kicker: "Récupération" },
  reset: { title: "Nouveau mot de passe", sub: "Choisis un mot de passe d'au moins 8 caractères.", cta: "Enregistrer", kicker: "Sécurité" },
};

function translateError(message: string) {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "E-mail ou mot de passe incorrect.";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "Un compte existe déjà avec cet e-mail. Connecte-toi.";
  if (m.includes("email not confirmed")) return "Confirme d'abord ton e-mail grâce au lien reçu.";
  if (m.includes("password")) return "Mot de passe trop faible : 8 caractères minimum.";
  if (m.includes("rate limit")) return "Trop d'essais. Réessaie dans quelques minutes.";
  return "Une erreur est survenue. Réessaie dans un instant.";
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const copy = COPY[mode];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setInfo(null);
    const supabase = createClient();
    const origin = window.location.origin;

    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace("/app");
        router.refresh();
        return;
      }
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${origin}/auth/callback?next=/bienvenue` },
        });
        if (error) throw error;
        trackEvent("sign_up", { method: "email" });
        if (data.session) {
          router.replace("/bienvenue");
          router.refresh();
          return;
        }
        setInfo(`Compte créé. Clique sur le lien envoyé à ${email} pour l'activer.`);
        return;
      }
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${origin}/auth/callback?next=/nouveau-mot-de-passe`,
        });
        if (error) throw error;
        setInfo("Si un compte existe avec cet e-mail, le lien vient de partir.");
        return;
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      router.replace("/app");
      router.refresh();
    } catch (err) {
      setError(translateError(err instanceof Error ? err.message : String(err)));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="g-panel form g-bracket" onSubmit={onSubmit} noValidate>
      <p className="g-kicker gold">{copy.kicker}</p>
      <h1>{copy.title}</h1>
      <p className="g-muted">{copy.sub}</p>

      {mode !== "reset" && (
        <label>
          <span>E-mail</span>
          <input
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      )}

      {mode !== "forgot" && (
        <label>
          <span>Mot de passe</span>
          <input
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
      )}

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {info && (
        <p className="note" role="status">
          {info}
        </p>
      )}

      <button className="g-btn block xl" type="submit" disabled={pending}>
        <span className="g-key">A</span>
        {pending ? "Chargement…" : copy.cta}
      </button>

      <div className="form-links">
        {mode === "login" && (
          <>
            <Link className="g-link" href="/inscription">Pas encore de compte ? Nouvelle partie</Link>
            <Link className="g-link" href="/mot-de-passe-oublie">Mot de passe oublié</Link>
          </>
        )}
        {mode === "signup" && (
          <>
            <Link className="g-link" href="/connexion">Déjà un compte, même sur l&apos;app iPhone ? Continuer</Link>
            <span className="g-muted">
              En créant un compte, tu confirmes avoir 16 ans ou plus.
            </span>
          </>
        )}
        {mode === "forgot" && <Link className="g-link" href="/connexion">Retour à la connexion</Link>}
      </div>
    </form>
  );
}
