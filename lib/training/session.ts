import { EXERCISE_BY_ID, EXERCISES } from "./exercises";
import type { ProgramItem, ProgramSession } from "./generate";
import { linksOf } from "./superset";

/** Tempo par défaut : descente contrôlée sur les gros mouvements, plus fluide en isolation. */
export function tempoOf(it: ProgramItem): string | null {
  if (it.tempo) return it.tempo === "libre" ? null : it.tempo;
  const ex = EXERCISE_BY_ID.get(it.exerciseId);
  if (!ex || ex.hold || /s$|min/.test(it.reps)) return null;
  return ex.heavy ? "3-1-1" : "2-1-2";
}

export function tempoHelp(t: string) {
  const [down, pause, up] = t.split("-");
  return `${down} s en descente, ${pause === "0" ? "sans pause" : `${pause} s de pause`}, ${up} s en montée`;
}

export const TEMPOS = ["libre", "2-0-2", "2-1-2", "3-0-1", "3-1-1", "4-0-1", "4-1-1"] as const;
export const RESTS = [30, 45, 60, 75, 90, 120, 150, 180, 240] as const;

const secondsOf = (reps: string) => {
  const m = /(\d+)\s*min/.exec(reps);
  if (m) return Number(m[1]) * 60;
  const s = /(\d+)\s*s/.exec(reps);
  if (s) return Number(s[1]);
  return null;
};

/** Durée d'une série : temps sous tension (tempo × reps) ou ~3 s par répétition. */
function setSeconds(it: ProgramItem) {
  const fixed = secondsOf(it.reps);
  if (fixed !== null) return fixed;
  const reps = parseInt(it.reps, 10) || 10;
  const t = tempoOf(it);
  const per = t ? t.split("-").reduce((a, b) => a + (Number(b) || 0), 0) : 3;
  return Math.round(reps * per + 15); // + installation
}

/** Durée estimée de la séance, en minutes (échauffement, séries, repos, retour au calme). */
export function estimateMinutes(s: Pick<ProgramSession, "warmup" | "mainBlock" | "cooldown">) {
  // Dans un superset, on enchaîne sans repos (≈ 10 s pour changer de poste) ; le repos vient après le tour.
  const chain = linksOf(s.mainBlock);
  const block = (items: ProgramItem[], withRest: boolean) =>
    items.reduce(
      (sum, it, i) =>
        sum + it.sets * setSeconds(it) + (withRest ? it.sets * (chain[i] ? 10 : it.restSeconds) : 0),
      0,
    );
  const total = block(s.warmup, false) + block(s.mainBlock, true) + block(s.cooldown, false) + s.mainBlock.length * 30;
  return Math.max(10, Math.round(total / 60 / 5) * 5);
}

// ---------- Séances perso ----------

export type CustomItem = {
  id: string;
  name: string;
  sets: number;
  reps: string;
  kg: number | null;
  rest: number;
  tempo: string;
  /** Superset : exercices consécutifs de même étiquette enchaînés sans repos (voir lib/training/superset.ts). */
  superset?: string;
};
/** days : jours prévus, 0 = lundi … 6 = dimanche (facultatif). */
export type CustomSession = { id: string; name: string; items: CustomItem[]; updatedAt: string; days?: number[] };

export const DAY_NAMES = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"] as const;
export const DAY_SHORT = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"] as const;

/** « le mardi », « le lundi et le jeudi », « lun, mer, ven »… ou null si aucun jour choisi. */
export function daysLabel(days: number[] | undefined) {
  const d = [...new Set(days ?? [])].filter((x) => x >= 0 && x <= 6).sort();
  if (!d.length) return null;
  if (d.length === 7) return "tous les jours";
  if (d.length <= 2) return d.map((x) => `le ${DAY_NAMES[x].toLowerCase()}`).join(" et ");
  return d.map((x) => DAY_SHORT[x].toLowerCase()).join(", ");
}

export const CUSTOM_KEY = "avenx_custom_sessions";
export const MAX_CUSTOM = 8;

export function parseCustom(v: unknown): CustomSession[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is CustomSession => !!x && typeof x === "object" && typeof (x as CustomSession).id === "string" && Array.isArray((x as CustomSession).items))
    .slice(0, MAX_CUSTOM)
    .map((c) => ({ ...c, days: Array.isArray(c.days) ? c.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [] }));
}

export function customToSession(c: CustomSession): ProgramSession {
  return {
    sessionId: `perso-${c.id}`,
    dayLabel: "Séance perso",
    focus: c.name || "Ma séance",
    warmup: [],
    mainBlock: c.items.map((it) => ({
      exerciseId: it.id,
      name: it.name,
      slot: EXERCISE_BY_ID.get(it.id)?.slot,
      sets: Math.max(1, Math.min(10, it.sets)),
      reps: it.reps || "10",
      restSeconds: it.rest,
      tempo: it.tempo,
      kg: it.kg,
      ...(it.superset ? { superset: it.superset } : {}),
    })),
    cooldown: [],
    coachMessage: "",
    estimatedMinutes: 0,
    figureBlock: null,
  };
}

export const LIBRARY = EXERCISES.map((e) => ({ id: e.id, name: e.name, slot: e.slot, heavy: Boolean(e.heavy), hold: Boolean(e.hold) }));

export function defaultsFor(id: string): Omit<CustomItem, "id" | "name"> {
  const ex = EXERCISE_BY_ID.get(id);
  if (ex?.hold) return { sets: 3, reps: "30s", kg: null, rest: 45, tempo: "libre" };
  if (ex?.heavy) return { sets: 4, reps: "8", kg: null, rest: 120, tempo: "3-1-1" };
  return { sets: 3, reps: "12", kg: null, rest: 75, tempo: "2-1-2" };
}

export const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "exercice";
