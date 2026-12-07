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
  /** Suivi médical conseillé : intensité basse et validation par un professionnel. */
  medical: boolean;
  /** Ce que le coach a adapté, en une ou deux phrases. */
  summary: string;
  /** Conseil propre à cette gêne (précautions, qui consulter). */
  advice: string;
  /** "ai" si l'IA a répondu, "rules" si seules les règles fixes ont joué. */
  source: "ai" | "rules";
  at: string;
};

const PUSHUPS = ["push-ups", "diamond-pushups", "pike-pushups"];
const PRESS = ["barbell-bench-press", "dumbbell-bench-press", "incline-dumbbell-press", "machine-chest-press", "smith-incline-press", ...PUSHUPS];
const FLY = ["pec-deck-fly", "cable-crossover-fly", "dumbbell-fly"];
const DIPS = ["dips", "bench-dips", "machine-triceps-dips"];
const OVERHEAD = ["barbell-overhead-press", "dumbbell-shoulder-press", "machine-shoulder-press", "dumbbell-overhead-extension"];
const HEAVY_SPINE = ["barbell-back-squat", "romanian-deadlift", "barbell-row", "kettlebell-swing", "back-extension", "smith-squat", "hack-squat"];
const ABS_STRAIN = ["ab-wheel-rollout", "hanging-knee-raises", "cable-crunch", "machine-crunch", "hollow-body-hold"];
const DEEP_HIP = ["barbell-back-squat", "smith-squat", "hack-squat", "goblet-squat", "dumbbell-goblet-squat", "air-squats", "bulgarian-split-squats", "walking-lunges", "dumbbell-walking-lunges", "leg-press", "romanian-deadlift", "dumbbell-romanian-deadlift", "kettlebell-swing", "abductor-machine", "hanging-knee-raises"];
const KNEE_LOAD = ["barbell-back-squat", "smith-squat", "hack-squat", "bulgarian-split-squats", "walking-lunges", "dumbbell-walking-lunges", "leg-extension", "nordic-curl"];
const WRIST_LOAD = ["push-ups", "diamond-pushups", "pike-pushups", "barbell-bench-press", "plank", "ez-bar-skull-crusher", "ez-bar-curl", "dips", "bench-dips"];

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

type Rule = { re: RegExp; zones?: Zone[]; exclude?: string[]; medical?: boolean; advice: string; summary: string; /** Texte remplacé par une règle plus précise (ex. défibrillateur > cardiaque). */ id?: string; covers?: string; /** Règle générale, ignorée si une règle précise a déjà joué. */ generic?: boolean };

/**
 * Règles fixes : chaque problème a ses propres exclusions et son propre conseil.
 * Elles jouent même si l'IA ne répond pas, et s'ajoutent toujours à sa réponse.
 */
