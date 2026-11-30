/**
 * Chat coach, repris de l'app iPhone (coachResponseEngine) : réponses du coach selon ta séance,
 * ta récupération et les dernières adaptations. Aucun appel externe, rien n'est envoyé ailleurs.
 */

export type RecoveryLevel = "poor" | "average" | "good";
export type CoachQuickActionId = "why_session" | "too_hard" | "tired" | "easier_alt" | "how_progress";
export type CoachResolvedIntent =
  | "explain_session"
  | "explain_adaptations"
  | "easier_alternative"
  | "recovery_tip"
  | "motivation"
  | "progression_tip"
  | "general"
  | "medical_redirect";

export type AICoachChatContext = {
  workoutTitle?: string | null;
  workoutFocusSummary?: string | null;
  readinessLabel?: string | null;
  adaptationSummaryLines: string[];
  recoveryLevel: RecoveryLevel;
  declaredLevel: string;
  sessionsThisWeek?: number;
  targetSessionsPerWeek?: number;
  preparationBandLabel?: string | null;
  coachNoteSnippet?: string | null;
};

export type CoachChatResponseRequest = { context: AICoachChatContext; userText: string; quickActionId?: CoachQuickActionId };
export type CoachChatResponseResult = { coachText: string; resolvedIntent: CoachResolvedIntent };

export const COACH_QUICK_ACTIONS: readonly { id: CoachQuickActionId; label: string }[] = [
  { id: "why_session", label: "Pourquoi cette séance ?" },
  { id: "too_hard", label: "C’est trop dur" },
  { id: "tired", label: "Je suis fatigué" },
  { id: "easier_alt", label: "Alternative plus facile" },
  { id: "how_progress", label: "Comment progresser ?" },
];

const MEDICAL = /douleur\s+aigu[eë]|fracture|traumatisme|infarctus|vertiges\s+persistants|cœur\s+qui\s+arr[eê]te|perte\s+de\s+connaissance/i;

