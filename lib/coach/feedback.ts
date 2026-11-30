import type { SupabaseClient } from "@supabase/supabase-js";
import { alternativesFor, safeFor, type ProgramItem, type ProgramSession } from "@/lib/training/generate";

/**
 * Retour après séance, repris de l'app iPhone (PostWorkoutFeedbackModal, buildProgramAdaptation,
 * adaptiveWorkoutEngine) : 5 ressentis, douleurs éventuelles, puis adaptation des séances suivantes.
 * Enregistré dans workout_feedbacks, la même table que l'app iPhone.
 */

export type Rating = "really_too_easy" | "too_easy" | "well_dosed" | "a_bit_hard" | "really_too_hard";
export type PainArea = "shoulders" | "wrists" | "elbows" | "back" | "knees" | "hips" | "ankles" | "neck" | "cardio" | "other";

export const RATINGS: { value: Rating; label: string; micro: string }[] = [
  { value: "really_too_easy", label: "Vraiment trop facile", micro: "On augmente clairement le défi." },
  { value: "too_easy", label: "Trop facile", micro: "On densifie un peu la prochaine." },
  { value: "well_dosed", label: "Bien dosé", micro: "Parfait, on continue." },
  { value: "a_bit_hard", label: "Un peu dur", micro: "On ajuste pour garder des répétitions propres." },
  { value: "really_too_hard", label: "Vraiment trop difficile", micro: "On allège et on protège ta récupération." },
];

export const PAIN_AREAS: { value: PainArea; label: string }[] = [
  { value: "shoulders", label: "Épaules" },
  { value: "wrists", label: "Poignets" },
  { value: "elbows", label: "Coudes" },
  { value: "back", label: "Dos" },
  { value: "knees", label: "Genoux" },
  { value: "hips", label: "Hanches" },
  { value: "ankles", label: "Chevilles" },
  { value: "neck", label: "Nuque" },
  { value: "cardio", label: "Souffle" },
  { value: "other", label: "Autre" },
];

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Mêmes barèmes que l'app iPhone (capacité 0 à 100, 50 par défaut). */
export function adaptationFor(rating: Rating, painAreas: PainArea[], capability = 50) {
  const c = clamp(capability / 100, 0, 1);
  const pain = painAreas.length > 0;
  let repFactor = { really_too_easy: 1.15 + c * 0.05, too_easy: 1.05 + c * 0.05, well_dosed: 1, a_bit_hard: 0.9, really_too_hard: 0.7 + c * 0.1 }[rating];
  let restDelta = { really_too_easy: -12, too_easy: -6, well_dosed: 0, a_bit_hard: 12, really_too_hard: 25 }[rating];
  let intensityDelta = { really_too_easy: 2, too_easy: 1, well_dosed: 0, a_bit_hard: -1, really_too_hard: -2 }[rating];
  const bullets: string[] = [];
  let message: string;
  if (pain) {
    intensityDelta = Math.min(intensityDelta, 0);
    repFactor = clamp(repFactor * 0.95, 0.8, 1.2);
    restDelta = clamp(restDelta + 10, -15, 35);
    message = "Douleur signalée : je baisse l'intensité et j'écarte les exercices à risque.";
    bullets.push("Zones sensibles prises en compte.", "Variantes plus accessibles à la place des exercices à risque.", "Récupération allongée pour rester sans douleur.");
  } else {
    message = {
      really_too_easy: "Trop facile : la prochaine séance monte d'un cran.",
      too_easy: "On densifie un peu la suite de ta semaine.",
      well_dosed: "Bien dosé : on garde le cap et on progresse au même rythme.",
      a_bit_hard: "Un peu dur : on garde la qualité des répétitions avant le volume.",
      really_too_hard: "Trop difficile : on allège la suite pour protéger ta récupération.",
    }[rating];
    if (repFactor !== 1) bullets.push(`Répétitions ${repFactor > 1 ? "+" : ""}${Math.round((repFactor - 1) * 100)} %.`);
    if (restDelta !== 0) bullets.push(`Repos ${restDelta > 0 ? "+" : ""}${restDelta} s entre les séries.`);
    if (Math.abs(intensityDelta) === 2) bullets.push(intensityDelta > 0 ? "Une série de plus sur les exercices principaux." : "Une série de moins sur chaque exercice.");
    if (!bullets.length) bullets.push("Programme inchangé : continue comme ça.");
  }
  return { rating, pain, repFactor: Number(repFactor.toFixed(2)), restDelta, intensityDelta, message, bullets };
}

export type Adaptation = ReturnType<typeof adaptationFor>;

function scaleToken(t: string, f: number) {
  const range = t.match(/^(\d+)\s*-\s*(\d+)/);
  if (range) {
    const lo = Math.max(1, Math.round(Number(range[1]) * f));
    return `${lo}-${Math.max(lo, Math.round(Number(range[2]) * f))}`;
  }
  const n = t.match(/^(\d+)$/);
  if (n) return String(Math.max(1, Math.round(Number(n[1]) * f)));
  const sec = t.match(/^(\d+)s$/);
  if (sec) return `${Math.max(5, Math.round((Number(sec[1]) * f) / 5) * 5)}s`;
  return t;
}
const scaleReps = (reps: string, f: number) => (f === 1 ? reps : reps.split("/").map((p) => scaleToken(p.trim(), f)).join(" / "));

