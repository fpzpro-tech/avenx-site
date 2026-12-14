/**
 * Plusieurs lieux d'entraînement (sans limite) et jusqu'à 3 objectifs.
 *
 * user_profile n'a qu'une colonne goal et une colonne training_location, partagées avec l'app iPhone :
 * on y garde l'objectif principal (le premier choisi) et le lieu (« mixed » s'il y en a plusieurs).
 * Les listes complètes vont dans les métadonnées du compte (user_metadata.avenx_prefs), sans migration.
 * Un profil qui n'a qu'une valeur (ancien profil, ou modifié sur l'iPhone) se lit comme une liste d'un élément.
 */

export const PREFS_KEY = "avenx_prefs";
export const MAX_GOALS = 3;

export type Place = "gym" | "street_workout" | "home";
export const PLACE_IDS: readonly Place[] = ["gym", "street_workout", "home"];

const GOAL_IDS = ["muscle_gain", "fat_loss", "strength", "calisthenics_skills", "fitness", "mobility", "endurance"] as const;

export type Prefs = { goals: string[]; places: Place[] };

const isPlace = (x: unknown): x is Place => PLACE_IDS.includes(x as Place);
const isGoal = (x: unknown): x is string => (GOAL_IDS as readonly string[]).includes(x as string);
const uniq = <T,>(xs: T[]) => [...new Set(xs)];

/** Lieux correspondant à la colonne training_location (« mixed » = salle + spot, comme dans l'app iPhone). */
export function placesFromLocation(loc: unknown): Place[] {
  if (loc === "mixed") return ["gym", "street_workout"];
  return isPlace(loc) ? [loc] : [];
}

/** Valeur unique pour la colonne training_location. */
export function locationFromPlaces(places: readonly Place[]): string {
  const p = uniq(places.filter(isPlace));
  if (p.length === 1) return p[0];
  return p.length ? "mixed" : "gym";
}

export function cleanGoals(goals: readonly unknown[]): string[] {
  return uniq(goals.filter(isGoal)).slice(0, MAX_GOALS);
}

export function cleanPlaces(places: readonly unknown[]): Place[] {
  return uniq(places.filter(isPlace));
}

/**
 * Lit les listes en restant d'accord avec user_profile : si l'objectif principal ou le lieu
 * ont été changés ailleurs (app iPhone), la colonne gagne.
 */
export function readPrefs(row: { goal?: unknown; training_location?: unknown } | null | undefined, raw: unknown): Prefs {
  const m = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const savedGoals = cleanGoals(Array.isArray(m.goals) ? m.goals : []);
  const savedPlaces = cleanPlaces(Array.isArray(m.places) ? m.places : []);
  const rowGoal = isGoal(row?.goal) ? row.goal : null;
  const rowPlaces = placesFromLocation(row?.training_location);

  const goals = rowGoal ? cleanGoals([rowGoal, ...savedGoals]) : savedGoals;
  const places = !rowPlaces.length
    ? savedPlaces
    : locationFromPlaces(savedPlaces) === row?.training_location
      ? savedPlaces
      : rowPlaces;
  return { goals, places };
}

/** Matériel toujours présent sur un spot de street workout. */
const SPOT_GEAR = ["pull_up_bar", "dips_bars"];

/**
 * Matériel utilisable pour composer les séances : union de ce qui est coché (maison, arsenal de salle)
 * et de ce qu'offrent les lieux choisis.
 */
export function gearFor(equipment: readonly string[], places: readonly Place[]): string[] {
  return uniq([...equipment, ...(places.includes("street_workout") ? SPOT_GEAR : [])]);
}
