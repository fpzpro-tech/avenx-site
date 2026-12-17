"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SLOT_LABEL } from "@/lib/training/exercises";
import {
  alternativesFor,
  generateProgram,
  type ProgramItem,
  type ProgramSession,
  type CoachInput,
  type WeeklyProgram,
} from "@/lib/training/generate";
import { createClient } from "@/lib/supabase/client";
import { placeSessions } from "@/lib/training/calendar";
import { DAY_NAMES, DAY_SHORT } from "@/lib/training/session";
import { blockAt, canLink, chainsToNext, normalizeSupersets, SUPERSET_MAX, toggleLink } from "@/lib/training/superset";

type Props = {
  userId: string;
  goal: string | null;
  /** Tous les objectifs (3 au maximum), le principal en premier. */
  goals?: string[];
  level: string | null;
  sessionsPerWeek: number | null;
  equipment: string[];
  /** Résultat du bilan de forme (null tant que le bilan n'est pas fait). */
  coach: CoachInput | null;
  /** Programme existant (web ou natif), déjà normalisé. */
  current: { id: string; weekNumber: number; web: boolean; note?: string; sessions: ProgramSession[]; raw: unknown } | null;
  /** Formule gratuite : programme standard, sans bilan ni modification. */
  premium?: boolean;
  /** Semaine en cours à Paris (numéros des jours, libellés « Mardi 1er décembre »), calculée côté serveur. */
  week?: { today: number; dom: number[]; labels: string[] };
  /** Séance à ouvrir : celle du jour. */
  startDay?: number;
};

