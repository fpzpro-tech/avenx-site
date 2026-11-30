"use client";

import { useState } from "react";
import { Bar } from "@/components/game/Bar";
import { RankEmblem } from "@/components/game/RankEmblem";
import { StatRadar, type Stat } from "@/components/game/StatRadar";
import { RANKS } from "@/lib/game/levels";

type Trophy = { name: string; desc: string; rarity: string; unlocked: boolean; progress?: string };

const RARITY: Record<string, string> = {
  commun: "#9fb3d1",
  rare: "#22d3ee",
  épique: "#a78bfa",
  légendaire: "#f5d76e",
  mythique: "#ff2e88",
};

function TrophyIcon({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 8h18v10a9 9 0 0 1-18 0z" fill={`${color}22`} />
      <path d="M15 12H8v3a7 7 0 0 0 7 7M33 12h7v3a7 7 0 0 1-7 7M24 27v7M17 40h14l-2-6H19z" />
    </svg>
  );
}

export function ProfileTabs({ stats, level, trophies }: { stats: Stat[]; level: number; trophies: Trophy[] }) {
  const [tab, setTab] = useState<"stats" | "rangs" | "trophees">("stats");
  const unlocked = trophies.filter((t) => t.unlocked).length;

  return (
    <section className="g-panel pad">
      <div className="tabs" role="tablist" aria-label="Fiche du personnage">
        {(
          [
            ["stats", "Stats"],
            ["rangs", "Rangs"],
            ["trophees", "Trophées"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      <div role="tabpanel" style={{ marginTop: 16 }}>
        {tab === "stats" && (
          <div style={{ display: "grid", gap: 16 }}>
            <StatRadar stats={stats} />
            <div className="sliders">
              {stats.map((s) => (
                <div key={s.label} className="slider-row">
                  <span>{s.label}</span>
                  <Bar ratio={s.value / 100} label={s.label} tone="green" />
                  <b>{s.value}</b>
                </div>
              ))}
            </div>
            <p className="g-mono g-muted">
              Estimation de départ, calculée à partir de ton niveau, de tes séances et de ta régularité. Elle
              s&apos;affinera avec tes charges et tes records.
            </p>
          </div>
        )}

        {tab === "rangs" && (
          <ol className="ranks">
            {RANKS.map((r) => {
              const state = level >= r.from ? (RANKS.filter((x) => level >= x.from).at(-1)?.name === r.name ? "on" : "done") : "";
              return (
                <li key={r.name} className={state} style={{ ["--rank" as string]: r.color }}>
                  <RankEmblem rank={r} size={44} />
                  <span>
                    <strong>{r.name}</strong>
                    <span className="g-mono g-muted">Niv. {r.from} à {r.from + 9}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {tab === "trophees" && (
          <>
            <p className="g-mono g-muted" style={{ marginBottom: 10 }}>
              {unlocked} / {trophies.length} débloqués
            </p>
            <ul className="trophies">
              {trophies.map((t) => (
                <li key={t.name} className={`trophy${t.unlocked ? "" : " off"}`}>
                  <TrophyIcon color={RARITY[t.rarity] ?? "#9fb3d1"} />
                  <strong>{t.name}</strong>
                  <small>{t.desc}</small>
                  {!t.unlocked && t.progress && <small className="g-mono">{t.progress}</small>}
                  <em style={{ color: RARITY[t.rarity] }}>{t.rarity}</em>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