/** Applique l'adaptation aux séances du programme autres que celle qui vient d'être faite. */
export function adaptSessions(
  sessions: ProgramSession[],
  doneSessionId: string,
  a: Adaptation,
  painAreas: PainArea[],
  equipment: string[],
  level: string | null,
) {
  let replaced = 0;
  const adaptItem = (it: ProgramItem, i: number): ProgramItem | null => {
    let item = it;
    if (painAreas.length && !safeFor(it.exerciseId, painAreas)) {
      const alt = alternativesFor(it, equipment, level).find((e) => safeFor(e.id, painAreas));
      if (!alt) return null;
      replaced += 1;
      item = { ...it, exerciseId: alt.id, name: alt.name, notes: "Variante plus douce suite à ta douleur" };
    }
    const sets =
      a.intensityDelta === 2 && i < 2 ? item.sets + 1 : a.intensityDelta === -2 ? Math.max(2, item.sets - 1) : item.sets;
    return {
      ...item,
      sets: clamp(sets, 1, 6),
      reps: item.reps === "max" ? item.reps : scaleReps(item.reps, a.repFactor),
      restSeconds: clamp(item.restSeconds + a.restDelta, 20, 240),
    };
  };
  const out = sessions.map((s) =>
    s.sessionId === doneSessionId
      ? s
      : { ...s, mainBlock: s.mainBlock.map(adaptItem).filter((x): x is ProgramItem => Boolean(x)) },
  );
  return { sessions: out, replaced };
}

const legacy = (r: Rating) => (r === "really_too_easy" || r === "too_easy" ? "too_easy" : r === "well_dosed" ? "well_dosed" : "very_hard");
const scalars = (r: Rating) =>
  ({
    really_too_easy: { perceived_difficulty: 1, fatigue_after: 2 },
    too_easy: { perceived_difficulty: 2, fatigue_after: 4 },
    well_dosed: { perceived_difficulty: 3, fatigue_after: 6 },
    a_bit_hard: { perceived_difficulty: 4, fatigue_after: 8 },
    really_too_hard: { perceived_difficulty: 5, fatigue_after: 10 },
  })[r];

/** Enregistre le ressenti et adapte la suite du programme. */
export async function submitFeedback(
  supabase: SupabaseClient,
  input: {
    userId: string;
    programId: string | null;
    sessionId: string;
    rating: Rating;
    painAreas: PainArea[];
    completedPct: number;
    durationSeconds: number;
    equipment: string[];
    level: string | null;
  },
) {
  const a = adaptationFor(input.rating, input.painAreas);
  let replaced = 0;
  if (input.programId) {
    const { data } = await supabase.from("ai_weekly_programs").select("program_json").eq("id", input.programId).maybeSingle();
    const raw = (data?.program_json ?? null) as { sessions?: ProgramSession[]; adaptations?: unknown[] } | null;
    if (raw && Array.isArray(raw.sessions)) {
      const r = adaptSessions(raw.sessions, input.sessionId, a, input.painAreas, input.equipment, input.level);
      replaced = r.replaced;
      const adaptations = [
        ...(Array.isArray(raw.adaptations) ? raw.adaptations : []),
        { at: new Date().toISOString(), after: input.sessionId, rating: input.rating, pain: input.painAreas, repFactor: a.repFactor, restDelta: a.restDelta, intensityDelta: a.intensityDelta },
      ].slice(-20);
      await supabase.from("ai_weekly_programs").update({ program_json: { ...raw, sessions: r.sessions, adaptations } }).eq("id", input.programId);
    }
  }
  if (replaced) a.bullets.push(`${replaced} exercice${replaced > 1 ? "s" : ""} remplacé${replaced > 1 ? "s" : ""} par une variante plus douce.`);
  const { error } = await supabase.from("workout_feedbacks").insert({
    user_id: input.userId,
    workout_id: `${input.programId ?? "libre"}:${input.sessionId}`,
    legacy_feedback: legacy(input.rating),
    effort_rating: input.rating,
    ...scalars(input.rating),
    pain_severity: input.painAreas.length ? "medium" : null,
    pain_areas: input.painAreas,
    completed_percentage: clamp(Math.round(input.completedPct), 0, 100),
    duration_seconds: Math.max(0, Math.round(input.durationSeconds)),
    adaptation_summary: { repFactor: a.repFactor, restDelta: a.restDelta, bullets: a.bullets, app: "web" },
    coach_message: a.message,
    intensity_delta: a.intensityDelta,
    replaced_exercises: replaced ? { count: replaced } : null,
  });
  return { ok: !error, adaptation: a };
}
