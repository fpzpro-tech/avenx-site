import { STAGES, nextStage, stageFor } from "@/lib/avatar/body";
import { decorFor } from "@/lib/game/decor";
import { RANKS } from "@/lib/game/levels";

/** Les 5 formes du personnage : celle atteinte, et le niveau qui débloque la suivante. */
export function StageTrack({ level }: { level: number }) {
  const cur = stageFor(level);
  const next = nextStage(level);
  const decor = decorFor(level);
  const nextRank = RANKS[decor.tier + 1];
  return (
    <div className="g-panel pad stage-track rise">
      <div className="stage-head">
        <p className="g-kicker gold">
          Évolution {cur.n}/5 · {cur.name}
        </p>
        <span className="g-mono g-muted">{next ? `Forme suivante au niv. ${next.from}` : "Forme ultime"}</span>
      </div>
      <ol className="stage-pips" aria-label="Formes du personnage">
        {STAGES.map((s) => (
          <li key={s.n} className={s.n < cur.n ? "done" : s.n === cur.n ? "on" : ""}>
            <i aria-hidden />
            <small>{s.name}</small>
            <span className="g-mono">Niv. {s.from}</span>
          </li>
        ))}
      </ol>
      <p className="g-mono g-muted stage-decor">
        Décor : {decor.step}/10 néons allumés{nextRank ? ` · nouvelle ambiance au niv. ${nextRank.from}` : ""}
      </p>
    </div>
  );
}
