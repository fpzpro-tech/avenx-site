"use client";

import { trackEvent } from "@/lib/analytics/consent";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ProgramItem, ProgramSession } from "@/lib/training/generate";
import { estimateMinutes, LIBRARY, slug, tempoHelp, tempoOf } from "@/lib/training/session";
import { SWAP_REASONS, swapDose, swapOptions, type SwapAvoid, type SwapPick, type SwapReason } from "@/lib/training/swap";
import { blockAt, blocksOf, chainsToNext } from "@/lib/training/superset";
import { EXERCISE_BY_ID } from "@/lib/training/exercises";
import { safeFor } from "@/lib/training/generate";
import {
  bestOf,
  flushPending,
  loadLive,
  loadLocalBests,
  loadPending,
  rememberBests,
  saveWorkout,
  storeLive,
  loadRest,
  storeRest,
  storePending,
  summarize,
  XP_COMPLETED,
  XP_PER_SET,
  XP_RECORD,
  XP_SETS_MAX,
  type PreviousBest,
  type WorkoutLog,
} from "@/lib/training/live";
import { createClient } from "@/lib/supabase/client";
import { PostWorkoutFeedback } from "./PostWorkoutFeedback";
import { PremiumGate } from "./PremiumGate";
import { NumberInput } from "./NumberInput";
import { haptic } from "@/lib/native/client";

type Props = {
  userId: string;
  gymId: string | null;
  programId: string | null;
  session: ProgramSession;
  previous: PreviousBest;
  equipment: string[];
  level: string | null;
  /** Ressenti et adaptation du programme : Premium. */
  premium?: boolean;
  /** Date du jour à Paris (« Mardi 1er décembre »), calculée côté serveur. */
  today?: string;
  /** Zones sensibles et gênes du bilan : un remplaçant ne doit pas les solliciter. */
  avoid?: SwapAvoid;
};

const firstNumber = (reps: string) => {
  const n = parseInt(reps, 10);
  return Number.isFinite(n) ? n : 10;
};

function fresh(p: Props): WorkoutLog {
  return {
    key: `${p.programId ?? "libre"}:${p.session.sessionId}`,
    programId: p.programId,
    sessionId: p.session.sessionId,
    focus: p.session.focus,
    startedAt: Date.now(),
    started: false,
    warmupDone: p.session.warmup.length === 0,
    exercises: p.session.mainBlock.map((it) => ({
      exerciseId: it.exerciseId,
      name: it.name,
      plan: it,
      sets: Array.from({ length: it.sets }, () => ({ kg: it.kg ?? null, reps: firstNumber(it.reps), done: false })),
    })),
  };
}

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.18, 0.36].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = i === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0.18, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.15);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.16);
    });
  } catch {
    // pas de son disponible
  }
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;
const hmmss = (s: number) =>
  s >= 3600
    ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
    : mmss(s);
