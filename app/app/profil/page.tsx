import Link from "next/link";
import { Character } from "@/components/app/Character";
import { LogoutButton } from "@/components/app/LogoutButton";
import { XpBar } from "@/components/app/XpBar";
import { RANKS } from "@/lib/game/levels";
import { GOAL_LABELS, LEVEL_LABELS, getAthlete } from "@/lib/game/profile";

const nf = new Intl.NumberFormat("fr-FR");
const PLACES: Record<string, string> = {
  gym: "Salle de sport",
  street_workout: "Spot de street workout",
  mixed: "Salle et spots",
  home: "Maison",
};

export default async function ProfilPage() {
  const a = (await getAthlete())!;
  const p = a.progress;

  return (
    <>
      <section className="ax-profile" style={{ ["--rank" as string]: p.rank.color }}>
        <Character rank={p.rank} level={p.level} size={176} />
        <h1>{a.username}</h1>
        <p className="ax-rank">
          {p.rank.name} · Niveau {p.level}
        </p>
        <XpBar ratio={p.ratio} label="Progression vers le niveau suivant" />
        <p className="ax-mono ax-muted">{nf.format(p.xp)} XP au total</p>
      </section>

      <section className="ax-section">
        <h2>Fiche athlète</h2>
        <dl className="ax-sheet">
          <div><dt>Objectif</dt><dd>{GOAL_LABELS[a.goal ?? ""] ?? "À définir"}</dd></div>
          <div><dt>Niveau de pratique</dt><dd>{LEVEL_LABELS[a.level ?? ""] ?? "À définir"}</dd></div>
          <div><dt>Terrain</dt><dd>{PLACES[a.trainingLocation ?? ""] ?? "À définir"}</dd></div>
          <div><dt>Séances / semaine</dt><dd>{a.sessionsPerWeek ?? "?"}</dd></div>
        </dl>
        <Link href="/bienvenue" className="ax-btn ghost">Modifier mon profil</Link>
      </section>

      <section className="ax-section">
        <h2>Les rangs</h2>
        <ol className="ax-ranks">
          {RANKS.map((r) => (
            <li key={r.name} className={r.name === p.rank.name ? "on" : p.level >= r.from ? "done" : ""} style={{ ["--rank" as string]: r.color }}>
              <strong>{r.name}</strong>
              <span className="ax-mono ax-muted">niv. {r.from}+</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="ax-section">
        <p className="ax-muted ax-mono">{a.email}</p>
        <LogoutButton />
      </section>
    </>
  );
}
