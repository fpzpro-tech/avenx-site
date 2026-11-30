"use client";

import { useState } from "react";
import { PAIN_AREAS, RATINGS, submitFeedback, type Adaptation, type PainArea, type Rating } from "@/lib/coach/feedback";
import { createClient } from "@/lib/supabase/client";

type Props = {
  userId: string;
  programId: string | null;
  sessionId: string;
  completedPct: number;
  durationSeconds: number;
  equipment: string[];
  level: string | null;
};

/** Ressenti de fin de séance : le coach adapte la suite de la semaine. */
export function PostWorkoutFeedback(props: Props) {
  const [rating, setRating] = useState<Rating | null>(null);
  const [pain, setPain] = useState<boolean | null>(null);
  const [areas, setAreas] = useState<PainArea[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Adaptation | null>(null);
  const [error, setError] = useState(false);

  async function send() {
    if (!rating) return;
    setBusy(true);
    setError(false);
    const r = await submitFeedback(createClient(), { ...props, rating, painAreas: pain ? areas : [] }).catch(() => null);
    setBusy(false);
    if (!r?.ok) {
      setError(true);
      return;
    }
    setDone(r.adaptation);
  }

  if (done) {
    return (
      <section className="g-panel pad feedback rise">
        <p className="g-kicker gold">Programme adapté</p>
        <p className="feedback-msg">{done.message}</p>
        <ul className="bilan-points">
          {done.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      </section>
    );
  }

  const micro = RATINGS.find((r) => r.value === rating)?.micro;
  return (
    <section className="g-panel pad feedback rise">
      <p className="g-kicker">Ton ressenti</p>
      <h2 className="bilan-q">Comment était cette séance ?</h2>
      <div className="bilan-list">
        {RATINGS.map((r) => (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={rating === r.value}
            className={`bilan-opt${rating === r.value ? " on" : ""}`}
            onClick={() => setRating(r.value)}
          >
            <span>{r.label}</span>
          </button>
        ))}
      </div>
      {micro && <p className="bilan-note">{micro}</p>}

      <p className="bilan-sub">Une douleur pendant la séance ?</p>
      <div className="bilan-list two">
        <button type="button" className={`bilan-opt${pain === false ? " on" : ""}`} onClick={() => setPain(false)}>
          <span>Non</span>
        </button>
        <button type="button" className={`bilan-opt${pain ? " on" : ""}`} onClick={() => setPain(true)}>
          <span>Oui</span>
        </button>
      </div>
      {pain && (
        <div className="bilan-list two" style={{ marginTop: 8 }}>
          {PAIN_AREAS.map((p) => {
            const on = areas.includes(p.value);
            return (
              <button
                key={p.value}
                type="button"
                role="checkbox"
                aria-checked={on}
                className={`bilan-opt${on ? " on" : ""}`}
                onClick={() => setAreas((a) => (on ? a.filter((x) => x !== p.value) : [...a, p.value]))}
              >
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>
      )}
      {error && (
        <p className="alert" role="alert" style={{ marginTop: 12 }}>
          Ton ressenti n&apos;a pas pu être envoyé. Réessaie.
        </p>
      )}
      <button
        type="button"
        className="g-btn gold block"
        style={{ marginTop: 14 }}
        onClick={send}
        disabled={!rating || pain === null || (pain && !areas.length) || busy}
      >
        {busy ? "Adaptation…" : "Adapter ma semaine"}
      </button>
    </section>
  );
}
