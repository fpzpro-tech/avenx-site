"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  LEVEL_LABEL,
  cancelMeetup,
  checkIn,
  createMeetup,
  joinMeetup,
  leaveMeetup,
  type Level,
  type Meetup,
  type Spot,
  type SpotSnapshot,
} from "@/lib/spots/community";

type Props = {
  userId: string;
  label: string;
  spot: Spot;
  snap: SpotSnapshot;
  activity: { id: string; who: string; text: string; ago: string }[];
  upcoming: Meetup[];
  past: Meetup[];
};

const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })
    .format(new Date(iso))
    .replace(":", " h ");

const THROTTLE_MS = 90 * 60 * 1000;

export function SpotCommunity({ userId, label, spot, snap, activity, upcoming, past }: Props) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const refresh = () => startTransition(() => router.refresh());

  async function doCheckIn() {
    const key = `avenx_checkin_${spot.id}`;
    let last = 0;
    try {
      last = Number(localStorage.getItem(key)) || 0;
    } catch {}
    if (Date.now() - last < THROTTLE_MS) {
      setNotice("Passage déjà noté. Tu pourras le refaire dans un moment.");
      return;
    }
    setBusy("checkin");
    const res = await checkIn(createClient(), userId, spot.id, label);
    setBusy(null);
    if (!res.ok) return setNotice("Passage non enregistré. Réessaie.");
    try {
      localStorage.setItem(key, String(Date.now()));
    } catch {}
    setNotice("Passage noté. Les athlètes du spot te voient dans l'activité.");
    refresh();
  }

  async function act(id: string, fn: () => Promise<{ ok: boolean; reason?: string | null }>, okMsg: string) {
    setBusy(id);
    const res = await fn();
    setBusy(null);
    setNotice(res.ok ? okMsg : res.reason || "Action impossible. Réessaie.");
    if (res.ok) refresh();
  }

  const meetupCard = (m: Meetup, isPast = false) => {
    const mine = m.creatorId === userId;
    const full = m.max != null && m.participants.length >= m.max;
    return (
      <li key={m.id} className={`g-panel meet${m.cancelled ? " off" : ""}${isPast ? " past" : ""}`}>
        <button className="meet-head" onClick={() => setOpen(open === m.id ? null : m.id)} aria-expanded={open === m.id}>
          <span className="meet-date">{fmtDate(m.startsAt)}</span>
          <b>{m.title}</b>
          <small>
            {LEVEL_LABEL[m.level]} · {m.participants.length}
            {m.max ? `/${m.max}` : ""} participant{m.participants.length > 1 ? "s" : ""}
            {m.cancelled ? " · annulée" : ""}
            {m.joined && !m.cancelled ? " · tu y vas" : ""}
          </small>
        </button>
        {open === m.id && (
          <div className="meet-body">
            {m.description && <p>{m.description}</p>}
            {m.participants.length > 0 && <p className="meet-who">{m.participants.map((p) => (p.id === userId ? "Toi" : p.name)).join(" · ")}</p>}
          </div>
        )}
        {!isPast && !m.cancelled && (
          <div className="meet-actions">
            {m.joined ? (
              <button className="g-btn ghost" disabled={busy === m.id} onClick={() => act(m.id, () => leaveMeetup(createClient(), userId, m.id), "Tu ne participes plus à cette session.")}>
                Je n&apos;y vais plus
              </button>
            ) : (
              <button className="g-btn gold" disabled={busy === m.id || full} onClick={() => act(m.id, () => joinMeetup(createClient(), userId, m), "C'est noté, tu participes.")}>
                {full ? "Complet" : "Je participe"}
              </button>
            )}
            {mine && (
              <button className="g-btn ghost danger" disabled={busy === m.id} onClick={() => act(m.id, () => cancelMeetup(createClient(), userId, m.id), "Session annulée.")}>
                Annuler la session
              </button>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="spot">
      <section className="spot-stats rise">
        <div className="g-panel tile">
          <span>Séances ici</span>
          <b>{snap.totalSessions}</b>
        </div>
        <div className="g-panel tile">
          <span>Passages</span>
          <b>{snap.checkins.length}</b>
        </div>
        <div className="g-panel tile">
          <span>Sessions</span>
          <b>{upcoming.length}</b>
        </div>
      </section>

      <div className="gm-actions rise">
        <button className="g-btn gold" onClick={doCheckIn} disabled={busy === "checkin"}>
          {busy === "checkin" ? "…" : "Je suis là"}
        </button>
        <a className="g-btn ghost" href={`https://www.openstreetmap.org/?mlat=${spot.lat}&mlon=${spot.lon}#map=18/${spot.lat}/${spot.lon}`} target="_blank" rel="noreferrer">
          Itinéraire
        </a>
      </div>

      {notice && (
        <p className="fr-notice" role="status" onClick={() => setNotice(null)}>
          {notice}
        </p>
      )}

      <section className="rise">
        <div className="g-panel-head">
          <h2>Sessions collectives</h2>
          <button className="g-link g-mono" onClick={() => setCreating((v) => !v)}>
            {creating ? "Fermer" : "+ Créer"}
          </button>
        </div>
        {creating && (
          <CreateMeetup
            onDone={async (input) => {
              const res = await createMeetup(createClient(), userId, spot.id, input);
              if (res.ok) {
                setCreating(false);
                setNotice("Session créée. Tu es inscrit d'office.");
                refresh();
              }
              return res.reason;
            }}
          />
        )}
        {upcoming.length ? (
          <ul className="meet-list">{upcoming.map((m) => meetupCard(m))}</ul>
        ) : (
          !creating && <p className="g-muted">Aucune session prévue. Lance la première et donne rendez-vous aux athlètes du coin.</p>
        )}
      </section>

      {(snap.leaderboard.length > 0 || snap.streaks.length > 0) && (
        <section className="g-panel pad rise">
          <p className="g-kicker gold">Les habitués du spot</p>
          <ol className="fr-rank">
            {snap.leaderboard.slice(0, 5).map((l) => (
              <li key={`l${l.rank}`}>
                <span>{l.rank}</span>
                <b>{l.who}</b>
                <em>
                  {l.sessions} séance{l.sessions > 1 ? "s" : ""}
                </em>
              </li>
            ))}
          </ol>
          {snap.streaks.length > 0 && (
            <>
              <p className="g-kicker" style={{ marginTop: 14 }}>
                Plus longues séries
              </p>
              <ol className="fr-rank">
                {snap.streaks.slice(0, 3).map((l) => (
                  <li key={`s${l.rank}`}>
                    <span>{l.rank}</span>
                    <b>{l.who}</b>
                    <em>{l.days} j</em>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      )}

      <section className="rise">
        <div className="g-panel-head">
          <h2>Activité</h2>
        </div>
        {activity.length ? (
          <ul className="g-panel spot-act">
            {activity.map((a) => (
              <li key={a.id}>
                <b>{a.who}</b> {a.text}
                <small>{a.ago}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="g-muted">Personne n&apos;a encore signalé son passage. Appuie sur « Je suis là » en arrivant.</p>
        )}
      </section>

      {past.length > 0 && (
        <section className="rise">
          <div className="g-panel-head">
            <h2>Passées ou annulées</h2>
          </div>
          <ul className="meet-list">{past.map((m) => meetupCard(m, true))}</ul>
        </section>
      )}
    </div>
  );
}

function CreateMeetup({
  onDone,
}: {
  onDone: (input: { title: string; description: string; startsAt: Date; level: Level; max: number | null }) => Promise<string | null>;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [when, setWhen] = useState("");
  const [level, setLevel] = useState<Level>("mixed");
  const [max, setMax] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const reason = await onDone({ title, description, startsAt: new Date(when), level, max: max ? Number(max) : null });
    setBusy(false);
    setError(reason);
  }

  return (
    <form className="g-panel pad meet-form" onSubmit={submit}>
      <label>
        <span>Titre</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex. Session tractions du samedi" maxLength={80} required />
      </label>
      <label>
        <span>Date et heure</span>
        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required />
      </label>
      <div className="meet-levels" role="radiogroup" aria-label="Niveau">
        {(Object.keys(LEVEL_LABEL) as Level[]).map((l) => (
          <button type="button" key={l} role="radio" aria-checked={level === l} className={level === l ? "on" : ""} onClick={() => setLevel(l)}>
            {LEVEL_LABEL[l]}
          </button>
        ))}
      </div>
      <label>
        <span>Places (facultatif)</span>
        <input inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="Sans limite" />
      </label>
      <label>
        <span>Détails (facultatif)</span>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} placeholder="Programme, niveau attendu, point de rendez-vous…" />
      </label>
      {error && <p className="gm-error">{error}</p>}
      <button className="g-btn gold block" disabled={busy}>
        {busy ? "Création…" : "Créer la session"}
      </button>
    </form>
  );
}
