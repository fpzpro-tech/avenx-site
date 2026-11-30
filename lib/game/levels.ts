/**
 * Niveaux et rangs AVENX.
 * Paliers d'XP repris de l'app native (src/services/levels.ts) : 0, 200, 500, 900, 1400 puis +600 par niveau.
 * Rangs du cahier des charges : un rang tous les 10 niveaux, prestige après 100.
 */

const EARLY_THRESHOLDS = [0, 200, 500, 900, 1400] as const;
const XP_PER_LEVEL_AFTER = 600;
export const MAX_LEVEL = 100;

export const RANKS = [
  { name: "Rookie", from: 1, color: "#9fb3d1" },
  { name: "Challenger", from: 11, color: "#3ef08a" },
  { name: "Warrior", from: 21, color: "#1cc8ff" },
  { name: "Athlete", from: 31, color: "#4f7dff" },
  { name: "Elite", from: 41, color: "#a46bff" },
  { name: "Master", from: 51, color: "#ff3d9a" },
  { name: "Champion", from: 61, color: "#ff7a2f" },
  { name: "Legend", from: 71, color: "#ffd23f" },
  { name: "Titan", from: 81, color: "#f5c542" },
  { name: "Immortal", from: 91, color: "#ffffff" },
] as const;

export type Rank = (typeof RANKS)[number];

export function xpForLevel(level: number): number {
  if (!Number.isFinite(level) || level <= 1) return 0;
  if (level <= EARLY_THRESHOLDS.length) return EARLY_THRESHOLDS[level - 1];
  const last = EARLY_THRESHOLDS[EARLY_THRESHOLDS.length - 1];
  return last + (level - EARLY_THRESHOLDS.length) * XP_PER_LEVEL_AFTER;
}

export function levelFromXp(xpTotal: number): number {
  const xp = Math.max(0, Math.floor(Number(xpTotal) || 0));
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level += 1;
  return level;
}

export function rankForLevel(level: number): Rank {
  let rank: Rank = RANKS[0];
  for (const r of RANKS) if (level >= r.from) rank = r;
  return rank;
}

export function progressFromXp(xpTotal: number) {
  const xp = Math.max(0, Math.floor(Number(xpTotal) || 0));
  const level = levelFromXp(xp);
  const floor = xpForLevel(level);
  const ceil = level >= MAX_LEVEL ? floor : xpForLevel(level + 1);
  const span = Math.max(1, ceil - floor);
  return {
    xp,
    level,
    rank: rankForLevel(level),
    levelFloorXp: floor,
    nextLevelXp: ceil,
    remaining: Math.max(0, ceil - xp),
    ratio: level >= MAX_LEVEL ? 1 : Math.min(1, (xp - floor) / span),
  };
}