function norm(s: string) {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

function sessionLine(ctx: AICoachChatContext): string {
  const t = ctx.workoutTitle?.trim();
  const f = ctx.workoutFocusSummary?.trim();
  if (t && f) return `« ${t} » — focus ${f}.`;
  if (t) return `« ${t} ».`;
  if (f) return `Focus : ${f}.`;
  return "Elle est calibrée sur ton niveau déclaré et ton objectif.";
}

function adaptationsBlock(ctx: AICoachChatContext): string {
  if (!ctx.adaptationSummaryLines.length) {
    return "Pour l’instant, aucune adaptation récente n’apparaît dans ton suivi. Donne ton ressenti à la fin de tes séances : le coach ajustera charge, repos et exercices.";
  }
  const lines = ctx.adaptationSummaryLines.slice(0, 4).map((l) => `• ${l}`);
  return `Voici ce qui a guidé les derniers réglages :\n${lines.join("\n")}\nCes réglages viennent de tes ressentis de fin de séance.`;
}

function recoveryLine(ctx: AICoachChatContext): string {
  if (ctx.recoveryLevel === "poor") {
    return "Récup : priorise sommeil, hydratation et une séance plus courte si la qualité baisse. On ne force pas la progression quand le corps signale la fatigue.";
  }
  if (ctx.recoveryLevel === "average") {
    return "Récup : une séance sur deux en mode « propre et frais » vaut mieux que deux séances brouillonnes. Ajoute 5 minutes de mobilité en fin de journée.";
  }
  return "Récup : tu as de la marge — garde un créneau fixe pour t’échauffer sérieusement et finir calmement.";
}

function motivationLine(ctx: AICoachChatContext): string {
  const st = ctx.sessionsThisWeek != null && ctx.targetSessionsPerWeek != null
    ? ` Tu es à ${ctx.sessionsThisWeek}/${ctx.targetSessionsPerWeek} séances cette semaine.`
    : "";
  return `Chaque rep propre compte plus qu’un PR bancal.${st} Continue comme ça.`;
}

function easierAlternative(ctx: AICoachChatContext): string {
  const r = ctx.readinessLabel ? ` Ton indicateur affiché : ${ctx.readinessLabel}.` : "";
  return `Pour alléger sans casser le programme : utilise les régressions proposées dans la séance, baisse d’une série ou augmente le repos de 15–20 s.${r} Pour un changement durable, donne ton ressenti en fin de séance : le coach adapte ta semaine.`;
}

function howProgress(ctx: AICoachChatContext): string {
  const band = ctx.preparationBandLabel ? ` Ton socle préparation : ${ctx.preparationBandLabel}.` : "";
  return `Progresse en enchaînant des semaines cohérentes : qualité des reps, régularité, puis charge.${band} Le bilan de la semaine et ton score de préparation te donnent le fil.`;
}

function mapQuickAction(id: CoachQuickActionId, ctx: AICoachChatContext): { text: string; intent: CoachResolvedIntent } {
  switch (id) {
    case "why_session":
      return {
        intent: "explain_session",
        text: `Cette séance te pousse sans te surclasser. ${sessionLine(ctx)} Pour le détail exercice par exercice, ouvre la séance dans Training.`,
      };
    case "too_hard":
      return {
        intent: "easier_alternative",
        text: `OK, on recadre. ${easierAlternative(ctx)} Si c’est récurrent, réponds « Vraiment trop difficile » en fin de séance : le coach allège la suite.`,
      };
    case "tired":
      return {
        intent: "recovery_tip",
        text: `${recoveryLine(ctx)} ${motivationLine(ctx)} Je ne fais pas de diagnostic médical : si la fatigue est inhabituelle ou douloureuse, parle-en à un professionnel de santé.`,
      };
    case "easier_alt":
      return {
        intent: "easier_alternative",
        text: easierAlternative(ctx),
      };
    case "how_progress":
      return {
        intent: "progression_tip",
        text: howProgress(ctx),
      };
  }
}

function genericCoach(ctx: AICoachChatContext): string {
  if (ctx.coachNoteSnippet) {
    return `${ctx.coachNoteSnippet} Pose-moi une question précise (séance, fatigue, adaptation) et je te réponds court.`;
  }
  return "Je suis là pour la séance, la récup et la progression. Choisis une action rapide ou écris une question courte.";
}

function classifyFreeText(text: string): CoachQuickActionId | "adapt" | "general" {
  const t = norm(text);
  if (!t) return "general";
  if (MEDICAL.test(text)) return "general";
  if (/pourquoi.*seance|seance du jour|workout du jour|aujourdhui/.test(t)) return "why_session";
  if (/trop dur|trop difficile|pas la force|surmenage/.test(t)) return "too_hard";
  if (/fatigu|creve|epuise|pas en forme|manque d'energie/.test(t)) return "tired";
  if (/plus facile|alternatif|regress|alleger/.test(t)) return "easier_alt";
  if (/progress|mieux|amelior|niveau|comment.*aller/.test(t)) return "how_progress";
  if (/adapt|avenx|programme|ia|coach.*chang/.test(t)) return "adapt";
  return "general";
}

function adaptAnswer(ctx: AICoachChatContext): CoachChatResponseResult {
  return {
    resolvedIntent: "explain_adaptations",
    coachText: adaptationsBlock(ctx),
  };
}

/**
 * Réponses coach locales (templates). Remplaçable plus tard par Edge / OpenAI
 * en conservant la même signature côté service.
 */
export function buildCoachChatResponse(req: CoachChatResponseRequest): CoachChatResponseResult {
  if (MEDICAL.test(req.userText)) {
    return {
      resolvedIntent: "medical_redirect",
      coachText:
        "Je ne peux pas interpréter des symptômes médicaux. En cas de douleur forte, vertiges ou malaise, contacte un professionnel de santé. Pour l’entraînement, on peut parler charge, repos et technique.",
    };
  }

  if (req.quickActionId) {
    const r = mapQuickAction(req.quickActionId, req.context);
    return { coachText: r.text, resolvedIntent: r.intent };
  }

  const kind = classifyFreeText(req.userText);
  if (kind === "adapt") return adaptAnswer(req.context);
  if (kind !== "general") {
    const r = mapQuickAction(kind, req.context);
    return { coachText: r.text, resolvedIntent: r.intent };
  }

  const t = norm(req.userText);
  if (/bonjour|salut|hey|coucou/.test(t)) {
    return { resolvedIntent: "motivation", coachText: `Salut ! ${motivationLine(req.context)}` };
  }
  if (/merci|bravo|genial/.test(t)) {
    return { resolvedIntent: "motivation", coachText: "Avec plaisir. La constance paie — on enchaîne proprement." };
  }

  return {
    resolvedIntent: "general",
    coachText: genericCoach(req.context),
  };
}
