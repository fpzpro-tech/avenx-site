"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  BASIC_EQUIPMENT,
  EXPERIENCES,
  FIGURES,
  GENDERS,
  GOALS,
  INTENSITIES,
  LEVELS,
  LIMITATIONS,
  MAX_GOALS,
  PLACES,
  RECOVERIES,
  STYLES,
  assess,
  toPrefs,
  toProfileRow,
  type AssessmentValues,
  type Goal,
  type Limitation,
} from "@/lib/coach/assessment";
import { PREFS_KEY, gearFor, type Place } from "@/lib/coach/prefs";
import { EXERCISE_BY_ID } from "@/lib/training/exercises";
import { generateProgram } from "@/lib/training/generate";
import { HEALTH_KEY, NOTE_MAX, cleanNote, mergeAnalysis, type HealthAnalysis } from "@/lib/coach/health";
import { createClient } from "@/lib/supabase/client";

type Props = {
  userId: string;
  initial: AssessmentValues;
  /** Appareils de salle cochés dans l'arsenal (hors matériel de base). */
  arsenalCount: number;
  completedSessions: number;
  lastWeek: number;
  /** Dernière analyse de la gêne libre (métadonnées du compte). */
  initialHealth?: HealthAnalysis | null;
};

const STEPS = ["Objectif", "Niveau", "Infos", "Fréquence", "Durée", "Lieu", "Matériel", "Santé", "Capacités", "Style", "Résumé"] as const;
const BASIC_IDS = new Set(BASIC_EQUIPMENT.map((e) => e.value));
const label = <T,>(list: readonly { value: T; label: string }[], v: T) => list.find((o) => o.value === v)?.label ?? "Non défini";
const labels = <T,>(list: readonly { value: T; label: string }[], vs: readonly T[]) => vs.map((v) => label(list, v)).join(", ") || "Non défini";

function Choice<T extends string | number>({
  options,
  value,
  onPick,
  two,
}: {
  options: readonly { value: T; label: string; hint?: string }[];
  value: T | T[];
  onPick: (v: T) => void;
  two?: boolean;
}) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <div className={`bilan-list${two ? " two" : ""}`} role={Array.isArray(value) ? "group" : "radiogroup"}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role={Array.isArray(value) ? "checkbox" : "radio"}
          aria-checked={on(o.value)}
          className={`bilan-opt${on(o.value) ? " on" : ""}`}
          onClick={() => onPick(o.value)}
        >
          <span>
            {o.label}
            {o.hint && <small>{o.hint}</small>}
          </span>
        </button>
      ))}
    </div>
  );
}

function Field({ label: l, value, onChange, unit }: { label: string; value: string; onChange: (v: string) => void; unit?: string }) {
  return (
    <label>
      {l}
      <input
        inputMode="numeric"
        value={value}
        placeholder={unit ?? "0"}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, "").slice(0, 4))}
      />
    </label>
  );
}

