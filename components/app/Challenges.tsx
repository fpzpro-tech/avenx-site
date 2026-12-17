"use client";

import { trackEvent } from "@/lib/analytics/consent";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import type { CoachChallenge } from "@/lib/challenges/coach";
import type { Rotation } from "@/lib/challenges/rotation";
import { RotatingMissions } from "@/components/app/RotatingMissions";
import {
  CATEGORY_LABEL,
  DIFFICULTY_LABEL,
  claimChallenge,
  joinChallenge,
  leaveChallenge,
  type CommunityChallenge,
} from "@/lib/challenges/community";

type Community = CommunityChallenge & { myProgress: number; left: string | null; expired: boolean };
type Tab = "coach" | "communaute";

const CADENCE: Record<CoachChallenge["cadence"], string> = { daily: "Aujourd'hui", weekly: "Cette semaine", ai_progression: "Progression" };
const nf = new Intl.NumberFormat("fr-FR");

function Bar({ value, target }: { value: number; target: number }) {
  const pct = Math.round((Math.min(value, target) / Math.max(1, target)) * 100);
  return (
    <div className="fig-bar thin" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Challenges({
  userId,
  label,
  coach,
  rotation,
  community,
  tab: initial,
}: {
  userId: string;
  label: string;
  coach: CoachChallenge[];
  rotation: Rotation | null;
  community: Community[];
  tab: Tab;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [tab, setTab] = useState<Tab>(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Message affiché sous la carte cliquée : en haut de page il passait inaperçu.
  const [cardNote, setCardNote] = useState<{ id: string; text: string } | null>(null);
  const refresh = () => startTransition(() => router.refresh());

  async function join(c: Community) {
    setBusy(c.id);
    const r = await joinChallenge(createClient(), userId, c, label);
    setBusy(null);
    setNotice(r.ok ? `Tu participes à « ${c.title} ». Ta progression compte à partir de maintenant.` : "Inscription impossible. Réessaie.");
    if (r.ok) refresh();
  }
  async function leave(c: Community) {
    setBusy(c.id);
    const r = await leaveChallenge(createClient(), userId, c.id);
    setBusy(null);
    setNotice(r.ok ? `Tu as quitté « ${c.title} ».` : "Action impossible. Réessaie.");
    if (r.ok) refresh();
  }
  async function claim(c: Community) {
    setBusy(c.id);
    setCardNote(null);
    const r = await claimChallenge(createClient(), c.id);
    setBusy(null);
    if (r.ok) trackEvent("defi_valide", { type: "communaute", xp: r.xp });
    const text = r.ok
      ? r.xp > 0
        ? `Défi validé : +${r.xp} XP.`
        : "Défi validé. La récompense était déjà créditée."
      : r.pending
        ? "La validation des récompenses arrive très bientôt sur le web."
        : r.reason === "not_done"
          ? "Pas encore tout à fait. Continue !"
          : r.reason === "expired"
            ? "Ce défi est terminé sans atteindre l'objectif. Relance-le pour retenter."
            : "Validation impossible. Réessaie.";
    setCardNote({ id: c.id, text });
    if (r.ok) refresh();
  }
  /** Défi terminé sans l'objectif : on repart pour une nouvelle fenêtre. */
  async function restart(c: Community) {
    setBusy(c.id);
    setCardNote(null);
    const supabase = createClient();
    const left = await leaveChallenge(supabase, userId, c.id);
    const r = left.ok ? await joinChallenge(supabase, userId, c, label) : { ok: false };
    setBusy(null);
    setCardNote({ id: c.id, text: r.ok ? `C'est reparti pour ${c.days} jours.` : "Action impossible. Réessaie." });
    if (r.ok) refresh();
  }

  const groups = (["daily", "weekly", "ai_progression"] as const).map((k) => ({ k, items: coach.filter((c) => c.cadence === k) })).filter((g) => g.items.length > 0);

  return (
    <div className="fr">
      <nav className="g-panel seg rise" aria-label="Vue">
        <button className={tab === "coach" ? "on" : ""} onClick={() => setTab("coach")}>
          Coach
        </button>
        <button className={tab === "communaute" ? "on" : ""} onClick={() => setTab("communaute")}>
          Communauté
        </button>
      </nav>

      {notice && (
        <p className="fr-notice" role="status" onClick={() => setNotice(null)}>
          {notice}
        </p>
      )}

      {tab === "coach" && rotation && <RotatingMissions rotation={rotation} />}

      {tab === "coach" &&
        groups.map((g) => (
          <section key={g.k} className="rise">
            <div className="g-panel-head">
              <h2>{CADENCE[g.k]}</h2>
              <span className="g-mono g-muted">
                {g.items.filter((c) => c.progress >= c.target).length}/{g.items.length}
              </span>
            </div>
            <ul className="g-panel ch-list">
              {g.items.map((c) => {
                const done = c.progress >= c.target;
                return (
                  <li key={c.id} className={done ? "done" : ""}>
                    <div className="ch-top">
                      <b>{c.title}</b>
                      <span className="g-mono">
                        {done ? "✓" : `${nf.format(c.progress)}/${nf.format(c.target)} ${c.unit}`}
                      </span>
                    </div>
                    <small>{c.description}</small>
                    {!done && <Bar value={c.progress} target={c.target} />}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

      {tab === "communaute" && (
        <>
          <p className="g-muted fr-help">
            Rejoins un défi, tout le monde avance en même temps. Ta progression part de ton inscription et les XP sont
            vérifiés par AVENX.
          </p>
          <ul className="meet-list">
            {community.map((c) => {
              const mine = c.mine;
              const done = Boolean(mine && (mine.completed || c.myProgress >= c.target));
              const xp = c.rewards.filter((r) => r.kind === "xp").reduce((n, r) => n + (r.value || 0), 0);
              return (
                <li key={c.id} className={`g-panel ch-card${mine ? " in" : ""}`}>
                  <div className="ch-top">
                    <span className="ch-cat">
                      {CATEGORY_LABEL[c.category]} · {DIFFICULTY_LABEL[c.difficulty]}
                    </span>
                    {xp > 0 && <span className="ch-xp">+{xp} XP</span>}
                  </div>
                  <h3>{c.title}</h3>
                  <small>{c.description}</small>
                  {mine ? (
                    <>
                      <div className="ch-top" style={{ marginTop: 10 }}>
                        <span className="g-mono g-muted">
                          {nf.format(c.myProgress)}/{nf.format(c.target)} {c.unit}
                        </span>
                        <span className="g-mono g-muted">{mine.completed ? "Validé" : done ? "Objectif atteint" : c.left}</span>
                      </div>
                      <Bar value={c.myProgress} target={c.target} />
                    </>
                  ) : (
                    <p className="ch-meta">
                      {c.days} jours · {c.participants} participant{c.participants > 1 ? "s" : ""}
                    </p>
                  )}
                  {c.top.length > 0 && (
                    <ol className="fr-rank">
                      {c.top.slice(0, 3).map((t, i) => (
                        <li key={i} className={t.self ? "me" : ""}>
                          <span>{i + 1}</span>
                          <b>{t.self ? "Toi" : t.name}</b>
                          <em>{nf.format(t.progress)}</em>
                        </li>
                      ))}
                    </ol>
                  )}
                  <div className="meet-actions" style={{ padding: "12px 0 0" }}>
                    {!mine && (
                      <button className="g-btn gold" disabled={busy === c.id} onClick={() => join(c)}>
                        Rejoindre
                      </button>
                    )}
                    {mine && !mine.completed && done && (
                      <button className="g-btn gold" disabled={busy === c.id} onClick={() => claim(c)}>
                        {busy === c.id ? "Validation…" : "Valider le défi"}
                      </button>
                    )}
                    {mine && !mine.completed && !done && c.expired && (
                      <button className="g-btn gold" disabled={busy === c.id} onClick={() => restart(c)}>
                        Relancer
                      </button>
                    )}
                    {mine && !mine.completed && !c.expired && (
                      <button className="g-btn ghost" disabled={busy === c.id} onClick={() => leave(c)}>
                        Quitter
                      </button>
                    )}
                  </div>
                  {cardNote?.id === c.id && (
                    <p className="fr-notice" role="status" style={{ marginTop: 10 }} onClick={() => setCardNote(null)}>
                      {cardNote.text}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
