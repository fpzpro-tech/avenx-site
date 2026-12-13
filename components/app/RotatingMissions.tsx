"use client";

import { trackEvent } from "@/lib/analytics/consent";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { claimRotation, type Rotation, type RotatingMission } from "@/lib/challenges/rotation";
import { createClient } from "@/lib/supabase/client";

const nf = new Intl.NumberFormat("fr-FR");

/** Défis tournants du jour et de la semaine, avec validation vérifiée par la base. */
export function RotatingMissions({ rotation, compact = false }: { rotation: Rotation; compact?: boolean }) {
  const router = useRouter();
  const [claimed, setClaimed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [gain, setGain] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isClaimed = (m: RotatingMission) => m.claimed || claimed.has(m.key);

  async function claim(m: RotatingMission) {
    setBusy(m.key);
    const r = await claimRotation(createClient(), m).catch(() => ({ ok: false, xp: 0, reason: "error" }));
    setBusy(null);
    if (!r.ok) {
      setNotice(
        r.reason === "not_done"
          ? "Pas encore tout à fait. Ta dernière séance est peut-être encore en route : réessaie dans un instant."
          : r.reason === "limit"
            ? "Tu as déjà validé tous les défis de cette période."
            : r.reason === "pending"
              ? "La validation des nouveaux défis arrive très bientôt."
              : "Validation impossible. Réessaie.",
      );
      return;
    }
    setClaimed((s) => new Set(s).add(m.key));
    trackEvent("defi_valide", { type: m.cadence === "daily" ? "defi_du_jour" : "defi_de_la_semaine", xp: r.xp });
    if (r.xp > 0) {
      setGain(r.xp);
      setTimeout(() => setGain(null), 1400);
    }
    router.refresh();
  }

  const groups = [
    { k: "daily" as const, title: compact ? "Défis du jour" : "Aujourd'hui", items: rotation.daily, reset: `Nouveaux dans ${rotation.hoursToReset} h` },
    {
      k: "weekly" as const,
      title: compact ? "Défis de la semaine" : "Cette semaine",
      items: rotation.weekly,
      reset: rotation.daysToReset <= 1 ? "Nouveaux lundi" : `Nouveaux dans ${rotation.daysToReset} j`,
    },
  ];

  return (
    <>
      {notice && (
        <p className="fr-notice" role="status" onClick={() => setNotice(null)}>
          {notice}
        </p>
      )}
      {groups.map((g) => (
        <section key={g.k} className="rise">
          <div className="g-panel-head">
            <h2>{g.title}</h2>
            {compact && g.k === "daily" ? (
              <Link href="/app/defis" className="g-link g-mono">
                {g.reset} ›
              </Link>
            ) : (
              <span className="g-mono g-muted">{g.reset}</span>
            )}
          </div>
          <ul className="quests">
            {g.items.map((m) => {
              const done = m.progress >= m.target;
              const got = isClaimed(m);
              const ratio = Math.min(1, m.progress / Math.max(1, m.target));
              return (
                <li key={m.key} className={`g-panel quest mission${got ? " claimed" : ""}`}>
                  <span className={`quest-icon${g.k === "weekly" ? " gold" : " violet"}`}>
                    <span>{got ? "✓" : g.k === "weekly" ? "★" : "⚡"}</span>
                  </span>
                  <span>
                    <strong>{m.title}</strong>
                    <p>{m.description}</p>
                    <span className="mission-bar" aria-hidden="true">
                      <i style={{ width: `${ratio * 100}%` }} />
                    </span>
                    <small className="mission-kind" style={{ marginTop: 4 }}>
                      {nf.format(m.progress)} / {nf.format(m.target)} {m.unit}
                    </small>
                  </span>
                  {got ? (
                    <span className="g-tag">Validé</span>
                  ) : done ? (
                    <button className="g-btn gold mission-claim" onClick={() => claim(m)} disabled={busy === m.key}>
                      {busy === m.key ? "…" : `+${m.xp} XP`}
                    </button>
                  ) : (
                    <Link href="/app/seance" className="g-tag g-xp">
                      +{m.xp} XP
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {gain && <div className="live-toast">+{gain} XP</div>}
    </>
  );
}
