import { EXERCISES } from "@/lib/training/exercises";

/**
 * Gêne libre du bilan (choix « Autre ») : le texte de l'athlète devient des contre-indications.
 * Deux couches : des règles fixes (mots-clés, toujours appliquées) et l'analyse de l'IA, qui ne peut
 * qu'ajouter des exclusions. Le filtre final est fait par le code du générateur, jamais par l'IA.
 */

export const HEALTH_KEY = "avenx_health";
export const NOTE_MAX = 300;

/** Zones connues du générateur (mêmes clés que le choix multiple du bilan). */
export const ZONES = ["back", "shoulders", "knees", "wrists", "elbows", "hips", "ankles", "neck"] as const;
export type Zone = (typeof ZONES)[number];

export type HealthAnalysis = {
  /** Texte saisi par l'athlète. */
  note: string;
  /** Zones à protéger en plus de celles cochées. */
  zones: Zone[];
  /** Exercices du catalogue retirés du programme. */
  exclude: string[];
  /** Condition médicale sérieuse : intensité basse et avis médical conseillé. */
  medical: boolean;
  /** Ce que le coach a adapté, en une ou deux phrases. */
  summary: string;
  /** "ai" si l'IA a répondu, "rules" si seules les règles fixes ont joué. */
  source: "ai" | "rules";
  at: string;
};

const PRESS = ["barbell-bench-press", "dumbbell-bench-press", "incline-dumbbell-press", "machine-chest-press", "smith-incline-press", "push-ups", "diamond-pushups", "pike-pushups"];
const FLY = ["pec-deck-fly", "cable-crossover-fly", "dumbbell-fly"];
const DIPS = ["dips", "bench-dips", "machine-triceps-dips"];
const OVERHEAD = ["barbell-overhead-press", "dumbbell-shoulder-press", "machine-shoulder-press", "dumbbell-overhead-extension"];
const HEAVY_SPINE = ["barbell-back-squat", "romanian-deadlift", "barbell-row", "kettlebell-swing", "back-extension", "smith-squat", "hack-squat"];
const ABS_STRAIN = ["ab-wheel-rollout", "hanging-knee-raises", "cable-crunch", "machine-crunch", "hollow-body-hold"];

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

/** Règles fixes : appliquées même si l'IA ne répond pas, et toujours ajoutées à sa réponse. */
const RULES: { re: RegExp; zones?: Zone[]; exclude?: string[]; medical?: boolean; label: string }[] = [
  {
    // Défibrillateur ou pacemaker implanté (sous la clavicule) : pas de poussée lourde ni d'écart des bras.
    re: /defibril|pace ?maker|stimulateur|pile cardiaque|boitier|\bdai\b|\bicd\b/,
    exclude: [...PRESS, ...FLY, ...DIPS, ...OVERHEAD],
    medical: true,
    label: "appareil cardiaque implanté",
  },
  {
    re: /coeur|cardiaque|cardio ?vasc|arythmi|infarctus|angine de poitrine|insuffisance card|tachycard|valve|stent|pontage/,
    exclude: HEAVY_SPINE,
    medical: true,
    label: "problème cardiaque",
  },
  { re: /hypertension|tension (arterielle )?(trop )?(haute|elevee)|\bavc\b|anevrisme/, exclude: HEAVY_SPINE, medical: true, label: "tension ou circulation" },
  { re: /epilep|convulsion|malaise|perte de connaissance|vertige/, medical: true, label: "malaises" },
  { re: /enceinte|grossesse|post.?partum|accouch/, exclude: [...ABS_STRAIN, ...HEAVY_SPINE], medical: true, label: "grossesse" },
  { re: /hernie (discale|lombaire)|discale|sciatique|lombalgie|scoliose/, zones: ["back"], exclude: HEAVY_SPINE, medical: true, label: "dos" },
  { re: /hernie (inguinale|ombilicale|abdominale)|eventration/, exclude: [...ABS_STRAIN, ...HEAVY_SPINE], medical: true, label: "hernie" },
  { re: /opere|operation|chirurgi|prothese|ligament|croise|menisque|fractur|entorse/, medical: true, label: "blessure ou opération" },
  { re: /diabet|asthme|cancer|chimio|osteopor|insuffisance respi|bpco|greffe/, medical: true, label: "maladie suivie" },
  { re: /canal carpien|tendinite (du )?poignet/, zones: ["wrists"], label: "poignet" },
  { re: /coiffe|epaule/, zones: ["shoulders"], label: "épaule" },
  { re: /genou|rotule/, zones: ["knees"], label: "genou" },
  { re: /cervical|nuque|cou\b/, zones: ["neck"], label: "nuque" },
  { re: /coude|epicondyl/, zones: ["elbows"], label: "coude" },
  { re: /hanche/, zones: ["hips"], label: "hanche" },
  { re: /cheville|tendon d.?achille/, zones: ["ankles"], label: "cheville" },
];

