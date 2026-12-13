// Régénère la banque de défis de la migration à partir de lib/challenges/pool.ts.
// Usage : node scripts/gen-challenge-pool.mjs   (Node 22.18+ lit le TypeScript directement)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { POOL, PATTERNS, rewardOf } from "../lib/challenges/pool.ts";

const file = fileURLToPath(new URL("../supabase/migrations/20261213210000_avenx_challenge_pool.sql", import.meta.url));
const q = (s) => (s == null ? "null" : `'${String(s).replaceAll("'", "''")}'`);
const arr = (xs) => `'{${xs.join(",")}}'`;

const rows = POOL.map((p) => {
  const xp = [0, 1, 2, 3].map((t) => rewardOf(p, t));
  return `  (${q(p.key)}, ${q(p.cadence)}, ${q(p.metric)}, ${q(p.pattern ? PATTERNS[p.pattern] : null)}, ${arr(p.targets)}, ${arr(xp)}, ${q(p.title)})`;
});
const block = [
  "-- BEGIN POOL (généré par scripts/gen-challenge-pool.mjs, ne pas modifier à la main)",
  "insert into public.avenx_challenge_pool (key, cadence, metric, pattern, targets, xp, title) values",
  rows.join(",\n"),
  "on conflict (key) do update set cadence = excluded.cadence, metric = excluded.metric, pattern = excluded.pattern,",
  "  targets = excluded.targets, xp = excluded.xp, title = excluded.title, active = true;",
  `update public.avenx_challenge_pool set active = false where key not in (${POOL.map((p) => q(p.key)).join(", ")});`,
  "-- END POOL",
].join("\n");

const sql = readFileSync(file, "utf8");
const out = sql.replace(/-- BEGIN POOL[\s\S]*?-- END POOL/, block);
writeFileSync(file, out);
console.log(`${POOL.length} défis écrits dans ${file}`);
