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
import { DAY_SHORT } from "@/lib/training/session";

type Props = {
  userId: string;
  goal: string | null;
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

export function ProgramEditor({ userId, goal, level, sessionsPerWeek, equipment, coach, current, premium = true, week, startDay = 0 }: Props) {
  const lock = (href: string, f: string) => (premium ? href : `/app/premium?f=${f}`);
  const star = premium ? "" : " ★";
  const router = useRouter();
  const [sessions, setSessions] = useState<ProgramSession[]>(current?.sessions ?? []);
  const [day, setDay] = useState(() => Math.min(startDay, Math.max(0, (current?.sessions.length ?? 1) - 1)));
  const [editing, setEditing] = useState(false);
  const [swap, setSwap] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const s = sessions[day];
  const slots = placeSessions(sessions);
  const wd = sessions.map((x) => slots.indexOf(x));

  async function forge() {
    setBusy(true);
    setError(null);
    const nextWeek = (current?.weekNumber ?? 0) + 1;
    const program = generateProgram({ goal, level, sessionsPerWeek, equipment, weekNumber: nextWeek, coach });
    const { error } = await createClient()
      .from("ai_weekly_programs")
      .insert({ user_id: userId, week_number: nextWeek, program_json: program, generated_at: program.generatedAt });
    setBusy(false);
    if (error) {
      setError("Le programme n'a pas pu être enregistré. Réessaie.");
      return;
    }
    setDay(0);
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
    setSessions((prev) =>
      prev.map((ses, k) =>
        k !== day ? ses : { ...ses, mainBlock: ses.mainBlock.map((it, j) => (j === i ? { ...it, ...change } : it)) },
      ),
    );
    setDirty(true);
  }

  function remove(i: number) {
    setSessions((prev) => prev.map((ses, k) => (k !== day ? ses : { ...ses, mainBlock: ses.mainBlock.filter((_, j) => j !== i) })));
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

      <div className="prog-days" role="tablist" aria-label="Séances de la semaine">
        {sessions.map((ses, i) => (
          <button
            key={ses.sessionId}
            role="tab"
            aria-selected={i === day}
            className={`${i === day ? "on" : ""}${week && wd[i] === week.today ? " today" : ""}`}
            aria-label={week && wd[i] >= 0 ? week.labels[wd[i]] : undefined}
            onClick={() => {
              setDay(i);
              setSwap(null);
            }}
          >
            <small>{week && wd[i] >= 0 ? (wd[i] === week.today ? "Auj." : DAY_SHORT[wd[i]]) : ses.dayLabel.slice(0, 3)}</small>
            <b>{week && wd[i] >= 0 ? String(week.dom[wd[i]]).padStart(2, "0") : String(i + 1).padStart(2, "0")}</b>
          </button>
        ))}
      </div>

      <article className="g-panel prog-session g-bracket">
        <p className="g-kicker gold">
          {week && wd[day] >= 0 ? `${wd[day] === week.today ? "Aujourd’hui · " : ""}${week.labels[wd[day]]}` : s.dayLabel} · {s.estimatedMinutes} min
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
            const alts = canEdit && swap === i ? alternativesFor(it, equipment, level) : [];
            return (
              <li key={`${it.exerciseId}-${i}`} className="prog-ex">
                <div className="prog-ex-main">
                  <span className="prog-n">{i + 1}</span>
                  <div>
                    <strong>{it.name}</strong>
                    <small>
                      {it.slot ? SLOT_LABEL[it.slot] : null}
                      {it.slot ? " · " : ""}repos {fmtRest(it.restSeconds)}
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

      {current.note && <p className="g-muted prog-note">{current.note}</p>}
      {error && <p className="gm-error">{error}</p>}

      {!editing && (
        <Link className="g-btn xl block" href={`/app/seance?p=${current.id}&s=${encodeURIComponent(s.sessionId)}`}>
          <span className="g-key">A</span>
          Lancer cette séance
        </Link>
      )}

      <div className="gm-actions">
        {canEdit && !editing && (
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
          <Link className="g-btn ghost" href={lock("/app/training/bilan", "bilan")}>
            Bilan
            {star}
          </Link>
        )}
        {!editing && (
          <Link className="g-btn ghost" href={lock("/app/training/calendrier", "calendar")}>
            Calendrier
            {star}
          </Link>
        )}
        {!editing && (
          <Link className="g-btn ghost" href={lock("/app/training/coach", "coach")}>
            Coach
            {star}
          </Link>
        )}
        {!editing && (
          <Link className="g-btn ghost" href={lock("/app/training/figures", "figures")}>
            Figures
            {star}
          </Link>
        )}
        {!editing && (
          <Link className="g-btn ghost" href="/app/training/arsenal">
            Arsenal
          </Link>
        )}
      </div>
    </section>
  );
}
