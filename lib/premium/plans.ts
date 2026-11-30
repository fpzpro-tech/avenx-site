/** Offres AVENX, reprises de l'app iPhone (config/subscriptions). Le paiement web n'est pas encore branché. */

export type Tier = "free" | "ai_coach" | "ai_coach_pro";

export const PLANS: { tier: Tier; label: string; price: string; tagline: string; highlights: string[]; popular?: boolean }[] = [
  {
    tier: "free",
    label: "Free",
    price: "0 €",
    tagline: "Pour trouver ton spot et t'y mettre.",
    highlights: ["Spots et salles sur la carte", "Recherche", "Programme standard non personnalisé"],
  },
  {
    tier: "ai_coach",
    label: "AI Coach",
    price: "9,90 € / mois",
    tagline: "Le coach qui construit et ajuste ta semaine.",
    highlights: [
      "Coach IA adaptatif",
      "Programmes personnalisés",
      "Adaptation fatigue et récupération",
      "Historique détaillé",
      "Progression IA",
      "Défis",
      "Classements",
      "Social",
    ],
    popular: true,
  },
  {
    tier: "ai_coach_pro",
    label: "AI Coach PRO",
    price: "12,90 – 14,90 € / mois",
    tagline: "Pour viser les figures et analyser chaque rep.",
    highlights: ["Tout AI Coach", "Correction de mouvement IA", "Analyse vidéo", "Défis avancés", "Statistiques avancées", "Groupes privés"],
  },
];