const IDS = new Set(EXERCISES.map((e) => e.id));
const ZONE_SET = new Set<string>(ZONES);
const NAME = new Map(EXERCISES.map((e) => [e.id, e.name]));

export function cleanNote(raw: unknown) {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, NOTE_MAX) : "";
}

/** Lecture des règles fixes sur le texte saisi. */
export function ruleAnalysis(note: string) {
  const n = norm(note);
  const hits = RULES.filter((r) => r.re.test(n));
  return {
    zones: [...new Set(hits.flatMap((r) => r.zones ?? []))],
    exclude: [...new Set(hits.flatMap((r) => r.exclude ?? []))],
    medical: hits.some((r) => r.medical),
    labels: hits.map((r) => r.label),
  };
}

/** Fusion règles + IA : on garde l'union, l'IA ne peut jamais réautoriser un exercice. */
export function mergeAnalysis(
  note: string,
  ai: { zones?: unknown; exclude?: unknown; medical?: unknown; summary?: unknown } | null,
): HealthAnalysis {
  const rules = ruleAnalysis(note);
  const aiZones = Array.isArray(ai?.zones) ? ai!.zones.filter((z): z is Zone => typeof z === "string" && ZONE_SET.has(z)) : [];
  const aiExclude = Array.isArray(ai?.exclude) ? ai!.exclude.filter((x): x is string => typeof x === "string" && IDS.has(x)) : [];
  const medical = rules.medical || ai?.medical === true;
  const exclude = [...new Set([...rules.exclude, ...aiExclude])];
  const zones = [...new Set([...rules.zones, ...aiZones])];
  const aiSummary = typeof ai?.summary === "string" ? ai.summary.trim().slice(0, 400) : "";
  const fallback = exclude.length
    ? `J'ai retiré ${exclude.length} exercice${exclude.length > 1 ? "s" : ""} à risque pour ta situation, dont ${exclude
        .slice(0, 3)
        .map((id) => NAME.get(id)?.toLowerCase())
        .join(", ")}.`
    : zones.length
      ? "Les zones concernées sont protégées dans le programme."
      : "J'ai bien noté ta gêne. Si un exercice te fait mal, remplace-le ou dis-le au coach après ta séance.";
  return {
    note,
    zones,
    exclude,
    medical,
    summary: aiSummary || fallback,
    source: ai ? "ai" : "rules",
    at: new Date().toISOString(),
  };
}

/** Relit l'analyse rangée dans les métadonnées du compte. */
export function readHealth(raw: unknown): HealthAnalysis | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const note = cleanNote(r.note);
  if (!note) return null;
  const m = mergeAnalysis(note, { zones: r.zones, exclude: r.exclude, medical: r.medical, summary: r.summary });
  return { ...m, source: r.source === "ai" ? "ai" : "rules", at: typeof r.at === "string" ? r.at : m.at };
}

/** Catalogue envoyé à l'IA : identifiant et nom de chaque exercice possible. */
export const CATALOGUE = EXERCISES.map((e) => `${e.id} : ${e.name}`).join("\n");

export const MEDICAL_WARNING =
  "Ta situation demande un avis médical. Montre ce programme à ton médecin ou ton cardiologue avant de commencer, et arrête la séance au moindre symptôme inhabituel (douleur dans la poitrine, essoufflement anormal, palpitations, vertige). Le coach AVENX n'est pas un avis médical.";
