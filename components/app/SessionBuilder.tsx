"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { SLOT_LABEL } from "@/lib/training/exercises";
import { saveWorkout, summarize, type WorkoutLog } from "@/lib/training/live";
import {
  CUSTOM_KEY,
  DAY_NAMES,
  DAY_SHORT,
  LIBRARY,
  MAX_CUSTOM,
  RESTS,
  TEMPOS,
  customToSession,
  daysLabel,
  defaultsFor,
  estimateMinutes,
  slug,
  type CustomItem,
  type CustomSession,
} from "@/lib/training/session";
import { applyLinks, blockAt, canLink, chainsToNext, linksOf, normalizeSupersets, SUPERSET_MAX, toggleLink } from "@/lib/training/superset";
import { createClient } from "@/lib/supabase/client";
import { NumberInput } from "@/components/app/NumberInput";

const restLabel = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ""}` : `${s} s`);
const newId = () => Math.random().toString(36).slice(2, 10);

async function persist(list: CustomSession[]) {
  const { error } = await createClient().auth.updateUser({ data: { [CUSTOM_KEY]: list.slice(0, MAX_CUSTOM) } });
  return !error;
}

export function SessionBuilder({ userId, gymId, sessions, editId }: { userId: string; gymId: string | null; sessions: CustomSession[]; editId: string | null }) {
  const router = useRouter();
  const [list, setList] = useState(sessions);
  const [editing, setEditing] = useState<CustomSession | null>(() => {
    if (editId === "new") return { id: newId(), name: "", items: [], updatedAt: "" };
    return sessions.find((s) => s.id === editId) ?? null;
  });
  const [logging, setLogging] = useState<CustomSession | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save(s: CustomSession) {
    const next = [{ ...s, updatedAt: new Date().toISOString() }, ...list.filter((x) => x.id !== s.id)];
    if (!(await persist(next))) return setNotice("Enregistrement impossible. Vérifie ta connexion.");
    setList(next);
    setEditing(null);
    setNotice(`« ${s.name || "Ma séance"} » est enregistrée.`);
    router.refresh();
  }

  async function remove(id: string) {
    const next = list.filter((x) => x.id !== id);
    if (!(await persist(next))) return setNotice("Suppression impossible. Réessaie.");
    setList(next);
    setEditing(null);
    router.refresh();
  }

  if (editing) return <Editor initial={editing} onSave={save} onCancel={() => setEditing(null)} onDelete={list.some((x) => x.id === editing.id) ? () => remove(editing.id) : undefined} />;

  return (
    <div className="sb">
      {notice && (
        <p className="g-panel pad fr-notice" role="status" onClick={() => setNotice(null)}>
          {notice}
        </p>
      )}
      <section className="g-panel pad rise sb-intro">
        <p className="g-kicker gold">Ta séance, tes règles</p>
        <p className="g-muted">
          Tu as déjà ton programme ? Crée ta séance exercice par exercice : séries, répétitions, charges, repos et tempo. Lance-la avec le chrono et le minuteur de repos,
          ou enregistre une séance déjà faite.
        </p>
        <button className="g-btn gold block" onClick={() => setEditing({ id: newId(), name: "", items: [], updatedAt: "" })} disabled={list.length >= MAX_CUSTOM}>
          + Créer une séance
        </button>
        {list.length >= MAX_CUSTOM && <p className="g-muted fr-help">{MAX_CUSTOM} séances maximum : supprime-en une pour en créer une autre.</p>}
      </section>

      {list.length > 0 && (
        <ul className="sb-list">
          {list.map((s) => {
            const sets = s.items.reduce((n, it) => n + it.sets, 0);
            const supersets = new Set(s.items.map((it) => it.superset).filter(Boolean)).size;
            return (
              <li key={s.id} className="g-panel sb-card rise">
                <div className="sb-card-head">
                  <b>{s.name || "Ma séance"}</b>
                  <span className="live-est">≈ {estimateMinutes(customToSession(s))} min</span>
                </div>
                {daysLabel(s.days) && <p className="g-kicker gold sb-when">Prévue {daysLabel(s.days)}</p>}
                <p className="g-muted">
                  {s.items.length} exercice{s.items.length > 1 ? "s" : ""} · {sets} séries
                  {supersets ? ` · ${supersets} superset${supersets > 1 ? "s" : ""}` : ""} · {s.items.slice(0, 3).map((it) => it.name).join(", ")}
                  {s.items.length > 3 ? "…" : ""}
                </p>
                <Link className="g-btn gold block" href={`/app/seance/perso/lancer?t=${s.id}`}>
                  Démarrer
                </Link>
                <div className="gm-actions">
                  <button className="g-btn ghost" onClick={() => setEditing(s)}>
                    Modifier
                  </button>
                  <button className="g-btn ghost" onClick={() => setLogging(s)}>
                    Déjà faite
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {logging && (
        <PastSheet
          session={logging}
          userId={userId}
          gymId={gymId}
          onClose={(msg) => {
            setLogging(null);
            if (msg) {
              setNotice(msg);
              router.refresh();
            }
          }}
        />
      )}
    </div>
  );
}

function Editor({ initial, onSave, onCancel, onDelete }: { initial: CustomSession; onSave: (s: CustomSession) => void; onCancel: () => void; onDelete?: () => void }) {
  const [s, setS] = useState(initial);
  const [picking, setPicking] = useState(initial.items.length === 0);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const est = useMemo(() => estimateMinutes(customToSession(s)), [s]);
  const found = useMemo(() => {
    const t = q.trim().toLowerCase();
    const res = LIBRARY.filter((e) => !t || e.name.toLowerCase().includes(t) || SLOT_LABEL[e.slot].toLowerCase().includes(t));
    return res.slice(0, 40);
  }, [q]);

  const setItem = (i: number, change: Partial<CustomItem>) => setS((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, ...change } : it)) }));
  // Monter / descendre : la forme des supersets reste en place, ce sont les exercices qui changent de case.
  const move = (i: number, d: -1 | 1) =>
    setS((x) => {
      const j = i + d;
      if (j < 0 || j >= x.items.length) return x;
      const links = linksOf(x.items);
      const items = [...x.items];
      [items[i], items[j]] = [items[j], items[i]];
      return { ...x, items: applyLinks(items, links) };
    });
  const link = (i: number) => setS((x) => ({ ...x, items: toggleLink(x.items, i) }));
  const add = (id: string, name: string) => {
    setS((x) => ({ ...x, items: [...x.items, { id, name, ...defaultsFor(id) }].slice(0, 15) }));
    setPicking(false);
    setQ("");
  };

  return (
    <div className="sb">
      <section className="g-panel pad rise sb-edit">
        <div className="sb-card-head">
          <p className="g-kicker gold">{initial.name ? "Modifier la séance" : "Nouvelle séance"}</p>
          <span className="live-est">≈ {est} min</span>
        </div>
        <input className="sb-name" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value.slice(0, 40) })} placeholder="Nom de la séance (ex. Push lourd)" aria-label="Nom de la séance" />
        <div className="sb-days">
          <span className="g-kicker">Jour de la séance (facultatif)</span>
          <div role="group" aria-label="Jours de la séance">
            {DAY_SHORT.map((d, k) => {
              const on = (s.days ?? []).includes(k);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={DAY_NAMES[k]}
                  className={on ? "on" : ""}
                  onClick={() => setS((x) => ({ ...x, days: on ? (x.days ?? []).filter((y) => y !== k) : [...(x.days ?? []), k].sort() }))}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <small className="g-muted">{daysLabel(s.days) ? `Elle sera ta séance du jour ${daysLabel(s.days)}.` : "Sans jour choisi, tes séances tournent dans l’ordre."}</small>
        </div>

        <ol className="sb-items">
          {s.items.map((it, i) => {
            const b = blockAt(s.items, i);
            const inSs = b.end > b.start;
            const chained = chainsToNext(s.items, i);
            const linkable = canLink(s.items, i);
            return (
            <li key={i} className={`sb-item${inSs ? " ss" : ""}${chained ? " ss-chain" : ""}`}>
              {inSs && i === b.start && (
                <p className="ss-tag">
                  Superset {b.tag} · {b.end - b.start + 1} exercices enchaînés, repos après le tour
                </p>
              )}
              <div className="sb-item-head">
                <b>
                  {inSs ? `${b.tag}${i - b.start + 1}` : i + 1}. {it.name}
                </b>
                <span className="sb-move">
                  <button onClick={() => move(i, -1)} aria-label="Monter" disabled={i === 0}>
                    ↑
                  </button>
                  <button onClick={() => move(i, 1)} aria-label="Descendre" disabled={i === s.items.length - 1}>
                    ↓
                  </button>
                  <button onClick={() => setS((x) => ({ ...x, items: normalizeSupersets(x.items.filter((_, j) => j !== i)) }))} aria-label={`Retirer ${it.name}`}>
                    ✕
                  </button>
                </span>
              </div>
              <div className="sb-fields">
                <label>
                  <span>Séries</span>
                  <NumberInput value={it.sets} min={1} max={10} onChange={(v) => v !== null && setItem(i, { sets: v })} />
                </label>
                <label>
                  <span>Reps</span>
                  <input value={it.reps} onChange={(e) => setItem(i, { reps: e.target.value.slice(0, 8) })} placeholder="10" />
                </label>
                <label>
                  <span>Charge kg</span>
                  <NumberInput decimal allowEmpty max={500} value={it.kg} placeholder="—" onChange={(v) => setItem(i, { kg: v })} />
                </label>
                <label>
                  <span>{inSs && !chained ? "Repos du tour" : "Repos"}</span>
                  {chained ? (
                    <select value="0" disabled aria-label="Pas de repos : enchaîné avec l'exercice suivant">
                      <option value="0">Enchaîné</option>
                    </select>
                  ) : (
                    <select value={it.rest} onChange={(e) => setItem(i, { rest: Number(e.target.value) })}>
                      {RESTS.map((r) => (
                        <option key={r} value={r}>
                          {restLabel(r)}
                        </option>
                      ))}
                    </select>
                  )}
                </label>
                <label>
                  <span>Tempo</span>
                  <select value={it.tempo} onChange={(e) => setItem(i, { tempo: e.target.value })}>
                    {TEMPOS.map((t) => (
                      <option key={t} value={t}>
                        {t === "libre" ? "Libre" : t}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {i < s.items.length - 1 && (
                <button
                  type="button"
                  className={`ss-link${chained ? " on" : ""}`}
                  onClick={() => link(i)}
                  disabled={!linkable}
                  aria-pressed={chained}
                >
                  {chained
                    ? "⛓ Enchaîné avec le suivant · délier"
                    : linkable
                      ? `+ Superset avec « ${s.items[i + 1].name} »`
                      : `Superset complet (${SUPERSET_MAX} exercices max)`}
                </button>
              )}
            </li>
            );
          })}
        </ol>

        {picking ? (
          <div className="sb-pick">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un exercice ou un muscle" aria-label="Chercher un exercice" autoFocus />
            <ul>
              {found.map((e) => (
                <li key={e.id}>
                  <button onClick={() => add(e.id, e.name)}>
                    <b>{e.name}</b>
                    <small>{SLOT_LABEL[e.slot]}</small>
                  </button>
                </li>
              ))}
              {q.trim().length >= 3 && (
                <li>
                  <button onClick={() => add(`perso-${slug(q)}`, q.trim().slice(0, 60))}>
                    <b>+ Ajouter « {q.trim().slice(0, 60)} »</b>
                    <small>Exercice perso</small>
                  </button>
                </li>
              )}
            </ul>
          </div>
        ) : (
          <button className="g-btn ghost block" onClick={() => setPicking(true)} disabled={s.items.length >= 15}>
            + Ajouter un exercice
          </button>
        )}

        <p className="g-muted fr-help">
          Superset : relie 2 à {SUPERSET_MAX} exercices qui se suivent. En séance, tu les enchaînes sans repos, puis tu récupères après le tour.
          Tempo 3-1-1 : 3 s en descente, 1 s de pause, 1 s en montée.
        </p>
        <button
          className="g-btn gold block"
          disabled={busy || s.items.length === 0}
          onClick={async () => {
            setBusy(true);
            await onSave({ ...s, name: s.name.trim() || "Ma séance" });
            setBusy(false);
          }}
        >
          {busy ? "Enregistrement…" : "Enregistrer la séance"}
        </button>
        <div className="gm-actions">
          <button className="g-btn ghost" onClick={onCancel}>
            Annuler
          </button>
          {onDelete && (
            <button className="g-btn ghost danger" onClick={onDelete}>
              Supprimer
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

const DAY = 86400000;

function PastSheet({ session, userId, gymId, onClose }: { session: CustomSession; userId: string; gymId: string | null; onClose: (msg?: string) => void }) {
  const [daysAgo, setDaysAgo] = useState(0);
  const [minutes, setMinutes] = useState(() => estimateMinutes(customToSession(session)));
  const [items, setItems] = useState(() => session.items.map((it) => ({ ...it, sets: Array.from({ length: it.sets }, () => ({ kg: it.kg, reps: parseInt(it.reps, 10) || 10, done: true })) })));
  const [days] = useState(() =>
    Array.from({ length: 8 }, (_, d) => (d === 0 ? "Aujourd'hui" : d === 1 ? "Hier" : new Date(Date.now() - d * DAY).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "short" }))),
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setErr(null);
    const end = new Date();
    end.setDate(end.getDate() - daysAgo);
    if (daysAgo > 0) end.setHours(19, 0, 0, 0);
    const startedAt = end.getTime() - minutes * 60000;
    const log: WorkoutLog = {
      key: `libre:perso-${session.id}`,
      programId: null,
      sessionId: `perso-${session.id}`,
      focus: session.name,
      startedAt,
      started: true,
      warmupDone: true,
      exercises: items.map((it) => ({ exerciseId: it.id, name: it.name, sets: it.sets })),
    };
    const summary = { ...summarize(log, {}), minutes };
    const ok = await saveWorkout(createClient(), { userId, gymId, log, summary }).catch(() => false);
    setBusy(false);
    if (!ok) return setErr("Enregistrement impossible. Vérifie ta connexion et réessaie.");
    onClose(`Séance « ${session.name} » enregistrée. Ton XP et ta série sont à jour.`);
  }

  return (
    <div className="fr-sheet" role="dialog" aria-modal="true" aria-label="Enregistrer une séance faite" onClick={() => !busy && onClose()}>
      <div className="g-panel fr-sheet-body sb-past" onClick={(e) => e.stopPropagation()}>
        <p className="g-kicker gold">Séance déjà faite · {session.name}</p>
        <div className="sb-fields two">
          <label>
            <span>Quand</span>
            <select value={daysAgo} onChange={(e) => setDaysAgo(Number(e.target.value))}>
              {days.map((label, d) => (
                <option key={d} value={d}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Durée (min)</span>
            <NumberInput value={minutes} min={1} max={300} onChange={(v) => v !== null && setMinutes(v)} />
          </label>
        </div>
        <ol className="sb-past-list">
          {items.map((it, i) => (
            <li key={i}>
              <b>{it.name}</b>
              {it.sets.map((st, j) => (
                <div key={j} className="sb-past-row">
                  <span>S{j + 1}</span>
                  <NumberInput
                    decimal
                    allowEmpty
                    max={500}
                    aria-label={`Charge série ${j + 1}`}
                    placeholder="kg"
                    value={st.kg}
                    onChange={(v) => setItems((x) => x.map((y, a) => (a !== i ? y : { ...y, sets: y.sets.map((z, b) => (b === j ? { ...z, kg: v } : z)) })))}
                  />
                  <NumberInput
                    max={100}
                    aria-label={`Répétitions série ${j + 1}`}
                    value={st.reps}
                    onChange={(v) => v !== null && setItems((x) => x.map((y, a) => (a !== i ? y : { ...y, sets: y.sets.map((z, b) => (b === j ? { ...z, reps: v } : z)) })))}
                  />
                  <small>reps</small>
                </div>
              ))}
            </li>
          ))}
        </ol>
        {err && <p className="gm-error">{err}</p>}
        <button className="g-btn gold block" onClick={send} disabled={busy}>
          {busy ? "Enregistrement…" : "Enregistrer"}
        </button>
        <button className="g-btn ghost block" onClick={() => onClose()} disabled={busy}>
          Annuler
        </button>
      </div>
    </div>
  );
}
