"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { REACTIONS, toggleReaction, type Reaction } from "@/lib/social/reactions";

const REFUS: Record<string, string> = {
  rate_limited: "Doucement : réessaie dans un moment",
  blocked: "Réaction impossible",
  not_found: "Profil plus visible",
};

/** Like + réactions emoji sur l'activité d'un athlète. L'athlète les reçoit dans sa boîte « Réactions ». */
export function Reactions({
  eventId,
  targetId,
  name,
  counts: initialCounts,
  mine: initialMine,
}: {
  eventId: string | null;
  targetId: string;
  name: string;
  counts: Partial<Record<Reaction, number>>;
  mine: Reaction[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [counts, setCounts] = useState(initialCounts);
  const [mine, setMine] = useState(() => new Set(initialMine));
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  function apply(emoji: Reaction, on: boolean) {
    setMine((m) => {
      const n = new Set(m);
      if (on) n.add(emoji);
      else n.delete(emoji);
      return n;
    });
    setCounts((c) => ({ ...c, [emoji]: Math.max(0, (c[emoji] ?? 0) + (on ? 1 : -1)) }));
  }

  async function toggle(emoji: Reaction) {
    setOpen(false);
    const on = !mine.has(emoji);
    apply(emoji, on);
    if (on && typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(12);
    const res = await toggleReaction(supabase, eventId, targetId, emoji);
    if (!res.ok) {
      apply(emoji, !on);
      setNote(REFUS[res.reason ?? ""] ?? "Réaction pas envoyée");
      setTimeout(() => setNote(null), 2500);
    }
  }

  const like = REACTIONS[0];
  const others = REACTIONS.slice(1)
    .filter((e) => (counts[e] ?? 0) > 0)
    .sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))
    .slice(0, 2);

  return (
    <div className="react-bar">
      <button
        type="button"
        className={`react-chip like${mine.has(like) ? " on" : ""}`}
        aria-pressed={mine.has(like)}
        aria-label={`J’aime : ${name}`}
        onClick={() => toggle(like)}
      >
        <span aria-hidden>{like}</span>
        {(counts[like] ?? 0) > 0 && <b>{counts[like]}</b>}
      </button>
      {others.map((e) => (
        <button
          key={e}
          type="button"
          className={`react-chip${mine.has(e) ? " on" : ""}`}
          aria-pressed={mine.has(e)}
          aria-label={`Réagir ${e}`}
          onClick={() => toggle(e)}
        >
          <span aria-hidden>{e}</span>
          <b>{counts[e]}</b>
        </button>
      ))}
      <button
        type="button"
        className={`react-chip add${open ? " on" : ""}`}
        aria-expanded={open}
        aria-label={`Réagir : ${name}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden>{open ? "×" : "+"}</span>
      </button>
      {open && (
        <div className="react-picker" role="menu">
          {REACTIONS.map((e) => (
            <button
              key={e}
              type="button"
              role="menuitemcheckbox"
              aria-checked={mine.has(e)}
              className={mine.has(e) ? "on" : ""}
              onClick={() => toggle(e)}
            >
              {e}
            </button>
          ))}
        </div>
      )}
      {note && <span className="react-note">{note}</span>}
    </div>
  );
}
