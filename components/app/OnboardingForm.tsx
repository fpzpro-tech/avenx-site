"use client";

import { trackEvent } from "@/lib/analytics/consent";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AthleteBody } from "@/components/game/AthleteBody";
import { RANKS } from "@/lib/game/levels";
import { createClient } from "@/lib/supabase/client";
import { MAX_GOALS, PREFS_KEY, cleanGoals, cleanPlaces, locationFromPlaces, type Place } from "@/lib/coach/prefs";

type Values = {
  username: string;
  /** Lieux d'entraînement, autant que voulu. */
  places: Place[];
  /** Objectifs, 3 au maximum, le principal en premier. */
  goals: string[];
  level: string;
  sessionsPerWeek: number;
  gender: "male" | "female" | "";
  age: string;
};

const GENDERS = [
  { value: "male", label: "Homme" },
  { value: "female", label: "Femme" },
];

const LOCATIONS: { value: Place; label: string }[] = [
  { value: "gym", label: "Salle de sport" },
  { value: "street_workout", label: "Spot de street workout" },
  { value: "home", label: "À la maison" },
];

const GOALS = [
  { value: "muscle_gain", label: "Prise de muscle" },
  { value: "strength", label: "Force" },
  { value: "fat_loss", label: "Perte de gras" },
  { value: "fitness", label: "Remise en forme" },
  { value: "endurance", label: "Endurance" },
  { value: "calisthenics_skills", label: "Calisthénie" },
  { value: "mobility", label: "Mobilité" },
];

const LEVELS = [
  { value: "beginner", label: "Débutant" },
  { value: "intermediate", label: "Intermédiaire" },
  { value: "advanced", label: "Confirmé" },
];

const SESSIONS = [2, 3, 4, 5, 6];

/** Choix multiples : l'ordre des clics est gardé (le premier objectif est le principal). */
function MultiChips<T extends string>({
  name,
  options,
  value,
  onChange,
  max,
}: {
  name: string;
  options: { value: T; label: string }[];
  value: T[];
  onChange: (v: T[]) => void;
  max?: number;
}) {
  const full = max !== undefined && value.length >= max;
  return (
    <div className="options" role="group" aria-label={name}>
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            type="button"
            role="checkbox"
            aria-checked={on}
            aria-disabled={!on && full}
            key={o.value}
            className={on ? "on" : ""}
            style={!on && full ? { opacity: 0.45 } : undefined}
            onClick={() => {
              if (on) {
                if (value.length > 1) onChange(value.filter((x) => x !== o.value));
              } else if (!full) onChange([...value, o.value]);
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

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
  // Le sexe se choisit une seule fois : déjà enregistré, il ne se change plus ici.
  const lockedGender = initial.gender !== "";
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
    const age = v.age.trim() ? parseInt(v.age, 10) : null;
    if (age !== null && !(age >= 13 && age <= 99)) {
      setError("Âge : entre 13 et 99 ans, ou laisse vide.");
      return;
    }
    if (!v.gender) {
      setError("Dis-nous si ton personnage est un homme ou une femme.");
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

    const goals = cleanGoals(v.goals);
    const places = cleanPlaces(v.places);
    // Listes complètes dans le compte ; user_profile garde l'objectif principal et le lieu (partagés avec l'iPhone).
    await supabase.auth.updateUser({ data: { [PREFS_KEY]: { goals, places } } });
    const prof = await supabase.from("user_profile").upsert(
      {
        user_id: user.id,
        training_location: locationFromPlaces(places),
        goal: goals[0] ?? "muscle_gain",
        level: v.level,
        sessions_per_week: v.sessionsPerWeek,
        gender: v.gender,
        age,
      },
      { onConflict: "user_id" },
    );
    if (prof.error) {
      setPending(false);
      setError("Impossible d'enregistrer ton profil. Réessaie.");
      return;
    }

    if (!initial.username) trackEvent("profil_cree", { lieu: places.join("+"), objectif: goals.join("+"), niveau: v.level });
    const spotOnly = places.includes("street_workout") && !places.includes("gym");
    document.cookie = `avenx_world=${spotOnly ? "spot" : "salle"}; path=/; max-age=31536000; samesite=lax`;
    router.replace("/app");
    router.refresh();
  }

  return (
    <div className="create">
      <div className="g-panel create-stage">
        <span className="g-tag" style={{ ["--rank" as string]: RANKS[0].color }}>
          Niv. 1 · Rookie
        </span>
        <AthleteBody rank={RANKS[0]} level={1} gender={v.gender || null} crop="buste" />
      </div>
    <form className="g-panel form" onSubmit={onSubmit}>
      <p className="g-kicker gold">Étape 1 sur 1</p>
      <h1>Crée ton personnage</h1>
      <p className="g-muted">Quelques réponses et tu entres dans le monde. Tu pourras tout changer plus tard.</p>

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

      {!lockedGender && (
        <fieldset>
          <legend>Tu es</legend>
          <Chips name="Homme ou femme" options={GENDERS} value={v.gender} onChange={(x) => set("gender", x as Values["gender"])} />
        </fieldset>
      )}

      <label>
        <span>
          Ton âge <small className="g-muted">(facultatif)</small>
        </span>
        <input
          inputMode="numeric"
          value={v.age}
          onChange={(e) => set("age", e.target.value.replace(/\D/g, "").slice(0, 2))}
          placeholder="ex. 24"
          aria-label="Ton âge, facultatif"
        />
      </label>

      <fieldset>
        <legend>
          Où tu t&apos;entraînes <small className="g-muted">(plusieurs choix possibles)</small>
        </legend>
        <MultiChips name="Lieux" options={LOCATIONS} value={v.places} onChange={(x) => set("places", x)} />
      </fieldset>

      <fieldset>
        <legend>
          Tes objectifs <small className="g-muted">({MAX_GOALS} max, le premier est le principal)</small>
        </legend>
        <MultiChips name="Objectifs" options={GOALS} value={v.goals} onChange={(x) => set("goals", x)} max={MAX_GOALS} />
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
