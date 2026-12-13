import { PremiumGate } from "@/components/app/PremiumGate";
import { getPremium } from "@/lib/premium/access";
import Link from "next/link";
import { getAthlete } from "@/lib/game/profile";
import { assess, fromProfileRow } from "@/lib/coach/assessment";
import { AVENX_FIGURES, computeFigureProgress } from "@/lib/coach/figures";
import { skillUnlockLogic, type SkillTreeCategory, type SkillTreePainFlags } from "@/lib/coach/skills";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Figures" };

type Props = { searchParams: Promise<{ vue?: string }> };

const CATEGORY_LABEL: Record<SkillTreeCategory, string> = {
  push: "Push",
  pull: "Pull",
  core: "Core",
  legs: "Jambes",
  static: "Statique",
  explosive: "Explosif",
  mobility: "Mobilité",
  freestyle_future: "Freestyle",
};

const num = (v: string) => Math.max(0, Math.round(Number(v) || 0));

export default async function FiguresPage({ searchParams }: Props) {
  const [{ premium }, a, sp] = await Promise.all([getPremium(), getAthlete().then((x) => x!), searchParams]);
  if (!premium) {
    return (
      <main className="screen">
        <div className="screen-title rise">
          <h1>Figures</h1>
        </div>
        <PremiumGate feature="figures" />
      </main>
    );
  }
  const tree = sp.vue === "arbre";
  const supabase = await createClient();
  const { data: row } = await supabase.from("user_profile").select("*").eq("user_id", a.userId).maybeSingle();
  const values = row ? fromProfileRow(row) : null;
  const r = values && row?.training_experience ? assess(values, a.workoutsCompleted) : null;

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Figures</h1>
        <span className="g-tag">{r ? `Préparation ${r.score}` : "Bilan à faire"}</span>
      </div>

      <nav className="g-panel seg rise" aria-label="Vue">
        <Link href="/app/training/figures" replace className={tree ? "" : "on"} prefetch>
          Figures
        </Link>
        <Link href="/app/training/figures?vue=arbre" replace className={tree ? "on" : ""} prefetch>
          Compétences
        </Link>
      </nav>

      {!r && (
        <section className="g-panel pad g-bracket rise">
          <p className="g-kicker gold">Avant de commencer</p>
          <p className="g-muted" style={{ margin: "6px 0 12px" }}>
            Le coach calcule ta progression à partir de ton bilan : pompes, tractions, dips, gainage et zones sensibles.
          </p>
          <Link className="g-btn gold" href="/app/training/bilan">
            Faire mon bilan
          </Link>
        </section>
      )}

      {!tree ? <FiguresList score={r?.score ?? 0} /> : <SkillTree values={values} score={r?.score ?? null} xp={a.progress.xp} workouts={a.workoutsCompleted} streak={a.streak} />}
    </main>
  );
}

function FiguresList({ score }: { score: number }) {
  const rows = AVENX_FIGURES.map((f) => ({ f, p: computeFigureProgress(f, { detectedScore: score, detectedLevel: "beginner" }) })).sort(
    (x, y) => y.p.progressPct - x.p.progressPct || x.f.difficulty - y.f.difficulty,
  );
  return (
    <div className="fig-list">
      {rows.map(({ f, p }) => {
        const next = p.stepProgress.findIndex((s) => !s.completed);
        return (
          <details key={f.id} className="g-panel fig rise">
            <summary>
              <div className="fig-head">
                <div>
                  <h2>{f.name}</h2>
                  <small>
                    {"◆".repeat(f.difficulty)}
                    <i>{"◆".repeat(5 - f.difficulty)}</i> · {f.xpReward} XP
                  </small>
                </div>
                <b>{p.progressPct}%</b>
              </div>
              <div className="fig-bar">
                <span style={{ width: `${p.progressPct}%` }} />
              </div>
              <p className="fig-meta">
                {p.completedSteps}/{f.steps.length} étapes
                {p.estimatedWeeksRemaining > 0 ? ` · environ ${p.estimatedWeeksRemaining} sem. restantes` : " · figure à ta portée"}
              </p>
            </summary>
            <ol className="fig-steps">
              {f.steps.map((s, i) => {
                const sp = p.stepProgress[i];
                const state = sp.completed ? "done" : sp.unlocked || i === next ? "next" : "locked";
                return (
                  <li key={s.title} className={state}>
                    <span className="fig-dot" aria-hidden>
                      <i>{state === "done" ? "✓" : ""}</i>
                    </span>
                    <div>
                      <strong>{s.title}</strong>
                      <small>{s.description}</small>
                      {state !== "done" && <em>Score requis : {s.requiredScore}</em>}
                    </div>
                  </li>
                );
              })}
            </ol>
          </details>
        );
      })}
      <p className="g-muted fig-note">
        La progression suit ton score de préparation. Refais ton bilan quand tes maxima montent pour débloquer les étapes
        suivantes.
      </p>
    </div>
  );
}

function SkillTree({
  values,
  score,
  xp,
  workouts,
  streak,
}: {
  values: ReturnType<typeof fromProfileRow> | null;
  score: number | null;
  xp: number;
  workouts: number;
  streak: number;
}) {
  const lim = values?.limitations ?? [];
  const pain: SkillTreePainFlags = {
    shoulderPain: lim.includes("shoulders") || undefined,
    wristPain: lim.includes("wrists") || undefined,
    kneePain: lim.includes("knees") || undefined,
    lowerBackPain: lim.includes("back") || undefined,
  };
  const res = skillUnlockLogic({
    performance: {
      pushupsMax: num(values?.pushupsMax ?? ""),
      pullupsMax: num(values?.pullupsMax ?? ""),
      dipsMax: num(values?.dipsMax ?? ""),
      plankSeconds: num(values?.plankSeconds ?? ""),
    },
    capabilityScore: score ?? 46,
    totalXp: xp,
    workoutsCompleted: workouts,
    streakDays: streak,
    consistencyRatio: null,
    readinessAvg: null,
    painFlags: Object.values(pain).some(Boolean) ? pain : undefined,
  });
  const unlocked = res.nodes.filter((n) => n.unlocked).length;

  return (
    <div className="sk">
      <section className="g-panel pad g-bracket rise">
        <p className="g-kicker gold">
          {unlocked}/{res.nodes.length} compétences débloquées
        </p>
        {res.coachMessages.length > 0 && (
          <ul className="sk-coach">
            {res.coachMessages.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
      </section>

      {(Object.keys(res.byCategory) as SkillTreeCategory[])
        .filter((c) => res.byCategory[c].length)
        .map((c) => (
          <section key={c} className="rise">
            <div className="g-panel-head">
              <h2>{CATEGORY_LABEL[c]}</h2>
              <span className="g-mono g-muted">
                {res.byCategory[c].filter((n) => n.unlocked).length}/{res.byCategory[c].length}
              </span>
            </div>
            <ol className="g-panel sk-path">
              {res.byCategory[c].map((n) => (
                <li key={n.skillId} className={n.unlocked ? "on" : ""}>
                  <span className="sk-node" aria-hidden>
                    <i>{n.unlocked ? "✓" : n.tier}</i>
                  </span>
                  <div>
                    <strong>{n.title}</strong>
                    {n.unlocked ? (
                      <small>Débloqué · niveau {n.tier}</small>
                    ) : (
                      <>
                        <div className="fig-bar thin">
                          <span style={{ width: `${Math.round(n.progress01 * 100)}%` }} />
                        </div>
                        <small>{n.category === "freestyle_future" ? "Bientôt sur AVENX." : n.lockReasons.slice(0, 2).join(" · ")}</small>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))}
    </div>
  );
}