const RULES: Rule[] = [
  {
    re: /defibril|pace ?maker|stimulateur|pile cardiaque|\bdai\b|\bicd\b/,
    covers: "cardiac",
    exclude: [...PRESS, ...FLY, ...DIPS, ...OVERHEAD],
    medical: true,
    summary: "Défibrillateur ou pacemaker : j'ai retiré les poussées et écartés pour les pectoraux (pompes, développés, dips) et les charges au-dessus de la tête.",
    advice: "Avec un appareil implanté, évite de solliciter le pectoral et l'épaule du côté du boîtier et les chocs sur la poitrine. Souffle à chaque répétition sans bloquer ta respiration, garde un effort où tu peux parler, et fais valider ce programme par ton cardiologue. Arrête-toi en cas de douleur dans la poitrine, palpitations ou malaise.",
  },
  {
    id: "cardiac",
    re: /coeur|cardiaque|cardio ?vasc|arythmi|infarctus|angine de poitrine|insuffisance card|tachycard|valve|stent|pontage/,
    exclude: HEAVY_SPINE,
    medical: true,
    summary: "Problème cardiaque : pas de charges maximales ni d'efforts en apnée, le programme reste en intensité basse.",
    advice: "Souffle à chaque répétition, sans bloquer ta respiration, et reste à un effort où tu peux parler. Ton cardiologue doit valider le programme ; arrête-toi en cas de douleur dans la poitrine, palpitations ou essoufflement anormal.",
  },
  {
    re: /hypertension|tension (arterielle )?(trop )?(haute|elevee)|\bavc\b|anevrisme/,
    exclude: [...HEAVY_SPINE, "pike-pushups"],
    medical: true,
    summary: "Tension : pas de charges lourdes, pas d'apnée et pas de tête en bas.",
    advice: "Expire pendant l'effort, garde des charges modérées et évite les positions tête en bas. Fais valider le programme par ton médecin.",
  },
  {
    re: /proth[a-z]* (de |a la |totale de )?(la )?hanche|hanche[a-z ]*proth|\bpth\b|hanche (operee|opere)/,
    zones: ["hips"],
    exclude: DEEP_HIP,
    medical: true,
    summary: "Prothèse de hanche : j'ai retiré les squats profonds, fentes, presse et soulevés de terre. Le haut du corps reste libre.",
    advice: "Avec une prothèse de hanche, ne plie pas la hanche au-delà de 90°, ne croise pas les jambes et évite les sauts. Demande à ton chirurgien ou ton kiné les amplitudes autorisées.",
  },
  {
    re: /proth[a-z]* (du |de )?genou|genou[a-z ]*proth|\bptg\b|ligament|croise|menisque|genou (opere|operee)/,
    zones: ["knees"],
    exclude: KNEE_LOAD,
    medical: true,
    summary: "Genou opéré : pas de fentes, de squats chargés ni de leg extension. Le haut du corps reste libre.",
    advice: "Travaille sans douleur et sans impact, en amplitude contrôlée. Suis les consignes de ton chirurgien ou de ton kiné pour la reprise.",
  },
  {
    re: /proth[a-z]* (de l.?|d.?)?epaule|coiffe|epaule (operee|opere)|luxation/,
    zones: ["shoulders"],
    exclude: [...OVERHEAD, ...DIPS, "pike-pushups"],
    medical: true,
    summary: "Épaule fragile : pas de charges au-dessus de la tête ni de dips.",
    advice: "Garde les coudes sous la hauteur des épaules avec charge et privilégie les mouvements guidés. Ton kiné peut te dire quand réintroduire le travail au-dessus de la tête.",
  },
  {
    re: /canal carpien|carpien|tendinite (du |au )?poignet|poignet/,
    zones: ["wrists"],
    exclude: WRIST_LOAD,
    summary: "Poignets : j'ai retiré les appuis paume à plat (pompes, planche) et les prises barre droite.",
    advice: "Garde les poignets dans l'axe de l'avant-bras : prises neutres, poignées ou haltères plutôt que barre, gainage sur les avant-bras. Si les fourmillements augmentent, arrête et parles-en à ton médecin.",
  },
  {
    re: /hernie (discale|lombaire)|discale|sciatique|lombalgie|scoliose|lumbago/,
    zones: ["back"],
    exclude: HEAVY_SPINE,
    summary: "Dos : pas de charge sur la colonne (squat barre, soulevé de terre, rowing barre).",
    advice: "Privilégie les machines guidées et le gainage. Si la douleur descend dans la jambe, arrête et consulte.",
  },
  {
    re: /hernie (inguinale|ombilicale|abdominale)|eventration/,
    exclude: [...ABS_STRAIN, ...HEAVY_SPINE],
    medical: true,
    summary: "Hernie abdominale : pas d'exercices qui poussent sur le ventre (crunchs, roue, charges lourdes).",
    advice: "Expire pendant l'effort et évite de bloquer la respiration. Demande l'accord de ton médecin avant de reprendre la musculation des abdos.",
  },
  {
    re: /enceinte|grossesse|post.?partum|accouch/,
    exclude: [...ABS_STRAIN, ...HEAVY_SPINE],
    medical: true,
    summary: "Grossesse ou post-partum : pas de crunchs, de roue ni de charges lourdes.",
    advice: "Évite de rester longtemps sur le dos après le premier trimestre et garde une intensité modérée. Fais valider le programme par ta sage-femme ou ton médecin.",
  },
  {
    re: /epilep|convulsion|malaise|perte de connaissance|vertige/,
    exclude: ["barbell-bench-press", "barbell-back-squat", "hanging-knee-raises"],
    medical: true,
    summary: "Malaises : pas d'exercices sous une barre chargée ni suspendus.",
    advice: "Ne t'entraîne pas seul, préfère les machines guidées aux barres libres et arrête au moindre signe annonciateur. Parles-en à ton médecin.",
  },
  {
    re: /osteopor/,
    exclude: [...ABS_STRAIN, "barbell-back-squat", "kettlebell-swing"],
    medical: true,
    summary: "Ostéoporose : pas de flexions du dos chargées ni d'impacts.",
    advice: "Le renforcement est bon pour les os, mais en gardant le dos droit. Fais valider le programme par ton médecin.",
  },
  { re: /diabet/, medical: true, summary: "Diabète : le programme reste progressif.", advice: "Contrôle ta glycémie avant et après la séance et garde du sucre sur toi. Parles-en à ton médecin si tu changes de traitement." },
  { re: /asthme|bpco|insuffisance respi/, summary: "Respiration : échauffement plus long et récupération suffisante.", advice: "Échauffe-toi progressivement pendant au moins 10 minutes et garde ton traitement à portée de main." },
  {
    re: /cancer|chimio|greffe/,
    medical: true,
    summary: "Traitement lourd : le programme reste en intensité basse.",
    advice: "Adapte chaque séance à ta fatigue du jour et fais valider le programme par ton équipe médicale.",
  },
  {
    re: /opere|operation|chirurgi|proth|fractur|entorse/,
    medical: true,
    generic: true,
    summary: "Opération ou blessure : le programme reste en intensité basse.",
    advice: "Attends le feu vert de ton chirurgien ou de ton kiné pour la zone concernée, et arrête tout exercice qui la fait souffrir.",
  },
  { re: /epaule/, zones: ["shoulders"], generic: true, summary: "Épaules protégées.", advice: "Arrête tout exercice qui réveille la douleur à l'épaule." },
  { re: /genou|rotule/, zones: ["knees"], generic: true, summary: "Genoux protégés.", advice: "Arrête tout exercice qui réveille la douleur au genou." },
  { re: /hanche/, zones: ["hips"], generic: true, summary: "Hanches protégées.", advice: "Arrête tout exercice qui réveille la douleur à la hanche." },
  { re: /cervical|nuque|\bcou\b/, zones: ["neck"], generic: true, summary: "Nuque protégée.", advice: "Garde la tête dans l'axe et arrête si la douleur irradie dans le bras." },
  { re: /coude|epicondyl/, zones: ["elbows"], generic: true, summary: "Coudes protégés.", advice: "Arrête tout exercice qui réveille la douleur au coude." },
  { re: /cheville|tendon d.?achille/, zones: ["ankles"], generic: true, summary: "Chevilles protégées.", advice: "Évite les sauts et arrête si la cheville gonfle." },
  { re: /\bdos\b|lombaire/, zones: ["back"], generic: true, summary: "Dos protégé.", advice: "Garde le dos neutre et arrête tout exercice qui réveille la douleur." },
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
  const all = RULES.filter((r) => r.re.test(n));
  const precise = all.filter((r) => !r.generic);
  // Une règle générale (« opération », « genou »…) ne joue que si aucune règle précise ne couvre déjà le cas.
  const hits = precise.length ? [...precise, ...all.filter((r) => r.generic && r.zones?.some((z) => !precise.some((p) => p.zones?.includes(z))))] : all;
  const covered = new Set(hits.map((r) => r.covers).filter(Boolean));
  const texts = hits.filter((r) => !r.id || !covered.has(r.id));
  return {
    zones: [...new Set(hits.flatMap((r) => r.zones ?? []))],
    exclude: [...new Set(hits.flatMap((r) => r.exclude ?? []))],
    medical: hits.some((r) => r.medical),
    summary: texts.map((r) => r.summary).join(" "),
    advice: [...new Set(texts.map((r) => r.advice))].join(" "),
    matched: hits.length > 0,
  };
}

