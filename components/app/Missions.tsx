"use client";

import { trackEvent } from "@/lib/analytics/consent";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { claimMission, type Mission } from "@/lib/game/competition";
import { createClient } from "@/lib/supabase/client";

const nf = new Intl.NumberFormat("fr-FR");

export function Missions({ userId, missions }: { userId: string; missions: Mission[] }) {
  const router = useRouter();
  const [list, setList] = useState(missions);
  const [busy, setBusy] = useState<string | null>(null);
  const [gain, setGain] = useState<number | null>(null);

  async function claim(m: Mission) {
    setBusy(m.id);
    const ok = await claimMission(createClient(), userId, m).catch(() => false);
    setBusy(null);
    if (!ok) return;
    setList((l) => l.map((x) => (x.id === m.id ? { ...x, claimed: true } : x)));
    trackEvent("defi_valide", { type: "mission", xp: m.rewardXp });
    setGain(m.rewardXp);
    setTimeout(() => setGain(null), 1400);
    router.refresh();
  }

  if (!list.length) return null;
  const open = list.filter((m) => !m.claimed).length;

  return (
    <section className="rise">
      <div className="g-panel-head">
        <h2>Missions</h2>
        <Link href="/app/defis" className="g-link g-mono">
          {open ? `${open} en cours` : "Toutes réussies"} · tous les défis ›
        </Link>
      </div>
      <ul className="quests">
        {list.map((m) => {
          const done = m.progress >= m.target;
          const ratio = Math.min(1, m.progress / Math.max(1, m.target));
          return (
            <li key={m.id} className={`g-panel quest mission${m.claimed ? " claimed" : ""}`}>
              <span className={`quest-icon${m.type === "weekly" ? " gold" : " violet"}`}>
                <span>{m.claimed ? "✓" : m.type === "weekly" ? "★" : "⚡"}</span>
              </span>
              <span>
                <small className="mission-kind">{m.type === "weekly" ? "Hebdo" : "Du jour"}</small>
                <strong>{m.title}</strong>
                <span className="mission-bar" aria-hidden="true">
                  <i style={{ width: `${ratio * 100}%` }} />
                </span>
                <p>
                  {nf.format(m.progress)} / {nf.format(m.target)}
                  {m.metric === "reps" ? " répétitions" : m.target > 1 ? " séances" : " séance"}
                </p>
              </span>
              {m.claimed ? (
                <span className="g-tag">Récupérée</span>
              ) : done ? (
                <button className="g-btn gold mission-claim" onClick={() => claim(m)} disabled={busy === m.id}>
                  {busy === m.id ? "…" : `+${m.rewardXp} XP`}
                </button>
              ) : (
                <Link href="/app/seance" className="g-tag g-xp">
                  +{m.rewardXp} XP
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {gain && <div className="live-toast">+{gain} XP</div>}
    </section>
  );
}
