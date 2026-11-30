/** Deux formules seulement : Gratuit ou Premium à 4,99 €/mois. */

export const PREMIUM_PRICE = "4,99 €";

export const FREE_FEATURES = [
  "La carte des spots et des salles",
  "Composer ta salle : ajoute ou retire tes appareils",
  "Un programme d'entraînement standard",
  "Le mode séance : chrono, repos, tempo",
  "Tes séances perso",
  "Tes amis et ton profil public",
  "Ton avatar style AVENX (filtre photo)",
];

export const PREMIUM_FEATURES = [
  "Programmes personnalisés par le coach, adaptés après chaque séance",
  "Bilan de forme et bilan de la semaine avec le coach",
  "Statistiques détaillées, records et calendrier",
  "Figures et arbre de compétences",
  "Classements, King & Queen de la salle, Hall of Fame",
  "Défis de la communauté et du coach",
  "Trouve ton binôme",
  "Avatar IA à partir de ta photo",
];

export type PremiumFeature = "coach" | "bilan" | "stats" | "calendar" | "figures" | "ranking" | "defis" | "binome" | "avatar" | "program";

export const GATE_COPY: Record<PremiumFeature, { title: string; pitch: string }> = {
  coach: { title: "Bilan de la semaine & coach", pitch: "Ton score hebdo, ce que le coach retient de ta semaine et ses réponses à tes questions." },
  bilan: { title: "Bilan de forme", pitch: "Onze questions pour que le coach construise un programme à ton niveau réel, ta récupération et tes zones sensibles." },
  stats: { title: "Statistiques détaillées", pitch: "Volume, records, progression exercice par exercice : mesure chaque progrès avec précision." },
  calendar: { title: "Calendrier", pitch: "Ta semaine planifiée jour par jour, tes séances faites et à venir." },
  figures: { title: "Figures & compétences", pitch: "Human flag, planche, muscle-up, front lever : l'arbre de progression étape par étape." },
  ranking: { title: "King & Queen of the Gym", pitch: "Le classement de ta salle, la course à la couronne chaque mois et le Hall of Fame." },
  defis: { title: "Défis", pitch: "Les défis de la communauté et du coach, avec leurs récompenses en XP." },
  binome: { title: "Trouve ton binôme", pitch: "Trouve un partenaire d'entraînement à ton niveau, dans ta salle ou près de chez toi." },
  avatar: { title: "Avatar IA", pitch: "Ton portrait façon jeu en monde ouvert, créé par l'IA à partir de ta photo." },
  program: { title: "Programme personnalisé", pitch: "Le coach construit ta semaine à partir de ton bilan, puis l'ajuste après chaque séance selon ton ressenti." },
};
