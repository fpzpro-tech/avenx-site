/**
 * Supersets : 2 à 5 exercices enchaînés sans repos, puis repos après le tour.
 * Un superset = des exercices CONSÉCUTIFS qui portent la même étiquette `superset` (« A », « B »…).
 * Le repos du tour est celui du dernier exercice du superset.
 */

export const SUPERSET_MIN = 2;
export const SUPERSET_MAX = 5;

type Tagged = { superset?: string };

/** links[i] = l'exercice i est lié au suivant (même superset). */
export function linksOf(items: Tagged[]): boolean[] {
  return items.map((it, i) => i < items.length - 1 && !!it.superset && it.superset === items[i + 1].superset);
}

/**
 * Pose les étiquettes A, B, C… à partir des liens, dans l'ordre de la séance.
 * Un exercice seul n'a pas d'étiquette ; un groupe trop long est coupé à 5.
 */
export function applyLinks<T extends Tagged>(items: T[], links: boolean[]): T[] {
  const out: T[] = [];
  let letter = 0;
  let i = 0;
  while (i < items.length) {
    let j = i;
    while (j < items.length - 1 && links[j] && j - i + 1 < SUPERSET_MAX) j++;
    const size = j - i + 1;
    const tag = size >= SUPERSET_MIN ? String.fromCharCode(65 + letter++) : undefined;
    for (let k = i; k <= j; k++) {
      const { superset: _drop, ...rest } = items[k];
      void _drop;
      out.push((tag ? { ...rest, superset: tag } : rest) as T);
    }
    i = j + 1;
  }
  return out;
}

/** Remet les étiquettes au propre (après un déplacement ou une suppression). */
export const normalizeSupersets = <T extends Tagged>(items: T[]) => applyLinks(items, linksOf(items));

/** Taille du groupe qui contiendrait i et i+1 si on les liait. */
function mergedSize(links: boolean[], i: number) {
  let a = i;
  while (a > 0 && links[a - 1]) a--;
  let b = i + 1;
  while (b < links.length && links[b]) b++;
  return b - a + 1;
}

/** Peut-on lier l'exercice i au suivant sans dépasser 5 exercices ? */
export function canLink(items: Tagged[], i: number) {
  if (i < 0 || i >= items.length - 1) return false;
  const links = linksOf(items);
  return links[i] || mergedSize(links, i) <= SUPERSET_MAX;
}

/** Lie (ou délie) l'exercice i et le suivant. */
export function toggleLink<T extends Tagged>(items: T[], i: number): T[] {
  const links = linksOf(items);
  if (!links[i] && !canLink(items, i)) return items;
  links[i] = !links[i];
  return applyLinks(items, links);
}

export type Block = { start: number; end: number; tag?: string };

/** Découpe la séance en blocs : exercices seuls ou supersets (indices inclusifs). */
export function blocksOf(items: Tagged[]): Block[] {
  const links = linksOf(items);
  const out: Block[] = [];
  let i = 0;
  while (i < items.length) {
    let j = i;
    while (j < items.length - 1 && links[j]) j++;
    out.push(j > i ? { start: i, end: j, tag: items[i].superset } : { start: i, end: i });
    i = j + 1;
  }
  return out;
}

/** Bloc qui contient l'exercice i. */
export function blockAt(items: Tagged[], i: number): Block {
  return blocksOf(items).find((b) => i >= b.start && i <= b.end) ?? { start: i, end: i };
}

/** Vrai si l'exercice i est dans un superset sans en être le dernier (pas de repos après lui). */
export function chainsToNext(items: Tagged[], i: number) {
  return linksOf(items)[i] ?? false;
}
