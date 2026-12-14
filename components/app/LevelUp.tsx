"use client";

import { trackEvent } from "@/lib/analytics/consent";
import { haptic } from "@/lib/native/client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { RankEmblem } from "@/components/game/RankEmblem";
import { SceneDecor } from "@/components/game/SceneDecor";
import { stageFor, stageImage, nextStage, type Gender } from "@/lib/avatar/body";
import { decorChanges } from "@/lib/game/decor";
import { rankForLevel } from "@/lib/game/levels";

const KEY = "avenx_level_seen";
const DELAY_MS = 900;

type Jump = { from: number; to: number };

function readSeen(userId: string): number | null {
  try {
    const v = Number(localStorage.getItem(`${KEY}:${userId}`));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}
function writeSeen(userId: string, level: number) {
  try {
    localStorage.setItem(`${KEY}:${userId}`, String(level));
  } catch {}
}

/**
 * Pop-up de passage de level, montée une fois dans le layout de /app.
 * Le dernier niveau « vu » est gardé sur l'appareil : dès que le niveau affiché le dépasse
 * (fin de séance, défi, mission… tous font un router.refresh), la célébration se lance.
 * Au tout premier passage sur un appareil, on retient le niveau sans rien afficher.
 */
export function LevelUp({ userId, level, gender }: { userId: string; level: number; gender: Gender | null }) {
  const [jump, setJump] = useState<Jump | null>(null);

  useEffect(() => {
    const seen = readSeen(userId);
    if (seen === null || level < seen) {
      writeSeen(userId, level);
      return;
    }
    if (level === seen) return;
    const t = setTimeout(() => {
      writeSeen(userId, level);
      setJump({ from: seen, to: level });
      trackEvent("level_up", { level, character: rankForLevel(level).name });
      haptic("success");
    }, DELAY_MS);
    return () => clearTimeout(t);
  }, [userId, level]);

  if (!jump) return null;
  return createPortal(<Celebration jump={jump} gender={gender} onClose={() => setJump(null)} />, document.body);
}

function Celebration({ jump, gender, onClose }: { jump: Jump; gender: Gender | null; onClose: () => void }) {
  const { from, to } = jump;
  const [shown, setShown] = useState(from);
  const [slam, setSlam] = useState(false);

  const rank = rankForLevel(to);
  const newRank = rankForLevel(from).name !== rank.name;
  const oldStage = stageFor(from);
  const stage = stageFor(to);
  const newStage = oldStage.n !== stage.n;
  const next = nextStage(to);
  const before = stageImage(gender, from, "buste");
  const after = stageImage(gender, to, "buste");
  const changes = decorChanges(from, to);

  // Compteur : les niveaux défilent, puis le dernier « tombe » avec l'onde de choc.
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const steps = reduce ? 1 : Math.min(6, to - from);
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let i = 1; i <= steps; i++) {
      const value = i === steps ? to : from + Math.round(((to - from) * i) / steps);
      timers.push(
        setTimeout(() => {
          setShown(value);
          if (i === steps) {
            setSlam(true);
            try {
              navigator.vibrate?.([25, 40, 90]);
            } catch {}
          }
        }, reduce ? 0 : 650 + (i - 1) * 170),
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [from, to]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className={`lu ${slam ? "slam" : ""}`} role="dialog" aria-modal="true" aria-label={`Niveau ${to} atteint`} style={{ ["--rank" as string]: rank.color }}>
      <div className="lu-rays" aria-hidden />
      <div className="lu-burst" aria-hidden>
        {Array.from({ length: 18 }).map((_, k) => (
          <i key={k} style={{ ["--a" as string]: `${k * 20}deg`, ["--d" as string]: `${110 + (k % 3) * 45}px` }} />
        ))}
      </div>

      <div className="lu-card">
        <p className="lu-kicker">Level up</p>
        <div className="lu-level" aria-live="polite">
          <span className="lu-level-label">Niveau</span>
          <b key={shown} className="lu-num">
            {shown}
          </b>
          <i className="lu-wave" aria-hidden />
        </div>
        <p className="lu-sub">
          {newRank ? (
            <>
              Nouveau rang débloqué : <b>{rank.name}</b>
            </>
          ) : (
            <>
              {rank.name} · niv. {from} → {to}
            </>
          )}
        </p>

        <div className={`lu-scene ${newStage ? "evolve" : ""}`}>
          {after ? (
            <>
              {newStage && before && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="lu-body old" src={before} alt="" />
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="lu-body new" src={after} alt={`Ton personnage, forme ${stage.n} sur 5`} />
            </>
          ) : (
            <span className="lu-emblem">
              <RankEmblem rank={rank} size={120} />
            </span>
          )}
          <SceneDecor level={to} highlight className="lu-decor" />
          {newRank && (
            <span className="lu-rank-badge">
              <RankEmblem rank={rank} size={46} />
            </span>
          )}
          {newStage && <span className="lu-flash" aria-hidden />}
        </div>

        <ul className="lu-changes">
          {newStage && (
            <li className="gold">
              Ton personnage évolue : forme {stage.n}/5, <b>{stage.name}</b>
            </li>
          )}
          {changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
          {!newStage && next && <li className="dim">Prochaine forme du personnage au niv. {next.from}</li>}
        </ul>

        <div className="lu-actions">
          <button type="button" className="g-btn gold block" onClick={onClose} autoFocus>
            Continuer
          </button>
          <Link href="/app/profil" className="g-link g-mono" onClick={onClose}>
            Voir mon décor ›
          </Link>
        </div>
      </div>
    </div>
  );
}