const fmtRest = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ""}` : `${s} s`);

export function ProgramEditor({ userId, goal, goals, level, sessionsPerWeek, equipment, coach, current, premium = true, week, startDay = 0 }: Props) {
  const lock = (href: string, f: string) => (premium ? href : `/app/premium?f=${f}`);
  const star = premium ? "" : " ★";
  const router = useRouter();
  const [sessions, setSessions] = useState<ProgramSession[]>(current?.sessions ?? []);
  // Jour affiché (0 = lundi … 6 = dimanche) : toute la semaine apparaît, les jours sans séance sont des jours de repos.
  const [sel, setSel] = useState(() => {
    if (week) return week.today;
    const list = current?.sessions ?? [];
    const slotsAtStart = placeSessions(list);
    return Math.max(0, slotsAtStart.indexOf(list[Math.min(startDay, Math.max(0, list.length - 1))] ?? null));
  });
  const [editing, setEditing] = useState(false);
  const [swap, setSwap] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const slots = placeSessions(sessions);
  const slotSession = slots[sel];
  const day = slotSession ? sessions.indexOf(slotSession) : -1;
  const s = day >= 0 ? sessions[day] : null;
  const todayWd = week ? week.today : -1;
  const labelOf = (wd: number) => (week ? week.labels[wd] : DAY_NAMES[wd]);
  // Jour de repos : la séance à faire (celle du jour ou à rattraper) et la prochaine prévue.
  const toDo = sessions[Math.min(startDay, sessions.length - 1)] ?? null;
  const nextWd = [1, 2, 3, 4, 5, 6].map((k) => (sel + k) % 7).find((d) => slots[d]) ?? -1;

  async function forge() {
    setBusy(true);
    setError(null);
    const nextWeek = (current?.weekNumber ?? 0) + 1;
    const program = generateProgram({ goal, goals, level, sessionsPerWeek, equipment, weekNumber: nextWeek, coach });
    const { error } = await createClient()
      .from("ai_weekly_programs")
      .insert({ user_id: userId, week_number: nextWeek, program_json: program, generated_at: program.generatedAt });
    setBusy(false);
    if (error) {
      setError("Le programme n'a pas pu être enregistré. Réessaie.");
      return;
    }
    setSel(todayWd >= 0 ? todayWd : 0);
    setDirty(false);
    setEditing(false);
    router.refresh();
    setSessions(program.sessions);
  }

  async function save() {
    if (!current) return;
    setBusy(true);
    setError(null);
    const base = (current.raw && typeof current.raw === "object" ? current.raw : {}) as WeeklyProgram;
    const { error } = await createClient()
      .from("ai_weekly_programs")
      .update({ program_json: { ...base, sessions } })
      .eq("id", current.id);
    setBusy(false);
    if (error) {
      setError("Modifications non enregistrées. Réessaie.");
      return;
    }
    setDirty(false);
    setEditing(false);
    router.refresh();
  }

  function patch(i: number, change: Partial<ProgramItem>) {
    if (day < 0) return;
    setSessions((prev) =>
      prev.map((ses, k) =>
        k !== day ? ses : { ...ses, mainBlock: ses.mainBlock.map((it, j) => (j === i ? { ...it, ...change } : it)) },
      ),
    );
    setDirty(true);
  }

  function remove(i: number) {
    if (day < 0) return;
    setSessions((prev) =>
      prev.map((ses, k) => (k !== day ? ses : { ...ses, mainBlock: normalizeSupersets(ses.mainBlock.filter((_, j) => j !== i)) })),
    );
    setDirty(true);
  }

  /** Lie l'exercice i au suivant (superset) ou le délie. */
  function link(i: number) {
    if (day < 0) return;
    setSessions((prev) => prev.map((ses, k) => (k !== day ? ses : { ...ses, mainBlock: toggleLink(ses.mainBlock, i) })));
    setDirty(true);
  }

  if ((!current || !sessions.length) && !premium) {
    return (
      <section className="g-panel pad g-bracket rise">
        <p className="g-kicker gold">Quête principale</p>
        <h2 className="g-title" style={{ fontSize: 21, margin: "8px 0 8px" }}>
          Ton programme standard
        </h2>
        <p className="g-muted">
          {equipment.length
            ? "Une semaine d'entraînement construite selon ton objectif, ton niveau et les appareils de ta salle."
            : "Compose d'abord ta salle : le programme utilise les appareils que tu as sous la main."}
        </p>
        <div className="gm-actions" style={{ marginTop: 14 }}>
          {equipment.length ? (
            <button className="g-btn gold" onClick={forge} disabled={busy}>
              {busy ? "Création…" : "Créer ma semaine"}
            </button>
          ) : (
            <Link className="g-btn gold" href="/app/training/arsenal">
              Composer ma salle
            </Link>
          )}
          <Link className="g-btn ghost" href="/app/premium?f=program">
            Personnalisé ★
          </Link>
        </div>
        {error && <p className="gm-error">{error}</p>}
      </section>
    );
  }

  if (!current || !sessions.length) {
    return (
      <section className="g-panel pad g-bracket rise">
        <p className="g-kicker gold">Quête principale</p>
        <h2 className="g-title" style={{ fontSize: 21, margin: "8px 0 8px" }}>
          Forge ton programme
        </h2>
        <p className="g-muted">
          {coach
            ? "Ton bilan est fait. Le coach construit ta semaine selon ton niveau réel, ta récupération, tes zones sensibles et ton matériel."
            : "Avant de construire ta semaine, le coach fait le point avec toi : objectif, capacités, récupération, douleurs. Onze questions, deux minutes."}
        </p>
        <div className="gm-actions" style={{ marginTop: 14 }}>
          {coach ? (
            <button className="g-btn gold" onClick={forge} disabled={busy}>
              {busy ? "Création…" : "Créer ma semaine"}
            </button>
          ) : (
            <Link className="g-btn gold" href="/app/training/bilan">
              Faire mon bilan
            </Link>
          )}
          <Link className="g-btn ghost" href={coach ? "/app/training/bilan" : "/app/training/arsenal"}>
            {coach ? "Refaire mon bilan" : "Mon arsenal"}
          </Link>
        </div>
      </section>
    );
  }

  const canEdit = current.web && premium;

  return (
    <section className="rise prog">
      <div className="g-panel-head">
        <h2>Semaine {current.weekNumber}</h2>
        <span className="g-mono g-muted">{current.web ? "Programme salle" : "Depuis l'app iPhone"}</span>
      </div>

      {coach?.advice && (
        <p className="bilan-med" style={{ marginBottom: 12 }}>
          <b>{coach.medical ? "Avis médical conseillé" : "Conseil du coach"}</b>
          {coach.advice}
        </p>
      )}

      <div className="prog-days" role="tablist" aria-label="Jours de la semaine">
        {slots.map((ses, wd) => (
          <button
            key={wd}
            role="tab"
            aria-selected={wd === sel}
            className={`${wd === sel ? "on" : ""}${wd === todayWd ? " today" : ""}${ses ? "" : " rest"}`}
            aria-label={`${labelOf(wd)} · ${ses ? ses.focus || "Séance" : "Repos"}`}
            onClick={() => {
              setSel(wd);
              setSwap(null);
            }}
          >
            <small>{wd === todayWd ? "Auj." : DAY_SHORT[wd]}</small>
            <b>{week ? String(week.dom[wd]).padStart(2, "0") : DAY_SHORT[wd].slice(0, 2)}</b>
            <i aria-hidden>{ses ? "Séance" : "Repos"}</i>
          </button>
        ))}
      </div>

      {!s && (
        <article className="g-panel prog-session prog-rest g-bracket">
          <p className="g-kicker">
            {sel === todayWd ? "Aujourd’hui · " : ""}
            {labelOf(sel)}
          </p>
          <h3>Jour de repos</h3>
          <p className="g-muted">
            Pas de séance prévue{sel === todayWd ? " aujourd’hui" : " ce jour-là"} : tes muscles se reconstruisent. Marche, mobilité,
            étirements légers et une bonne nuit comptent aussi pour ta progression.
          </p>
          {nextWd >= 0 && slots[nextWd] && (
            <button className="g-link g-mono prog-next" onClick={() => setSel(nextWd)}>
              Prochaine séance : {labelOf(nextWd)} · {slots[nextWd]!.focus || "Séance"} ›
            </button>
          )}
        </article>
      )}

      {s && (
      <article className="g-panel prog-session g-bracket">
        <p className="g-kicker gold">
          {sel === todayWd ? "Aujourd’hui · " : ""}
          {labelOf(sel)} · {s.estimatedMinutes} min
        </p>
        <h3>{s.focus || `Séance ${day + 1}`}</h3>
        {s.coachMessage && <p className="prog-coach">« {s.coachMessage} »</p>}

        {s.warmup.length > 0 && (
          <p className="prog-warm">
            <span>Échauffement</span> {s.warmup.map((w) => `${w.name} (${w.reps})`).join(" · ")}
          </p>
        )}

        <ol className="prog-list">
          {s.mainBlock.map((it, i) => {
            const alts = canEdit && swap === i ? alternativesFor(it, equipment, level, coach) : [];
            const b = blockAt(s.mainBlock, i);
            const inSs = b.end > b.start;
            const chained = chainsToNext(s.mainBlock, i);
            const linkable = canLink(s.mainBlock, i);
            return (
              <li key={`${it.exerciseId}-${i}`} className={`prog-ex${inSs ? " ss" : ""}`}>
                {inSs && i === b.start && <p className="ss-tag">Superset {b.tag} · enchaîne sans repos, repos après le tour</p>}
                <div className="prog-ex-main">
                  <span className="prog-n">{inSs ? `${b.tag}${i - b.start + 1}` : i + 1}</span>
                  <div>
                    <strong>{it.name}</strong>
                    <small>
                      {it.slot ? SLOT_LABEL[it.slot] : null}
                      {it.slot ? " · " : ""}
                      {chained ? "enchaîné" : `repos ${fmtRest(it.restSeconds)}`}
                      {it.notes ? ` · ${it.notes}` : ""}
                    </small>
                  </div>
                  {editing ? (
                    <div className="prog-edit">
                      <button aria-label="Une série de moins" onClick={() => patch(i, { sets: Math.max(1, it.sets - 1) })}>−</button>
                      <b>{it.sets}</b>
                      <button aria-label="Une série de plus" onClick={() => patch(i, { sets: Math.min(10, it.sets + 1) })}>+</button>
                      <span>×</span>
                      <input
                        aria-label="Répétitions"
                        value={it.reps}
                        onChange={(e) => patch(i, { reps: e.target.value.slice(0, 10) })}
                      />
                    </div>
                  ) : (
                    <span className="prog-dose">
                      {it.sets}×{it.reps}
                    </span>
                  )}
                </div>
                {editing && (
                  <div className="prog-ex-tools">
                    <button onClick={() => setSwap(swap === i ? null : i)}>{swap === i ? "Fermer" : "Changer d'exercice"}</button>
                    <button onClick={() => remove(i)}>Retirer</button>
                  </div>
                )}
                {editing && i < s.mainBlock.length - 1 && (
                  <button type="button" className={`ss-link${chained ? " on" : ""}`} onClick={() => link(i)} disabled={!linkable} aria-pressed={chained}>
                    {chained ? "⛓ Enchaîné avec le suivant · délier" : linkable ? "+ Superset avec le suivant" : `Superset complet (${SUPERSET_MAX} max)`}
                  </button>
                )}
                {swap === i && (
                  <div className="prog-alts">
                    {alts.length ? (
                      alts.map((ex) => (
                        <button
                          key={ex.id}
                          onClick={() => {
                            patch(i, { exerciseId: ex.id, name: ex.name, slot: ex.slot });
                            setSwap(null);
                          }}
                        >
                          {ex.name}
                        </button>
                      ))
                    ) : (
                      <p className="g-muted">Aucune autre option avec ton matériel.</p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {s.cooldown.length > 0 && (
          <p className="prog-warm">
            <span>Retour au calme</span> {s.cooldown.map((w) => `${w.name} (${w.reps})`).join(" · ")}
          </p>
        )}
      </article>
      )}

      {current.note && <p className="g-muted prog-note">{current.note}</p>}
      {error && <p className="gm-error">{error}</p>}

      {!editing && s && (
        <Link className="g-btn xl block" href={`/app/seance?p=${current.id}&s=${encodeURIComponent(s.sessionId)}`}>
          <span className="g-key">A</span>
          Lancer cette séance
        </Link>
      )}
      {!editing && !s && toDo && (
        <Link className="g-btn ghost block" href={`/app/seance?p=${current.id}&s=${encodeURIComponent(toDo.sessionId)}`}>
          Faire quand même ma séance
        </Link>
      )}

      {/* Bilan, Calendrier, Coach, Figures, Arsenal : écrans préchargés en entier dès l'affichage de Training,
          pour qu'ils s'ouvrent instantanément (gardés 5 min ; une fin de séance ou un enregistrement les rafraîchit). */}
      <div className="gm-actions">
        {canEdit && !editing && s && (
          <button className="g-btn ghost" onClick={() => setEditing(true)}>
            Modifier
          </button>
        )}
        {editing && (
          <button className="g-btn gold" onClick={save} disabled={busy || !dirty}>
            {busy ? "…" : "Enregistrer"}
          </button>
        )}
        {editing && (
          <button
            className="g-btn ghost"
            onClick={() => {
              setSessions(current.sessions);
              setDirty(false);
              setEditing(false);
              setSwap(null);
            }}
          >
            Annuler
          </button>
        )}
        {!editing && current.web && !premium && (
          <Link className="g-btn ghost" href="/app/premium?f=program">
            Modifier ★
          </Link>
        )}
        {!editing && (
          <button className="g-btn ghost" onClick={forge} disabled={busy || (!equipment.length && !coach)}>
            {busy ? "…" : current.web ? "Nouvelle semaine" : "Programme salle"}
          </button>
        )}
        {!editing && (
          <Link className="g-btn ghost" prefetch={premium ? true : "auto"} href={lock("/app/training/bilan", "bilan")}>
            Bilan
            {star}
          </Link>
        )}
        {!editing && (
          <Link className="g-btn ghost" prefetch={premium ? true : "auto"} href={lock("/app/training/calendrier", "calendar")}>
            Calendrier
            {star}
          </Link>
        )}
        {!editing && (
          <Link className="g-btn ghost" prefetch={premium ? true : "auto"} href={lock("/app/training/coach", "coach")}>
            Coach
            {star}
          </Link>
        )}
        {!editing && (
          <Link className="g-btn ghost" prefetch={premium ? true : "auto"} href={lock("/app/training/figures", "figures")}>
            Figures
            {star}
          </Link>
        )}
        {!editing && (
          <Link className="g-btn ghost" prefetch href="/app/training/arsenal">
            Arsenal
          </Link>
        )}
      </div>
    </section>
  );
}
