import { RANKS, rankForLevel } from "./levels";

/**
 * Décor évolutif autour du personnage.
 * Le personnage change de forme 5 fois (lib/avatar/body.ts) ; le décor, lui, bouge à CHAQUE niveau :
 * - un néon de plus s'allume dans la rampe du bas (10 néons par rang, la rampe repart à zéro au rang suivant) ;
 * - plus d'étincelles montent du sol et le halo sous les pieds s'intensifie ;
 * - à chaque rang, la couleur de l'ambiance change et des projecteurs s'ajoutent (1 paire, puis 2, puis 3).
 */
export type Decor = {
  /** Rang 0 (Rookie) à 9 (Immortal). */
  tier: number;
  /** Néons allumés dans le rang, de 1 à 10. */
  step: number;
  color: string;
  sparks: number;
  glow: number;
  beams: number;
};

export function decorFor(level: number): Decor {
  const lvl = Math.max(1, Math.floor(level) || 1);
  const rank = rankForLevel(lvl);
  const tier = Math.max(0, RANKS.findIndex((r) => r.name === rank.name));
  const step = Math.min(10, lvl - rank.from + 1);
  return {
    tier,
    step,
    color: rank.color,
    sparks: 4 + step * 2 + tier,
    glow: Math.min(0.85, 0.22 + step * 0.04 + tier * 0.025),
    beams: Math.min(3, Math.ceil(tier / 3)),
  };
}

/** Ce qui change entre deux niveaux, pour la pop-up de passage de level. */
export function decorChanges(from: number, to: number) {
  const a = decorFor(from);
  const b = decorFor(to);
  const out: string[] = [];
  if (b.tier !== a.tier) {
    out.push("Nouvelle ambiance : ton décor prend la couleur de ton rang");
    if (b.beams > a.beams) out.push("Un projecteur de plus éclaire ta scène");
  } else {
    const n = b.step - a.step;
    out.push(n > 1 ? `${n} néons de plus s'allument dans ton décor` : "Un néon de plus s'allume dans ton décor");
  }
  if (b.sparks > a.sparks) out.push("Plus d'étincelles autour de toi");
  return out;
}