const restLabel = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ""}` : `${s} s`);

export function LiveSession(props: Props) {
  const { userId, gymId, session } = props;
  const router = useRouter();
  const [log, setLog] = useState<WorkoutLog>(() => fresh(props));
  const [current, setCurrent] = useState(0);
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [toast, setToast] = useState<string | null>(null);
  const [result, setResult] = useState<(ReturnType<typeof summarize> & { saved: boolean }) | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [swap, setSwap] = useState<SwapReason | null>(null);
  const [swapQ, setSwapQ] = useState("");
  const restored = useRef(false);

  // Meilleures séries connues : serveur + téléphone.
  const previous = useMemo<PreviousBest>(() => ({ ...props.previous }), [props.previous]);
  const [localBests, setLocalBests] = useState<PreviousBest>({});

  // Reprise d'une séance interrompue et envoi des séances en attente.
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const saved = loadLive();
    const r = loadRest();
    const key = `${props.programId ?? "libre"}:${session.sessionId}`;
    queueMicrotask(() => {
      if (saved && saved.key === key && Date.now() - saved.startedAt < 6 * 3600 * 1000) {
        setLog(saved);
        if (r && r.until > Date.now()) setRest(r);
      }
      setLocalBests(loadLocalBests());
    });
    const supabase = createClient();
    flushPending(supabase).catch(() => {});
    const online = () => flushPending(supabase).catch(() => {});
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [props.programId, session.sessionId]);

  useEffect(() => {
    storeLive(result ? null : log);
  }, [log, result]);
  useEffect(() => {
    if (restored.current) storeRest(rest);
  }, [rest]);

  // Horloge (chrono de séance et minuteur de repos).
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const restLeft = rest ? Math.ceil((rest.until - now) / 1000) : 0;
  useEffect(() => {
    if (rest && restLeft <= 0) {
      navigator.vibrate?.([200, 100, 200]);
      beep();
      queueMicrotask(() => setRest(null));
    }
  }, [rest, restLeft]);

  const best = useCallback(
    (id: string) => {
      const a = previous[id];
      const b = localBests[id];
      if (!a) return b;
      if (!b) return a;
      return a.date >= b.date ? a : b;
    },
    [previous, localBests],
  );

  const ex = log.exercises[current];
  const plan = ex?.plan ?? session.mainBlock[current];
  // Consignes de chaque exercice du journal (un exercice remplacé porte la sienne) : elles disent qui est en superset.
  const plans = useMemo<ProgramItem[]>(
    () =>
      log.exercises.map(
        (e, i) => e.plan ?? session.mainBlock[i] ?? { exerciseId: e.exerciseId, name: e.name, sets: e.sets.length, reps: "10", restSeconds: 90 },
      ),
    [log.exercises, session.mainBlock],
  );
  const block = blockAt(plans, current);
  const inSuperset = block.end > block.start;
  const chained = chainsToNext(plans, current);
  const total = log.exercises.reduce((n, e) => n + e.sets.length, 0);
  const done = log.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const started = log.started !== false;
  const elapsed = started ? Math.max(0, Math.floor((now - log.startedAt) / 1000)) : 0;
  const estimate = useMemo(() => session.estimatedMinutes || estimateMinutes(session), [session]);

  function update(setIdx: number, change: Partial<WorkoutLog["exercises"][number]["sets"][number]>) {
    setLog((l) => ({
      ...l,
      exercises: l.exercises.map((e, i) =>
        i !== current ? e : { ...e, sets: e.sets.map((s, j) => (j === setIdx ? { ...s, ...change } : s)) },
      ),
    }));
  }

  function validate(setIdx: number) {
    const s = ex.sets[setIdx];
    if (s.done) {
      update(setIdx, { done: false });
      return;
    }
    haptic();
    // La charge saisie se propage aux séries suivantes encore vides.
    const next: WorkoutLog = {
      ...log,
      exercises: log.exercises.map((e, i) =>
        i !== current
          ? e
          : {
              ...e,
              sets: e.sets.map((x, j) =>
                j === setIdx ? { ...x, done: true } : j > setIdx && !x.done && x.kg === null ? { ...x, kg: s.kg } : x,
              ),
            },
      ),
    };
    setLog(next);
    // Première série validée : c'est là que la séance démarre vraiment (ouvrir l'écran ne suffit pas).
    if (!log.exercises.some((e) => e.sets.some((x) => x.done))) {
      trackEvent("seance_demarree", { type: props.programId ? "programme" : "perso" });
    }
    setToast(`+${XP_PER_SET} XP`);
    setTimeout(() => setToast(null), 1200);
    // Dernière série de la séance : on passe directement au bilan (XP + ressenti).
    if (next.exercises.every((e) => e.sets.every((x) => x.done))) {
      finish(next);
      return;
    }
    const open = (k: number) => next.exercises[k]?.sets.some((x) => !x.done) ?? false;
    if (inSuperset) {
      // Superset : on enchaîne sur l'exercice suivant du groupe, sans repos.
      for (let k = current + 1; k <= block.end; k++) {
        if (open(k)) {
          setCurrent(k);
          setToast(`Enchaîne : ${next.exercises[k].name}`);
          setTimeout(() => setToast(null), 1400);
          return;
        }
      }
      // Fin du tour : repos (celui du dernier exercice du superset), puis on repart du premier exercice qui a encore des séries.
      const last = plans[block.end];
      const secs = last?.restSeconds ?? plan?.restSeconds ?? 90;
      setRest({ until: Date.now() + secs * 1000, total: secs });
      for (let k = block.start; k <= block.end; k++) {
        if (open(k)) {
          setCurrent(k);
          return;
        }
      }
      // Superset terminé : exercice suivant après le groupe.
      const i = next.exercises.findIndex((_, k) => k > block.end && open(k));
      const j = i >= 0 ? i : next.exercises.findIndex((_, k) => open(k));
      if (j >= 0) setCurrent(j);
      return;
    }
    const secs = plan?.restSeconds ?? 90;
    setRest({ until: Date.now() + secs * 1000, total: secs });
    if (next.exercises[current].sets.every((x) => x.done)) {
      const i = next.exercises.findIndex((e, k) => k > current && e.sets.some((x) => !x.done));
      const j = i >= 0 ? i : next.exercises.findIndex((e) => e.sets.some((x) => !x.done));
      if (j >= 0) setCurrent(j);
    }
  }

  /** Remplace l'exercice en cours. Les séries déjà faites restent sur l'ancien exercice. */
  function replaceWith(next: SwapPick) {
    if (!ex || !plan) return;
    const item = swapDose(plan, next, props.level);
    const left = ex.sets.filter((x) => !x.done).length || 1;
    const fresh = {
      exerciseId: next.id,
      name: next.name,
      plan: item,
      sets: Array.from({ length: left }, () => ({ kg: null, reps: firstNumber(item.reps), done: false })),
    };
    const kept = ex.sets.filter((x) => x.done);
    setLog((l) => {
      const list = l.exercises.map((e, i) => ({ ...e, plan: e.plan ?? session.mainBlock[i] }));
      if (kept.length) list.splice(current, 1, { ...list[current], sets: kept }, fresh);
      else list.splice(current, 1, fresh);
      return { ...l, exercises: list };
    });
    if (kept.length) setCurrent(current + 1);
    setSwap(null);
    setSwapQ("");
    setToast(`${next.name} ✓`);
    setTimeout(() => setToast(null), 1200);
  }

  function addSet() {
    setLog((l) => ({
      ...l,
      exercises: l.exercises.map((e, i) =>
        i !== current ? e : { ...e, sets: [...e.sets, { ...(e.sets.at(-1) ?? { kg: null, reps: 10 }), done: false }] },
      ),
    }));
  }

  async function finish(final: WorkoutLog = log) {
    const log = final;
    setFinishing(true);
    const prevAll: PreviousBest = { ...localBests, ...previous };
    const summary = summarize(log, prevAll);
    const input = { userId, gymId, log, summary };
    let saved = false;
    if (navigator.onLine !== false) {
      // Réseau lent ou coupé en salle : au bout de 8 s on garde la séance sur le téléphone.
      // Si l'envoi finit quand même, le renvoi plus tard ne la comptera pas deux fois.
      const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 8000));
      saved = await Promise.race([saveWorkout(createClient(), input).catch(() => false), timeout]);
    }
    if (!saved) storePending([...loadPending(), input]);
    trackEvent("seance_terminee", {
      type: props.programId ? "programme" : "perso",
      series: summary.sets,
      minutes: summary.minutes,
      records: summary.records.length,
      complete: log.exercises.every((e) => e.sets.every((x) => x.done)),
    });
    rememberBests(bestOf(log));
    storeLive(null);
    setFinishing(false);
    setRest(null);
    setResult({ ...summary, saved });
    router.refresh();
  }

  function abandon() {
    storeLive(null);
    router.push("/app/training");
  }

  if (result) {
    return (
      <section className="live-end rise">
        <p className="g-kicker gold">Mission accomplie</p>
        <h1 className="g-title live-xp">+{result.xp} XP</h1>
        <ul className="g-panel live-xp-list" aria-label="Détail de l'XP">
          <li>
            <span>Séance terminée</span>
            <b>+{XP_COMPLETED}</b>
          </li>
          <li>
            <span>
              {result.sets} série{result.sets > 1 ? "s" : ""} validée{result.sets > 1 ? "s" : ""}
            </span>
            <b>+{Math.min(XP_SETS_MAX, result.sets * XP_PER_SET)}</b>
          </li>
          {result.records.length > 0 && (
            <li>
              <span>
                {result.records.length} record{result.records.length > 1 ? "s" : ""} battu{result.records.length > 1 ? "s" : ""}
              </span>
              <b>+{result.records.length * XP_RECORD}</b>
            </li>
          )}
        </ul>
        <div className="tiles">
          <div className="g-panel tile">
            <span>Durée</span>
            <b>
              {result.minutes}
              <small>min</small>
            </b>
          </div>
          <div className="g-panel tile gold">
            <span>Séries</span>
            <b>{result.sets}</b>
          </div>
          <div className="g-panel tile green">
            <span>Volume</span>
            <b>
              {result.volume.toLocaleString("fr-FR")}
              <small>kg</small>
            </b>
          </div>
        </div>
        {result.records.length > 0 && (
          <div className="g-panel pad live-records">
            <p className="g-kicker pink">Nouveaux records</p>
            <ul>
              {result.records.map((r) => (
                <li key={r.name}>
                  <b>{r.name}</b> {r.kg ? `${r.kg} kg × ${r.reps}` : `${r.reps} reps`}
                </li>
              ))}
            </ul>
          </div>
        )}
        {props.premium === false ? (
          <PremiumGate feature="program" compact />
        ) : (
          <PostWorkoutFeedback
            userId={userId}
            programId={props.programId}
            sessionId={session.sessionId}
            completedPct={(result.sets / Math.max(1, total)) * 100}
            durationSeconds={result.minutes * 60}
            equipment={props.equipment}
            level={props.level}
          />
        )}
        <p className="g-muted">
          {result.saved
            ? "Séance enregistrée. Ton XP et ta série de jours sont à jour, aussi dans l'app iPhone."
            : "Pas de réseau : la séance est gardée sur ton téléphone et sera envoyée dès que la connexion revient."}
        </p>
        <Link href="/app" className="g-btn xl block">
          Retour à la base
        </Link>
      </section>
    );
  }

  if (!started) {
    return (
      <section className="live rise">
        <div className="live-head">
          <p className="g-kicker gold">{props.today ?? session.dayLabel}</p>
          <span className="live-est">≈ {estimate} min</span>
        </div>
        <h1 className="g-title live-title">{session.focus}</h1>
        {props.programId && props.today && !props.today.startsWith(session.dayLabel) && (
          <p className="g-muted live-plan">Séance du programme prévue le {session.dayLabel.toLowerCase()}</p>
        )}
        <div className="tiles live-brief-tiles">
          <div className="g-panel tile gold">
            <span>Durée estimée</span>
            <b>
              {estimate}
              <small>min</small>
            </b>
          </div>
          <div className="g-panel tile">
            <span>Exercices</span>
            <b>{session.mainBlock.length}</b>
          </div>
          <div className="g-panel tile green">
            <span>Séries</span>
            <b>{total}</b>
          </div>
        </div>
        <ol className="g-panel live-brief">
          {session.mainBlock.map((it, i) => {
            const t = tempoOf(it);
            const b = blockAt(session.mainBlock, i);
            const ss = b.end > b.start;
            const linked = chainsToNext(session.mainBlock, i);
            return (
              <li key={i} className={ss ? "ss" : undefined}>
                {ss && i === b.start && <p className="ss-tag">Superset {b.tag} · {b.end - b.start + 1} exercices enchaînés</p>}
                <b>{it.name}</b>
                <span>
                  {it.sets} × {it.reps}
                  {it.kg ? ` · ${it.kg} kg` : ""}
                </span>
                <small>
                  {linked ? "Enchaîné, sans repos" : ss ? `Repos du tour ${restLabel(it.restSeconds)}` : `Repos ${restLabel(it.restSeconds)}`}
                  {t ? ` · tempo ${t}` : ""}
                </small>
              </li>
            );
          })}
        </ol>
        <p className="g-muted live-brief-help">
          Le chrono démarre quand tu lances la séance. Après chaque série validée, ton temps de repos se lance tout seul
          {blocksOf(session.mainBlock).some((b) => b.end > b.start) ? " ; dans un superset, il se lance à la fin du tour." : "."}
        </p>
        <button className="g-btn xl block gold" onClick={() => setLog((l) => ({ ...l, started: true, startedAt: Date.now() }))}>
          <span className="g-key">A</span>
          Démarrer la séance
        </button>
        <button className="live-quit" onClick={abandon}>
          Plus tard
        </button>
      </section>
    );
  }

  if (!log.warmupDone) {
    return (
      <section className="live rise">
        <div className="live-head">
          <p className="g-kicker gold">Échauffement</p>
          <span className="g-mono">{mmss(elapsed)}</span>
        </div>
        <h1 className="g-title live-title">{session.focus}</h1>
        <ol className="g-panel live-warm">
          {session.warmup.map((w, i) => (
            <li key={i}>
              <b>{w.name}</b>
              <span>
                {w.sets > 1 ? `${w.sets} × ` : ""}
                {w.reps}
              </span>
              {w.notes && <small>{w.notes}</small>}
            </li>
          ))}
        </ol>
        <button className="g-btn xl block" onClick={() => setLog((l) => ({ ...l, warmupDone: true, startedAt: l.startedAt }))}>
          <span className="g-key">A</span>
          Échauffé, on attaque
        </button>
        <button className="live-quit" onClick={abandon}>
          Abandonner la séance
        </button>
      </section>
    );
  }

  const prevBest = ex ? best(ex.exerciseId) : undefined;
  const allDone = done === total;
  const cur = ex ? ex.sets.findIndex((x) => !x.done) : -1;
  const set = cur >= 0 ? ex.sets[cur] : null;
  const nextOpen = () => {
    const i = log.exercises.findIndex((e, k) => k > current && e.sets.some((x) => !x.done));
    return i >= 0 ? i : Math.min(current + 1, log.exercises.length - 1);
  };

  return (
    <section className="live">
      <div className="live-head">
        <p className="g-kicker gold">
          {session.focus}
        </p>
        <span className="live-clock" role="timer" aria-label="Durée de la séance">
          <b className="g-mono">{hmmss(elapsed)}</b>
          <small>/ ≈ {estimate} min</small>
        </span>
      </div>
      <div className="live-progress" aria-label={`${done} séries sur ${total}`}>
        <i style={{ width: `${(done / Math.max(1, total)) * 100}%` }} />
      </div>

      <div className="live-steps" role="tablist" aria-label="Exercices">
        {log.exercises.map((e, i) => {
          const complete = e.sets.every((s) => s.done);
          const b = blockAt(plans, i);
          return (
            <button
              key={i}
              role="tab"
              aria-selected={i === current}
              aria-label={b.end > b.start ? `Superset ${b.tag}, ${e.name}` : e.name}
              className={`${i === current ? "on" : ""}${complete ? " ok" : ""}${b.end > b.start ? " ss" : ""}`}
              onClick={() => setCurrent(i)}
            >
              {complete ? "✓" : i + 1}
            </button>
          );
        })}
      </div>

      {ex && (
        <article className="g-panel live-card g-bracket">
          <p className="g-kicker">
            Exercice {current + 1}/{log.exercises.length} · objectif {plan?.sets ?? ex.sets.length}×{plan?.reps ?? "10"}
          </p>
          <h1 className="live-title">{ex.name}</h1>
          {inSuperset && (
            <div className="live-ss">
              <p>
                Superset {block.tag} · {chained ? "enchaîne sans repos" : `repos ${restLabel(plans[block.end]?.restSeconds ?? 90)} après le tour`}
              </p>
              <ol aria-label={`Exercices du superset ${block.tag}`}>
                {log.exercises.slice(block.start, block.end + 1).map((e, k) => {
                  const i = block.start + k;
                  const complete = e.sets.every((x) => x.done);
                  return (
                    <li key={i} className={i === current ? "on" : complete ? "ok" : undefined}>
                      <button onClick={() => setCurrent(i)}>
                        {complete ? "✓ " : ""}
                        {e.name} · {e.sets.filter((x) => x.done).length}/{e.sets.length}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
          <div className="live-chips">
            <span>{chained ? "Pas de repos : enchaîne" : `Repos ${restLabel(plan?.restSeconds ?? 90)}`}</span>
            {plan && tempoOf(plan) && <span>Tempo {tempoOf(plan)}</span>}
          </div>
          {plan && tempoOf(plan) && <p className="live-tempo">{tempoHelp(tempoOf(plan)!)}</p>}

          {cur >= 0 && set ? (
            <div className="live-focus">
              <div className="live-dots" aria-hidden>
                {ex.sets.map((x, j) => (
                  <i key={j} className={x.done ? "ok" : j === cur ? "on" : ""} />
                ))}
              </div>
              <p className="live-setno">
                Série <b>{cur + 1}</b> / {ex.sets.length}
              </p>
              <p className="live-prev">
                {prevBest
                  ? `Dernière fois : ${prevBest.kg ? `${prevBest.kg} kg × ` : ""}${prevBest.reps} reps`
                  : "Première fois : choisis une charge où tu gardes 2 répétitions en réserve."}
              </p>
              <div className="live-steppers">
                <div className="live-stepper">
                  <span>Répétitions</span>
                  <div>
                    <button onClick={() => update(cur, { reps: Math.max(0, set.reps - 1) })} aria-label="Une répétition de moins">
                      −
                    </button>
                    <NumberInput aria-label="Répétitions" max={999} value={set.reps} onChange={(v) => v !== null && update(cur, { reps: v })} />
                    <button onClick={() => update(cur, { reps: Math.min(999, set.reps + 1) })} aria-label="Une répétition de plus">
                      +
                    </button>
                  </div>
                </div>
                <div className="live-stepper">
                  <span>Charge (kg)</span>
                  <div>
                    <button
                      onClick={() => update(cur, { kg: set.kg ? Math.max(0, +(set.kg - 2.5).toFixed(1)) || null : null })}
                      aria-label="2,5 kg de moins"
                    >
                      −
                    </button>
                    <NumberInput
                      decimal
                      allowEmpty
                      max={999}
                      aria-label="Charge en kg"
                      placeholder={prevBest?.kg ? String(prevBest.kg) : "PDC"}
                      value={set.kg}
                      onChange={(v) => update(cur, { kg: v })}
                    />
                    <button onClick={() => update(cur, { kg: +((set.kg ?? 0) + 2.5).toFixed(1) })} aria-label="2,5 kg de plus">
                      +
                    </button>
                  </div>
                </div>
              </div>
              <button className="g-btn xl block gold live-validate" onClick={() => validate(cur)} disabled={finishing}>
                <span className="g-key">A</span>
                {finishing ? "Enregistrement…" : `Valider la série ${cur + 1}`}
              </button>
            </div>
          ) : (
            <div className="live-focus">
              <p className="live-setno">Exercice terminé ✓</p>
              {current < log.exercises.length - 1 && (
                <button className="g-btn xl block gold" onClick={() => setCurrent(nextOpen())}>
                  Exercice suivant →
                </button>
              )}
            </div>
          )}

          {ex.sets.some((x) => x.done) && (
            <ol className="live-donelist" aria-label="Séries validées">
              {ex.sets.map((x, j) =>
                x.done ? (
                  <li key={j}>
                    <span>Série {j + 1}</span>
                    <b>
                      {x.reps} reps{x.kg ? ` · ${x.kg} kg` : ""}
                    </b>
                    <button onClick={() => update(j, { done: false })} aria-label={`Refaire la série ${j + 1}`}>
                      ↺
                    </button>
                  </li>
                ) : null,
              )}
            </ol>
          )}

          {swap && cur >= 0 && (
            <div className="live-swap" role="dialog" aria-label={`Remplacer ${ex.name}`}>
              <p className="g-kicker gold">Remplacer {ex.name}</p>
              <div className="live-swap-why" role="radiogroup" aria-label="Pourquoi ?">
                {SWAP_REASONS.map((r) => (
                  <button key={r.key} role="radio" aria-checked={swap === r.key} className={swap === r.key ? "on" : ""} onClick={() => setSwap(r.key)}>
                    {r.label}
                  </button>
                ))}
              </div>
              {(() => {
                const opts = swapOptions(
                  { exerciseId: ex.exerciseId, slot: plan?.slot },
                  props.equipment,
                  props.level,
                  props.avoid ?? null,
                  swap,
                  log.exercises.map((e) => e.exerciseId),
                );
                return opts.length ? (
                  <ul className="live-swap-list">
                    {opts.map((o) => (
                      <li key={o.exercise.id}>
                        <button onClick={() => replaceWith(o.exercise)}>
                          <b>{o.exercise.name}</b>
                          <small>
                            {o.tag} · {o.gear}
                          </small>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="g-muted">Pas de suggestion sûre avec ton matériel pour cet exercice : choisis-en un toi-même ci-dessous.</p>
                );
              })()}
              <div className="live-swap-search">
                <input
                  value={swapQ}
                  onChange={(e) => setSwapQ(e.target.value.slice(0, 60))}
                  placeholder="Autre exercice : cherche ou écris son nom"
                  aria-label="Chercher un autre exercice"
                />
                {swapQ.trim().length >= 2 && (
                  <ul className="live-swap-list">
                    {LIBRARY.filter(
                      (e) =>
                        e.id !== ex.exerciseId &&
                        e.name.toLowerCase().includes(swapQ.trim().toLowerCase()) &&
                        safeFor(e.id, props.avoid?.limitations ?? [], props.avoid?.exclude ?? []),
                    )
                      .slice(0, 5)
                      .map((e) => (
                        <li key={e.id}>
                          <button onClick={() => replaceWith(EXERCISE_BY_ID.get(e.id)!)}>
                            <b>{e.name}</b>
                          </button>
                        </li>
                      ))}
                    {swapQ.trim().length >= 3 && (
                      <li>
                        <button onClick={() => replaceWith({ id: `perso-${slug(swapQ)}`, name: swapQ.trim(), needs: [] })}>
                          <b>+ Faire « {swapQ.trim()} »</b>
                          <small>Exercice perso</small>
                        </button>
                      </li>
                    )}
                  </ul>
                )}
              </div>
              {swap === "pain" && (
                <p className="g-muted live-swap-note">Si la douleur est vive ou revient, arrête l&apos;exercice plutôt que de le remplacer.</p>
              )}
              <button
                className="live-quit"
                onClick={() => {
                  setSwap(null);
                  setSwapQ("");
                }}
              >
                Garder {ex.name}
              </button>
            </div>
          )}

          <div className="live-tools">
            <button onClick={addSet}>+1 série</button>
            {cur >= 0 && !swap && <button onClick={() => setSwap("prefer")}>Remplacer</button>}
            {current < log.exercises.length - 1 && <button onClick={() => setCurrent(current + 1)}>Passer l&apos;exercice</button>}
          </div>
        </article>
      )}

      {done > 0 && !allDone && (
        <button className="g-btn ghost block" onClick={() => finish()} disabled={finishing}>
          {finishing ? "Enregistrement…" : `Terminer maintenant (${done}/${total} séries)`}
        </button>
      )}
      <button className="live-quit" onClick={abandon}>
        Abandonner la séance
      </button>

      {toast && <div className="live-toast">{toast}</div>}

      {rest && restLeft > 0 && (
        <div className="live-rest" role="timer" aria-live="polite">
          <p className="g-kicker">Repos</p>
          <div className="live-ring" style={{ ["--p" as string]: `${(restLeft / rest.total) * 100}%` }}>
            <b>{mmss(restLeft)}</b>
          </div>
          {ex && (
            <p className="live-next">
              Ensuite : {ex.name}
              {(() => {
                const n = ex.sets.findIndex((x) => !x.done);
                return n >= 0
                  ? ` · série ${n + 1}/${ex.sets.length} · ${ex.sets[n].reps} reps${ex.sets[n].kg ? ` à ${ex.sets[n].kg} kg` : ""}`
                  : "";
              })()}
            </p>
          )}
          {plan && tempoOf(plan) && (
            <p className="g-muted live-next">
              Tempo {tempoOf(plan)} : {tempoHelp(tempoOf(plan)!)}
            </p>
          )}
          <div className="gm-actions">
            <button className="g-btn ghost" onClick={() => setRest({ ...rest, until: rest.until - 15000 })}>
              −15 s
            </button>
            <button className="g-btn ghost" onClick={() => setRest({ ...rest, until: rest.until + 15000, total: rest.total + 15 })}>
              +15 s
            </button>
            <button className="g-btn gold" onClick={() => setRest(null)}>
              Passer
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
