"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Character } from "@/components/game/Character";
import { RANKS } from "@/lib/game/levels";
import { createClient } from "@/lib/supabase/client";

type Values = {
  username: string;
  trainingLocation: string;
  goal: string;
  level: string;
  sessionsPerWeek: number;
};

const LOCATIONS = [
  { value: "gym", label: "Salle de sport" },
  { value: "street_workout", label: "Spot de street workout" },
  { value: "mixed", label: "Les deux" },
  { value: "home", label: "À la maison" },
];

const GOALS = [
  { value: "muscle_gain", label: "Prise de muscle" },
  { value: "strength", label: "Force" },
  { value: "fat_loss", label: "Perte de gras" },
  { value: "fitness", label: "Remise en forme" },
  { value: "endurance", label: "Endurance" },
  { value: "calisthenics_skills", label: "Calisthénie" },
];

const LEVELS = [
  { value: "beginner", label: "Débutant" },
  { value: "intermediate", label: "Intermédiaire" },
  { value: "advanced", label: "Confirmé" },
];

const SESSIONS = [2, 3, 4, 5, 6];

function Chips({
  name,
  options,
  value,
  onChange,
}: {
  name: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="options" role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <button
          type="button"
          role="radio"
          aria-checked={value === o.value}
          key={o.value}
          className={value === o.value ? "on" : ""}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function OnboardingForm({ initial }: { initial: Values }) {
  const router = useRouter();
  const [v, setV] = useState<Values>(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof Values>(k: K, val: Values[K]) => setV((prev) => ({ ...prev, [k]: val }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const username = v.username.trim();
    if (!/^[a-zA-Z0-9_.-]{3,20}$/.test(username)) {
      setError("Pseudo : 3 à 20 caractères, lettres, chiffres, point, tiret ou underscore.");
      return;
    }
    setPending(true);
    setError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      router.replace("/connexion");
      return;
    }

    const pub = await supabase
      .from("public_profiles")
      .upsert({ user_id: user.id, username }, { onConflict: "user_id" });
    if (pub.error) {
      setPending(false);
      setError(pub.error.code === "23505" ? "Ce pseudo est déjà pris." : "Impossible d'enregistrer ton pseudo.");
      return;
    }

    const prof = await supabase.from("user_profile").upsert(
      {
        user_id: user.id,
        training_location: v.trainingLocation,
        goal: v.goal,
        level: v.level,
        sessions_per_week: v.sessionsPerWeek,
      },
      { onConflict: "user_id" },
    );
    if (prof.error) {
      setPending(false);
      setError("Impossible d'enregistrer ton profil. Réessaie.");
      return;
    }

    document.cookie = `avenx_world=${v.trainingLocation === "street_workout" ? "spot" : "salle"}; path=/; max-age=31536000; samesite=lax`;
    router.replace("/app");
    router.refresh();
  }

  return (
    <div className="create">
      <div className="g-panel create-stage">
        <span className="g-tag" style={{ ["--rank" as string]: RANKS[0].color }}>
          Niv. 1 · Rookie
        </span>
        <Character rank={RANKS[0]} level={1} />
      </div>
    <form className="g-panel form" onSubmit={onSubmit}>
      <p className="g-kicker gold">Étape 1 sur 1</p>
      <h1>Crée ton personnage</h1>
      <p className="g-muted">Cinq réponses et tu entres dans le monde. Tu pourras tout changer plus tard.</p>

      <label>
        <span>Ton pseudo</span>
        <input
          value={v.username}
          onChange={(e) => set("username", e.target.value)}
          autoComplete="nickname"
          maxLength={20}
          required
        />
      </label>

      <fieldset>
        <legend>Où tu t&apos;entraînes surtout</legend>
        <Chips name="Lieu" options={LOCATIONS} value={v.trainingLocation} onChange={(x) => set("trainingLocation", x)} />
      </fieldset>

      <fieldset>
        <legend>Ton objectif</legend>
        <Chips name="Objectif" options={GOALS} value={v.goal} onChange={(x) => set("goal", x)} />
      </fieldset>

      <fieldset>
        <legend>Ton niveau</legend>
        <Chips name="Niveau" options={LEVELS} value={v.level} onChange={(x) => set("level", x)} />
      </fieldset>

      <fieldset>
        <legend>Séances par semaine</legend>
        <Chips
          name="Séances"
          options={SESSIONS.map((n) => ({ value: String(n), label: String(n) }))}
          value={String(v.sessionsPerWeek)}
          onChange={(x) => set("sessionsPerWeek", Number(x))}
        />
      </fieldset>

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <button className="g-btn block xl" type="submit" disabled={pending}>
        <span className="g-key">A</span>
        {pending ? "Création…" : "Entrer dans le monde"}
      </button>
    </form>
    </div>
  );
}