export function CoachAssessment({ userId, initial, arsenalCount, completedSessions, lastWeek, initialHealth = null }: Props) {
  const router = useRouter();
  const [v, setV] = useState<AssessmentValues>(initial);
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<"form" | "loading" | "result">("form");
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<AssessmentValues>) => setV((p) => ({ ...p, ...patch }));
  const result = useMemo(() => assess(v, completedSessions), [v, completedSessions]);
  // Gêne décrite librement (« Autre ») : analysée par le coach avant le résultat.
  const note = v.limitations.includes("other") ? cleanNote(v.limitationNote) : "";
  const [health, setHealth] = useState<HealthAnalysis | null>(initialHealth);
  const [analyzing, setAnalyzing] = useState(false);
  const healthNow = note && health?.note === note ? health : null;

  async function analyzeNote() {
    // Une analyse faite par les seules règles (IA indisponible) est refaite : l'IA peut répondre cette fois.
    if (!note || (health?.note === note && health.source === "ai")) return;
    setAnalyzing(true);
    try {
      const res = await fetch("/api/coach/gene", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note }),
      });
      setHealth(res.ok ? ((await res.json()) as HealthAnalysis) : mergeAnalysis(note, null));
    } catch {
      // Hors ligne : les règles fixes s'appliquent quand même.
      setHealth(mergeAnalysis(note, null));
    }
    setAnalyzing(false);
  }

  useEffect(() => {
    if (phase !== "loading") return;
    if (tick >= 4 && !analyzing) {
      const t = setTimeout(() => setPhase("result"), 350);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setTick((n) => n + 1), 550);
    return () => clearTimeout(t);
  }, [phase, tick, analyzing]);

  const gymWorld = v.places.includes("gym");
  const skills = v.goals.includes("calisthenics_skills");

  /** Objectifs : 3 au maximum, dans l'ordre où ils sont choisis (le premier est le principal). */
  function toggleGoal(id: Goal) {
    const has = v.goals.includes(id);
    if (has && v.goals.length === 1) return;
    if (!has && v.goals.length >= MAX_GOALS) return;
    const goals = has ? v.goals.filter((g) => g !== id) : [...v.goals, id];
    set({ goals, targetSkillId: goals.includes("calisthenics_skills") ? v.targetSkillId : null });
  }

  /** Lieux : autant que voulu, au moins un. */
  function togglePlace(id: Place) {
    const has = v.places.includes(id);
    if (has && v.places.length === 1) return;
    set({ places: has ? v.places.filter((p) => p !== id) : [...v.places, id] });
  }

  function toggleEquipment(id: string) {
    const has = v.equipment.includes(id);
    if (id === "floor_only") return set({ equipment: has ? v.equipment.filter((e) => e !== id) : [...v.equipment.filter((e) => !BASIC_IDS.has(e)), "floor_only"] });
    const rest = v.equipment.filter((e) => e !== "floor_only" && e !== id);
    set({ equipment: has ? rest : [...rest, id] });
  }

  function toggleLimitation(id: Limitation) {
    const has = v.limitations.includes(id);
    if (id === "none") return set({ limitations: ["none"] });
    const rest = v.limitations.filter((x) => x !== "none" && x !== id);
    set({ limitations: has ? (rest.length ? rest : ["none"]) : [...rest, id] });
  }

  async function finish() {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    // La gêne libre et son analyse restent dans le compte (jamais publiques), pour les semaines suivantes.
    // Tous les objectifs et lieux restent dans le compte ; user_profile garde le principal (partagé avec l'iPhone).
    await supabase.auth.updateUser({ data: { [HEALTH_KEY]: healthNow ?? null, [PREFS_KEY]: toPrefs(v) } });
    const { error: e1 } = await supabase.from("user_profile").upsert(toProfileRow(userId, v), { onConflict: "user_id" });
    if (e1) {
      setBusy(false);
      setError("Ton bilan n'a pas pu être enregistré. Réessaie.");
      return;
    }
    const week = lastWeek + 1;
    const program = generateProgram({
      goal: v.goals[0] ?? null,
      goals: v.goals,
      level: v.level,
      sessionsPerWeek: v.sessionsPerWeek,
      equipment: gearFor(v.equipment, v.places),
      weekNumber: week,
      coach: {
        realLevel: result.realLevel,
        score: result.score,
        frequency: result.frequency,
        intensity: result.intensity,
        minutes: result.minutes,
        limitations: [...new Set([...result.limitations, ...(healthNow?.zones ?? [])])],
        message: result.coachMessage,
        exclude: healthNow?.exclude ?? [],
        medical: healthNow?.medical ?? false,
        advice: healthNow?.advice,
      },
    });
    const { error: e2 } = await supabase
      .from("ai_weekly_programs")
      .insert({ user_id: userId, week_number: week, program_json: program, generated_at: program.generatedAt });
    if (e2) {
      setBusy(false);
      setError("Le programme n'a pas pu être créé. Réessaie.");
      return;
    }
    router.replace("/app/training");
    router.refresh();
  }

  if (phase === "loading") {
    const lines = ["Lecture de tes capacités", "Calcul de ton niveau réel", note ? "Analyse de ta gêne" : "Prise en compte de ta récupération", "Calibrage de la semaine"];
    return (
      <section className="g-panel bilan-load rise" aria-live="polite">
        <div className="bilan-spin" aria-hidden="true" />
        <p className="g-kicker gold">Analyse du coach</p>
        <ul>
          {lines.map((l, i) => (
            <li key={l} className={i < tick ? "on" : ""}>
              {l}
            </li>
          ))}
        </ul>
        <button type="button" className="g-link" style={{ background: "none", border: 0, cursor: "pointer" }} onClick={() => setPhase("result")}>
          Passer
        </button>
      </section>
    );
  }

  if (phase === "result") {
    const r = result;
    return (
      <div className="bilan rise">
        <section className="g-panel pad g-bracket">
          <p className="g-kicker gold">Ton coach AVENX est prêt</p>
          <div className="bilan-score" style={{ marginTop: 14 }}>
            <div className="bilan-ring" style={{ ["--p" as string]: r.score }}>
              <b>{r.score}</b>
              <small>/ 100</small>
            </div>
            <div>
              <p className="g-mono g-muted">Indice de préparation</p>
              <p className="bilan-band">{r.band}</p>
              <p className="g-muted" style={{ fontSize: 13, marginTop: 6 }}>
                Calculé sur tes capacités réelles, ton historique, ta récupération et tes zones sensibles.
              </p>
            </div>
          </div>
          <div className="bilan-facts">
            <div>
              <span>Niveau réel</span>
              <b>{r.levelLabel}</b>
            </div>
            <div>
              <span>{v.goals.length > 1 ? "Objectifs" : "Objectif"}</span>
              <b>{r.goalLabel}</b>
            </div>
            <div>
              <span>Difficulté</span>
              <b>{r.difficultyLabel}</b>
            </div>
          </div>
        </section>

        {note && (
          <section className="g-panel pad">
            <p className="g-kicker gold">Ta gêne : « {note} »</p>
            {analyzing || !healthNow ? (
              <p className="bilan-note" aria-live="polite">Le coach analyse ta gêne…</p>
            ) : (
              <>
                <p style={{ fontSize: 14, lineHeight: 1.45, marginTop: 10 }}>{healthNow.summary}</p>
                {healthNow.exclude.length > 0 && (
                  <div className="bilan-out" aria-label="Exercices retirés du programme">
                    {healthNow.exclude.map((id) => (
                      <span key={id}>{EXERCISE_BY_ID.get(id)?.name ?? id}</span>
                    ))}
                  </div>
                )}
                <p className="bilan-med" style={{ marginTop: 12 }}>
                  <b>{healthNow.medical ? "Avis médical conseillé" : "Conseil du coach"}</b>
                  {healthNow.advice}
                </p>
                <p className="bilan-note">Le coach AVENX n&apos;est pas un avis médical.</p>
              </>
            )}
          </section>
        )}

        <section className="g-panel pad">
          <p className="g-kicker">Ce que le coach a retenu</p>
          <ul className="bilan-points">
            {r.insights.map((t) => (
              <li key={t}>{t}</li>
            ))}
            {r.reasons.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>

        <section className="g-panel pad">
          <p className="g-kicker">Dans 30 jours</p>
          <div className="bilan-proj">
            {r.projection.map((p) => (
              <div key={p.title}>
                <b>{p.title}</b>
                <span>{p.detail}</span>
              </div>
            ))}
          </div>
        </section>

        {skills && (
          <Link href="/app/training/figures" className="g-panel pad fig-cta">
            <span>
              <span className="g-kicker gold">Ta figure</span>
              <b>Voir les étapes et ta progression</b>
            </span>
            <span aria-hidden>›</span>
          </Link>
        )}

        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        <div className="bilan-nav">
          <button type="button" className="g-btn ghost" onClick={() => { setPhase("form"); setStep(STEPS.length - 1); }}>
            Modifier
          </button>
          <button type="button" className="g-btn gold" onClick={finish} disabled={busy || analyzing || (!!note && !healthNow)}>
            {busy ? "Création…" : "Créer mon programme"}
          </button>
        </div>
      </div>
    );
  }

  const figure = FIGURES.find((f) => f.id === v.targetSkillId);
  const body = (() => {
    switch (STEPS[step]) {
      case "Objectif":
        return (
          <>
            <h2 className="bilan-q">Quels sont tes objectifs ?</h2>
            <p className="bilan-note" aria-live="polite">
              Jusqu&apos;à {MAX_GOALS}. Le premier choisi est ton objectif principal
              {v.goals.length >= MAX_GOALS ? ` : retire-en un pour en choisir un autre.` : "."}
            </p>
            <Choice options={GOALS} value={v.goals} onPick={toggleGoal} />
            {skills && (
              <>
                <p className="bilan-sub">Quelle figure veux-tu maîtriser ?</p>
                <Choice
                  two
                  options={FIGURES.map((f) => ({ value: f.id as string, label: f.name, hint: `${f.difficulty} · ${f.weeks} sem.` }))}
                  value={v.targetSkillId ?? ""}
                  onPick={(id) => set({ targetSkillId: id })}
                />
              </>
            )}
          </>
        );
      case "Niveau":
        return (
          <>
            <h2 className="bilan-q">Quel est ton niveau actuel ?</h2>
            <Choice options={LEVELS} value={v.level} onPick={(level) => set({ level })} />
          </>
        );
      case "Infos":
        return (
          <>
            <h2 className="bilan-q">Tes infos physiques</h2>
            <div className="bilan-fields">
              <Field label="Âge" value={v.age} onChange={(age) => set({ age })} unit="ans" />
              <Field label="Taille" value={v.heightCm} onChange={(heightCm) => set({ heightCm })} unit="cm" />
              <Field label="Poids" value={v.weightKg} onChange={(weightKg) => set({ weightKg })} unit="kg" />
            </div>
            <p className="bilan-sub">Sexe</p>
            <Choice two options={GENDERS} value={v.gender} onPick={(gender) => set({ gender })} />
            <p className="bilan-note">Ces infos ne sont jamais publiques. Elles servent seulement à doser le programme.</p>
          </>
        );
      case "Fréquence":
        return (
          <>
            <h2 className="bilan-q">Combien de jours par semaine veux-tu t&apos;entraîner ?</h2>
            <Choice
              two
              options={([2, 3, 4, 5, 6, 7] as const).map((n) => ({ value: n, label: `${n} jours` }))}
              value={v.sessionsPerWeek}
              onPick={(sessionsPerWeek) => set({ sessionsPerWeek })}
            />
          </>
        );
      case "Durée":
        return (
          <>
            <h2 className="bilan-q">Combien de temps as-tu par séance ?</h2>
            <Choice
              two
              options={([20, 30, 45, 60, 75] as const).map((n) => ({ value: n, label: `${n} min` }))}
              value={v.preferredSessionMinutes}
              onPick={(preferredSessionMinutes) => set({ preferredSessionMinutes })}
            />
          </>
        );
      case "Lieu":
        return (
          <>
            <h2 className="bilan-q">Où t&apos;entraînes-tu ?</h2>
            <p className="bilan-note">Coche tous tes lieux : le coach compose tes séances avec le matériel de chacun.</p>
            <Choice options={PLACES} value={v.places} onPick={togglePlace} />
          </>
        );
      case "Matériel":
        return (
          <>
            <h2 className="bilan-q">Quel matériel as-tu ?</h2>
            {gymWorld && (
              <p className="bilan-note">
                {arsenalCount
                  ? `Les ${arsenalCount} appareils de ton arsenal de salle sont pris en compte.`
                  : "Pour la salle, coche aussi tes machines dans l'arsenal après le bilan."}{" "}
                <Link href="/app/training/arsenal" className="g-link">
                  Mon arsenal
                </Link>
              </p>
            )}
            <Choice two options={BASIC_EQUIPMENT} value={v.equipment} onPick={toggleEquipment} />
          </>
        );
      case "Santé":
        return (
          <>
            <h2 className="bilan-q">As-tu une gêne ou une douleur à prendre en compte ?</h2>
            <Choice two options={LIMITATIONS} value={v.limitations} onPick={toggleLimitation} />
            {v.limitations.includes("other") && (
              <label className="bilan-free">
                Précise ta gêne (facultatif)
                <textarea
                  value={v.limitationNote}
                  maxLength={NOTE_MAX}
                  placeholder="Ex. : défibrillateur implanté sous la peau, pas de pompes ni de développé couché"
                  onChange={(e) => set({ limitationNote: e.target.value })}
                />
                <small>
                  {v.limitationNote.length} / {NOTE_MAX}
                </small>
              </label>
            )}
            <p className="bilan-note">
              Les exercices qui sollicitent ces zones sont écartés du programme.
              {v.limitations.includes("other") &&
                " Ce que tu écris reste privé : le coach IA s'en sert seulement pour retirer les exercices à risque. Il ne remplace pas l'avis de ton médecin."}
            </p>
          </>
        );
      case "Capacités":
        return (
          <>
            <h2 className="bilan-q">Pour adapter ton niveau, indique ce que tu peux faire aujourd&apos;hui.</h2>
            <div className="bilan-fields">
              <Field label="Pompes max" value={v.pushupsMax} onChange={(pushupsMax) => set({ pushupsMax })} />
              <Field label="Tractions max" value={v.pullupsMax} onChange={(pullupsMax) => set({ pullupsMax })} />
              <Field label="Dips max" value={v.dipsMax} onChange={(dipsMax) => set({ dipsMax })} />
              <Field label="Gainage" value={v.plankSeconds} onChange={(plankSeconds) => set({ plankSeconds })} unit="sec" />
            </div>
            <p className="bilan-sub">Historique sportif</p>
            <Choice two options={EXPERIENCES} value={v.trainingExperience} onPick={(trainingExperience) => set({ trainingExperience })} />
          </>
        );
      case "Style":
        return (
          <>
            <h2 className="bilan-q">Comment veux-tu t&apos;entraîner ?</h2>
            <Choice two options={STYLES} value={v.workoutStyle} onPick={(workoutStyle) => set({ workoutStyle })} />
            <p className="bilan-sub">Intensité préférée</p>
            <Choice two options={INTENSITIES} value={v.intensityPreference} onPick={(intensityPreference) => set({ intensityPreference })} />
            <p className="bilan-sub">Ta récupération (sommeil, fatigue)</p>
            <Choice two options={RECOVERIES} value={v.recoveryLevel} onPick={(recoveryLevel) => set({ recoveryLevel })} />
          </>
        );
      default:
        return (
          <>
            <h2 className="bilan-q">Ton résumé</h2>
            <dl className="bilan-sum">
              <div>
                <dt>{v.goals.length > 1 ? "Objectifs" : "Objectif"}</dt>
                <dd>{labels(GOALS, v.goals)}{figure ? ` · ${figure.name}` : ""}</dd>
              </div>
              <div>
                <dt>Niveau</dt>
                <dd>{label(LEVELS, v.level)}</dd>
              </div>
              <div>
                <dt>Fréquence</dt>
                <dd>{v.sessionsPerWeek} jours par semaine</dd>
              </div>
              <div>
                <dt>Durée</dt>
                <dd>{v.preferredSessionMinutes} min</dd>
              </div>
              <div>
                <dt>{v.places.length > 1 ? "Lieux" : "Lieu"}</dt>
                <dd>{labels(PLACES, v.places)}</dd>
              </div>
              <div>
                <dt>Santé</dt>
                <dd>
                  {v.limitations.map((l) => label(LIMITATIONS, l)).join(", ")}
                  {note ? ` · ${note}` : ""}
                </dd>
              </div>
              <div>
                <dt>Capacités</dt>
                <dd>
                  {v.pushupsMax || 0} pompes · {v.pullupsMax || 0} tractions · {v.dipsMax || 0} dips
                </dd>
              </div>
            </dl>
          </>
        );
    }
  })();

  const last = step === STEPS.length - 1;
  return (
    <div className="bilan rise">
      <div className="bilan-steps" aria-hidden="true">
        {STEPS.map((s, i) => (
          <i key={s} className={i <= step ? "on" : ""} />
        ))}
      </div>
      <div className="bilan-head">
        <p className="g-kicker gold">{STEPS[step]}</p>
        <span className="g-mono g-muted">
          {step + 1} / {STEPS.length}
        </span>
      </div>
      <section className="g-panel pad">{body}</section>
      <div className="bilan-nav">
        {step > 0 ? (
          <button type="button" className="g-btn ghost" onClick={() => setStep((s) => s - 1)}>
            Retour
          </button>
        ) : (
          <Link href="/app/training" className="g-btn ghost">
            Annuler
          </Link>
        )}
        <button
          type="button"
          className={`g-btn${last ? " gold" : ""}`}
          disabled={STEPS[step] === "Objectif" && skills && !v.targetSkillId}
          onClick={() => {
            if (!last) {
              setStep((s) => s + 1);
              window.scrollTo({ top: 0 });
            } else {
              setTick(0);
              setPhase("loading");
              void analyzeNote();
            }
          }}
        >
          {last ? "Analyser mon profil" : "Continuer"}
        </button>
      </div>
    </div>
  );
}