const str = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");

/** Fusion règles + IA : on garde l'union des exclusions, l'IA ne peut jamais réautoriser un exercice. */
export function mergeAnalysis(
  note: string,
  ai: { zones?: unknown; exclude?: unknown; medical?: unknown; summary?: unknown; advice?: unknown } | null,
  source: "ai" | "rules" = ai ? "ai" : "rules",
): HealthAnalysis {
  const rules = ruleAnalysis(note);
  const aiZones = Array.isArray(ai?.zones) ? ai!.zones.filter((z): z is Zone => typeof z === "string" && ZONE_SET.has(z)) : [];
  const aiExclude = Array.isArray(ai?.exclude) ? ai!.exclude.filter((x): x is string => typeof x === "string" && IDS.has(x)) : [];
  const exclude = [...new Set([...rules.exclude, ...aiExclude])];
  const zones = [...new Set([...rules.zones, ...aiZones])];
  const medical = rules.medical || ai?.medical === true;
  const listed = exclude.slice(0, 4).map((id) => NAME.get(id)?.toLowerCase()).join(", ");
  const summary =
    str(ai?.summary, 400) ||
    rules.summary ||
    (exclude.length ? `J'ai retiré ${exclude.length} exercice${exclude.length > 1 ? "s" : ""} pour ta situation, dont ${listed}.` : "");
  const advice =
    str(ai?.advice, 500) ||
    rules.advice ||
    "Je n'ai pas reconnu précisément ta gêne. Remplace tout exercice qui te fait mal, et demande conseil à ton médecin ou ton kiné si la douleur persiste.";
  return { note, zones, exclude, medical, summary: summary || "Ton programme garde tous les exercices, avec la prudence d'usage.", advice, source, at: new Date().toISOString() };
}

/** Relit l'analyse rangée dans les métadonnées du compte. */
export function readHealth(raw: unknown): HealthAnalysis | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const note = cleanNote(r.note);
  if (!note) return null;
  const source = r.source === "ai" ? "ai" : "rules";
  // Analyse IA : on garde son texte. Règles seules : on les relit, pour profiter des règles à jour.
  const m = mergeAnalysis(note, source === "ai" ? r : null, source);
  return { ...m, at: typeof r.at === "string" ? r.at : m.at };
}

/** Catalogue envoyé à l'IA : identifiant et nom de chaque exercice possible. */
export const CATALOGUE = EXERCISES.map((e) => `${e.id} : ${e.name}`).join("\n");
